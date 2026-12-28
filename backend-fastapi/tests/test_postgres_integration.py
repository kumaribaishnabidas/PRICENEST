import os
from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4

import pytest
import pytest_asyncio
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.models import (
    AlertNotification,
    Base,
    PriceAlert,
    PriceIngestionAudit,
    PriceObservation,
    Product,
    ProductVariant,
    Retailer,
    RetailerListing,
    User,
)


@pytest_asyncio.fixture
async def postgres_session():
    database_url = os.environ.get("TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("TEST_DATABASE_URL is not configured; PostgreSQL integration test skipped.")
    engine = create_async_engine(database_url, pool_pre_ping=True)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with factory() as session:
            yield session
    finally:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.drop_all)
        await engine.dispose()


@pytest.mark.asyncio
async def test_prisma_mapped_price_and_alert_records_round_trip(postgres_session):
    session = postgres_session
    user_id, product_id = str(uuid4()), str(uuid4())
    variant_id, retailer_id = str(uuid4()), str(uuid4())
    listing_id, alert_id, notification_id = (
        str(uuid4()), str(uuid4()), str(uuid4())
    )

    session.add_all([
        User(
            id=user_id, email=f"{user_id}@integration.test",
            password_hash="argon2-test-hash", full_name="Integration User",
        ),
        Product(
            id=product_id, name="Integration Device",
            brand="Example", status="ACTIVE",
        ),
        Retailer(
            id=retailer_id, name="Integration Retailer", status="ACTIVE",
        ),
    ])
    await session.flush()
    session.add(ProductVariant(
        id=variant_id, product_id=product_id, sku="INT-001",
        attributes={"colour": "graphite"},
    ))
    await session.flush()
    session.add(RetailerListing(
        id=listing_id, retailer_id=retailer_id,
        product_variant_id=variant_id, external_id="integration-listing",
        product_url="https://retailer.example/item",
        title_at_source="Integration Device", currency="INR",
        verification_status="VERIFIED",
    ))
    session.add(PriceAlert(
        id=alert_id, user_id=user_id, product_variant_id=variant_id,
        target_amount=Decimal("12000.00"), currency="INR",
        status="TRIGGERED",
    ))
    await session.flush()
    session.add_all([
        PriceObservation(
            id=str(uuid4()), listing_id=listing_id,
            amount=Decimal("11999.00"), currency="INR",
            source_label="integration-test",
            observed_at=datetime.now(timezone.utc).replace(tzinfo=None),
            shipping_amount=Decimal("0.00"),
            external_observation_id="integration-observation-1",
        ),
        AlertNotification(
            id=notification_id, user_id=user_id, price_alert_id=alert_id,
            status="PENDING", attempts=0,
        ),
        PriceIngestionAudit(
            id=str(uuid4()), retailer_id=retailer_id, listing_id=listing_id,
            external_observation_id="integration-observation-1",
            outcome="ACCEPTED",
        ),
    ])
    await session.commit()

    count = await session.scalar(
        select(func.count()).select_from(PriceObservation).where(
            PriceObservation.listing_id == listing_id
        )
    )
    assert count == 1
    notification = await session.get(AlertNotification, notification_id)
    assert notification.status == "PENDING"
    assert notification.price_alert_id == alert_id
