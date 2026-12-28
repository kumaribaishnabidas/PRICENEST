from decimal import Decimal
from uuid import uuid4
from datetime import datetime, timezone

import jwt
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.models import AlertNotification, PriceAlert, Product, ProductVariant, User
from app.settings import settings

router = APIRouter(prefix="/api/v1/products/me", tags=["price alerts"])


class PriceAlertCreate(BaseModel):
    productVariantId: str = Field(min_length=1, max_length=128)
    targetAmount: Decimal = Field(gt=Decimal("0"), le=Decimal("9999999999.99"), max_digits=12, decimal_places=2)
    currency: str = Field(pattern=r"^[A-Z]{3}$")


async def _user_id(authorization: str | None, session: AsyncSession) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication is required.")
    try:
        payload = jwt.decode(
            authorization[7:].strip(),
            settings.jwt_access_secret,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Access token is invalid or expired.") from exc
    if payload.get("type") != "access" or not payload.get("sub"):
        raise HTTPException(status_code=401, detail="Access token is invalid.")
    user_id = payload["sub"]
    if await session.scalar(select(User.id).where(User.id == user_id)) is None:
        raise HTTPException(status_code=401, detail="User account is unavailable.")
    return user_id


def _alert_json(alert: PriceAlert) -> dict:
    return {
        "id": alert.id,
        "userId": alert.user_id,
        "productVariantId": alert.product_variant_id,
        "targetAmount": alert.target_amount,
        "currency": alert.currency,
        "status": alert.status,
        "createdAt": alert.created_at,
    }


@router.get("/price-alerts")
async def list_price_alerts(
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _user_id(authorization, session)
    alerts = (await session.scalars(
        select(PriceAlert).where(PriceAlert.user_id == user_id)
        .order_by(PriceAlert.created_at.desc())
    )).all()
    return [_alert_json(alert) for alert in alerts]


@router.post("/price-alerts", status_code=201)
async def create_price_alert(
    body: PriceAlertCreate,
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _user_id(authorization, session)
    variant_id = body.productVariantId.strip()
    variant = await session.scalar(
        select(ProductVariant.id).join(Product, Product.id == ProductVariant.product_id)
        .where(ProductVariant.id == variant_id, Product.status == "ACTIVE")
    )
    if variant is None:
        raise HTTPException(status_code=404, detail="Active product variant was not found.")
    alert = PriceAlert(
        id=str(uuid4()),
        user_id=user_id,
        product_variant_id=variant_id,
        target_amount=body.targetAmount,
        currency=body.currency,
        status="ACTIVE",
    )
    session.add(alert)
    await session.commit()
    await session.refresh(alert)
    return _alert_json(alert)


async def _transition_alert(
    alert_id: str,
    user_id: str,
    allowed_statuses: tuple[str, ...],
    new_status: str,
    message: str,
    session: AsyncSession,
):
    result = await session.execute(
        update(PriceAlert)
        .where(
            PriceAlert.id == alert_id,
            PriceAlert.user_id == user_id,
            PriceAlert.status.in_(allowed_statuses),
        )
        .values(status=new_status)
        .returning(PriceAlert)
    )
    alert = result.scalar_one_or_none()
    if alert is None:
        await session.rollback()
        raise HTTPException(status_code=404, detail=message)
    await session.commit()
    await session.refresh(alert)
    return _alert_json(alert)


@router.patch("/price-alerts/{alert_id}/pause")
async def pause_price_alert(
    alert_id: str,
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _user_id(authorization, session)
    return await _transition_alert(alert_id, user_id, ("ACTIVE",), "PAUSED", "Active price alert was not found.", session)


@router.patch("/price-alerts/{alert_id}/resume")
async def resume_price_alert(
    alert_id: str,
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _user_id(authorization, session)
    return await _transition_alert(alert_id, user_id, ("PAUSED",), "ACTIVE", "Paused price alert was not found.", session)


@router.patch("/price-alerts/{alert_id}/archive")
async def archive_price_alert(
    alert_id: str,
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _user_id(authorization, session)
    return await _transition_alert(
        alert_id, user_id, ("ACTIVE", "PAUSED", "TRIGGERED"), "ARCHIVED",
        "Archivable price alert was not found.", session,
    )


@router.get("/notifications")
async def list_notifications(
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _user_id(authorization, session)
    notifications = (await session.scalars(
        select(AlertNotification).where(AlertNotification.user_id == user_id)
        .order_by(AlertNotification.created_at.desc()).limit(50)
    )).all()
    return [{
        "id": item.id,
        "priceAlertId": item.price_alert_id,
        "status": item.status,
        "attempts": item.attempts,
        "lastError": item.last_error,
        "createdAt": item.created_at,
        "updatedAt": item.updated_at,
        "sentAt": item.sent_at,
    } for item in notifications]
