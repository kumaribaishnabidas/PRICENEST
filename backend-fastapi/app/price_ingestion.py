import hashlib
import hmac
import secrets
import os
from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.models import AlertNotification, PriceAlert, PriceIngestionAudit, PriceObservation, Retailer, RetailerListing
from app.settings import settings

router = APIRouter(prefix="/api/v1/integrations/price-observations", tags=["price-ingestion"])


class PriceObservationWrite(BaseModel):
    model_config = ConfigDict(alias_generator=lambda value: value.split("_")[0] + "".join(part.capitalize() for part in value.split("_")[1:]), populate_by_name=True, extra="forbid")
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    availability: str | None = Field(default=None, max_length=80)
    source_label: str = Field(min_length=1, max_length=120)
    observed_at: datetime
    shipping_amount: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    external_observation_id: str | None = Field(default=None, min_length=1, max_length=160)

    @field_validator("source_label")
    @classmethod
    def clean_source_label(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Source label must not be blank.")
        return value

    @field_validator("external_observation_id")
    @classmethod
    def clean_external_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("External observation ID cannot be blank.")
        return value


def _valid_key(supplied: str, configured: str | None) -> bool:
    if not configured or len(configured) < 32:
        return False
    return hmac.compare_digest(
        hashlib.sha256(supplied.encode()).digest(),
        hashlib.sha256(configured.encode()).digest(),
    )


def _retailer_key_name(retailer_id: str) -> str:
    normalized = "".join(ch if ch.isalnum() else "_" for ch in retailer_id.upper())
    return f"PRICE_INGESTION_API_KEY_{normalized}"


async def _authorize(listing_id: str, supplied_key: str | None, session: AsyncSession):
    if not supplied_key:
        raise HTTPException(status_code=401, detail="Price ingestion credentials are invalid.")
    listing = await session.scalar(select(RetailerListing).where(RetailerListing.id == listing_id))
    if listing is None:
        raise HTTPException(status_code=401, detail="Price ingestion credentials are invalid.")
    retailer = await session.scalar(select(Retailer).where(Retailer.id == listing.retailer_id))
    if retailer is None or retailer.status != "ACTIVE":
        raise HTTPException(status_code=401, detail="Price ingestion credentials are invalid.")
    current_name = _retailer_key_name(retailer.id)
    configured = [
        os.environ.get(current_name),
        os.environ.get(f"{current_name}_PREVIOUS"),
    ]
    if settings.price_ingestion_allow_legacy_shared_key:
        configured.append(settings.price_ingestion_api_key)
    if not any(_valid_key(supplied_key, candidate) for candidate in configured):
        raise HTTPException(status_code=401, detail="Price ingestion credentials are invalid.")
    return listing, retailer


def _observation_json(item: PriceObservation) -> dict:
    return {
        "id": item.id,
        "listingId": item.listing_id,
        "amount": str(item.amount),
        "currency": item.currency,
        "availability": item.availability,
        "sourceLabel": item.source_label,
        "observedAt": item.observed_at,
        "collectedAt": item.collected_at,
        "shippingAmount": None if item.shipping_amount is None else str(item.shipping_amount),
        "externalObservationId": item.external_observation_id,
    }


@router.post("/{listing_id}", status_code=201)
async def create_price_observation(
    listing_id: str,
    body: PriceObservationWrite,
    ingestion_key: str | None = Header(default=None, alias="X-Price-Ingestion-Key"),
    session: AsyncSession = Depends(get_session),
):
    listing, retailer = await _authorize(listing_id, ingestion_key, session)
    if listing.verification_status != "VERIFIED":
        raise HTTPException(status_code=409, detail="Price observations are accepted only for verified retailer listings.")
    if body.currency != listing.currency:
        raise HTTPException(status_code=400, detail="Observation currency must match the retailer listing currency.")
    observed_at = body.observed_at
    if observed_at.tzinfo is None:
        raise HTTPException(status_code=400, detail="Observation timestamp must include a timezone.")
    observed_at = observed_at.astimezone(timezone.utc).replace(tzinfo=None)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if observed_at > now:
        raise HTTPException(status_code=400, detail="Observation time cannot be in the future.")

    if body.external_observation_id:
        existing = await session.scalar(select(PriceObservation).where(
            PriceObservation.listing_id == listing.id,
            PriceObservation.external_observation_id == body.external_observation_id,
        ))
        if existing is not None:
            session.add(PriceIngestionAudit(
                id=str(uuid4()), retailer_id=retailer.id, listing_id=listing.id,
                external_observation_id=body.external_observation_id, outcome="DUPLICATE",
            ))
            await session.commit()
            return {"observation": _observation_json(existing), "duplicate": True,
                    "alertsTriggered": alerts_triggered, "notificationsQueued": notifications_queued}

    observation = PriceObservation(
        id=secrets.token_urlsafe(18), listing_id=listing.id, amount=body.amount,
        currency=body.currency, availability=body.availability.strip() if body.availability else None,
        source_label=body.source_label, observed_at=observed_at,
        shipping_amount=body.shipping_amount, external_observation_id=body.external_observation_id,
    )
    session.add(observation)
    session.add(PriceIngestionAudit(
        id=str(uuid4()), retailer_id=retailer.id, listing_id=listing.id,
        external_observation_id=body.external_observation_id, outcome="ACCEPTED",
    ))
    # Evaluate matching active alerts in the same transaction as the observation.
    # Shipping is included only when the retailer supplied a known shipping amount.
    delivered_total = body.amount + (body.shipping_amount or Decimal("0"))
    variant_id = listing.product_variant_id
    matching_alerts = (await session.scalars(
        select(PriceAlert).where(
            PriceAlert.product_variant_id == variant_id,
            PriceAlert.currency == body.currency,
            PriceAlert.status == "ACTIVE",
            PriceAlert.target_amount >= delivered_total,
        ).with_for_update()
    )).all()
    notifications_queued = 0
    for alert in matching_alerts:
        alert.status = "TRIGGERED"
        session.add(AlertNotification(
            id=str(uuid4()), user_id=alert.user_id, price_alert_id=alert.id,
            status="PENDING", attempts=0, next_attempt_at=now,
        ))
        notifications_queued += 1
    alerts_triggered = len(matching_alerts)

    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        if body.external_observation_id:
            existing = await session.scalar(select(PriceObservation).where(
                PriceObservation.listing_id == listing.id,
                PriceObservation.external_observation_id == body.external_observation_id,
            ))
            if existing is not None:
                session.add(PriceIngestionAudit(
                    id=str(uuid4()), retailer_id=retailer.id, listing_id=listing.id,
                    external_observation_id=body.external_observation_id, outcome="DUPLICATE",
                ))
                await session.commit()
                return {"observation": _observation_json(existing), "duplicate": True,
                        "alertsTriggered": 0, "notificationsQueued": 0}
        raise
    await session.refresh(observation)
    return {"observation": _observation_json(observation), "duplicate": False,
            "alertsTriggered": 0, "notificationsQueued": 0}
