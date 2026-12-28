import asyncio
import logging
import os
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.database import engine
from app.models import AlertNotification, PriceAlert, User

logger = logging.getLogger("pricenest.notification_worker")
BATCH_SIZE = 20
MAX_ATTEMPTS = 5
LEASE_MINUTES = 10
POLL_SECONDS = 5


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _retry_delay_seconds(attempts: int) -> int:
    """Bounded exponential retry delay for a one-based delivery attempt."""
    return min(3600, 30 * (2 ** max(0, attempts - 1)))


def _webhook_config() -> tuple[str, str]:
    url = os.environ.get("NOTIFICATION_WEBHOOK_URL", "").strip()
    token = os.environ.get("NOTIFICATION_WEBHOOK_TOKEN", "").strip()
    if not url or not token:
        raise RuntimeError("NOTIFICATION_WEBHOOK_URL and NOTIFICATION_WEBHOOK_TOKEN are required.")
    parsed = httpx.URL(url)
    local_http = parsed.scheme == "http" and parsed.host in {"localhost", "127.0.0.1", "::1"}
    if parsed.scheme != "https" and not local_http:
        raise RuntimeError("Notification webhook must use HTTPS outside local development.")
    return url, token


async def _claim_batch(session_factory: async_sessionmaker[AsyncSession]) -> list[tuple[str, int]]:
    now = _utc_now()
    lease_cutoff = now - timedelta(minutes=LEASE_MINUTES)
    async with session_factory() as session:
        async with session.begin():
            # Exhausted leases must not remain PROCESSING forever.
            await session.execute(
                AlertNotification.__table__.update()
                .where(
                    AlertNotification.status == "PROCESSING",
                    AlertNotification.attempts >= MAX_ATTEMPTS,
                    (
                        AlertNotification.locked_at.is_(None)
                        | (AlertNotification.locked_at < lease_cutoff)
                    ),
                )
                .values(
                    status="FAILED",
                    next_attempt_at=None,
                    locked_at=None,
                    last_error="Worker lease expired after the final delivery attempt.",
                    updated_at=now,
                )
            )
            rows = (await session.scalars(
                select(AlertNotification)
                .where(
                    (
                        (AlertNotification.status.in_({"PENDING", "FAILED"}))
                        & (AlertNotification.attempts < MAX_ATTEMPTS)
                        & (
                            (AlertNotification.next_attempt_at.is_(None))
                            | (AlertNotification.next_attempt_at <= now)
                        )
                    )
                    | (
                        (AlertNotification.status == "PROCESSING")
                        & (
                            AlertNotification.locked_at.is_(None)
                            | (AlertNotification.locked_at < lease_cutoff)
                        )
                        & (AlertNotification.attempts < MAX_ATTEMPTS)
                    )
                )
                .order_by(AlertNotification.created_at.asc())
                .limit(BATCH_SIZE)
                .with_for_update(skip_locked=True)
            )).all()
            claimed = []
            for row in rows:
                row.status = "PROCESSING"
                row.attempts += 1
                row.locked_at = now
                row.last_error = None
                row.updated_at = now
                claimed.append((row.id, row.attempts))
            return claimed


async def _payload(session: AsyncSession, notification_id: str) -> dict | None:
    row = await session.scalar(
        select(AlertNotification).where(AlertNotification.id == notification_id)
    )
    if row is None or row.status != "PROCESSING":
        return None
    user = await session.get(User, row.user_id)
    alert = await session.get(PriceAlert, row.price_alert_id)
    if user is None or alert is None:
        raise RuntimeError("Notification recipient or price alert no longer exists.")
    return {
        "event": "price_alert.triggered",
        "notificationId": row.id,
        "user": {"id": user.id, "email": user.email, "fullName": user.full_name},
        "alert": {
            "id": alert.id,
            "productVariantId": alert.product_variant_id,
            "targetAmount": str(alert.target_amount),
            "currency": alert.currency,
        },
    }


async def _deliver(
    session_factory: async_sessionmaker[AsyncSession],
    client: httpx.AsyncClient,
    webhook_url: str,
    webhook_token: str,
    notification_id: str,
    attempts: int,
) -> None:
    try:
        async with session_factory() as session:
            payload = await _payload(session, notification_id)
        if payload is None:
            return
        response = await client.post(
            webhook_url,
            json=payload,
            headers={
                "Authorization": f"Bearer {webhook_token}",
                "Idempotency-Key": notification_id,
            },
        )
        response.raise_for_status()
        now = _utc_now()
        async with session_factory() as session:
            async with session.begin():
                await session.execute(
                    AlertNotification.__table__.update()
                    .where(
                        AlertNotification.id == notification_id,
                        AlertNotification.status == "PROCESSING",
                    )
                    .values(
                        status="SENT",
                        sent_at=now,
                        next_attempt_at=None,
                        locked_at=None,
                        last_error=None,
                        updated_at=now,
                    )
                )
    except Exception as exc:
        now = _utc_now()
        delay_seconds = _retry_delay_seconds(attempts)
        next_attempt = None if attempts >= MAX_ATTEMPTS else now + timedelta(seconds=delay_seconds)
        async with session_factory() as session:
            async with session.begin():
                await session.execute(
                    AlertNotification.__table__.update()
                    .where(
                        AlertNotification.id == notification_id,
                        AlertNotification.status == "PROCESSING",
                    )
                    .values(
                        status="FAILED",
                        last_error=str(exc)[:1000],
                        next_attempt_at=next_attempt,
                        locked_at=None,
                        updated_at=now,
                    )
                )
        logger.warning("Notification %s delivery failed: %s", notification_id, exc)


async def run_worker() -> None:
    webhook_url, webhook_token = _webhook_config()
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    timeout = httpx.Timeout(15.0)
    logger.info("PRICENEST FastAPI notification worker started.")
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            while True:
                batch = await _claim_batch(session_factory)
                if not batch:
                    await asyncio.sleep(POLL_SECONDS)
                    continue
                await asyncio.gather(*(
                    _deliver(session_factory, client, webhook_url, webhook_token, item_id, attempts)
                    for item_id, attempts in batch
                ))
    finally:
        await engine.dispose()


if __name__ == "__main__":
    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))
    try:
        asyncio.run(run_worker())
    except KeyboardInterrupt:
        logger.info("PRICENEST notification worker stopped.")
