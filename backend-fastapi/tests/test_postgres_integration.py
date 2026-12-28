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
    Wishlist,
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


@pytest.mark.asyncio
async def test_price_ingestion_api_triggers_alert_once_and_queues_notification(
    postgres_session, monkeypatch
):
    from httpx import ASGITransport, AsyncClient

    from app.database import get_session
    from app.main import app

    session = postgres_session
    user_id, product_id = str(uuid4()), str(uuid4())
    variant_id = str(uuid4())
    retailer_id = "retailer-integration"
    listing_id, alert_id = "listing-integration", str(uuid4())
    user = User(
        id=user_id,
        email=f"{user_id}@api-integration.test",
        password_hash="argon2-test-hash",
        full_name="API Integration User",
    )
    product = Product(
        id=product_id, name="API Integration Device",
        brand="Example", status="ACTIVE",
    )
    retailer = Retailer(
        id=retailer_id, name="API Integration Retailer", status="ACTIVE",
    )
    session.add_all([user, product, retailer])
    await session.flush()
    session.add(ProductVariant(
        id=variant_id, product_id=product_id, sku="API-INT-001",
        attributes={"finish": "graphite"},
    ))
    await session.flush()
    session.add_all([
        RetailerListing(
            id=listing_id, retailer_id=retailer_id,
            product_variant_id=variant_id, external_id="api-integration-listing",
            product_url="https://retailer.example/api-integration",
            title_at_source="API Integration Device", currency="INR",
            verification_status="VERIFIED",
        ),
        PriceAlert(
            id=alert_id, user_id=user_id, product_variant_id=variant_id,
            target_amount=Decimal("11000.00"), currency="INR", status="ACTIVE",
        ),
    ])
    await session.commit()

    ingestion_secret = "integration-test-retailer-secret-with-high-entropy"
    monkeypatch.setenv(
        "PRICE_INGESTION_API_KEY_RETAILER_INTEGRATION", ingestion_secret
    )

    async def override_session():
        yield session

    app.dependency_overrides[get_session] = override_session
    try:
        payload = {
            "amount": "10000.00",
            "currency": "INR",
            "sourceLabel": "integration-test",
            "observedAt": datetime.now(timezone.utc).isoformat(),
            "shippingAmount": "500.00",
            "externalObservationId": "api-integration-observation-1",
        }
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            first = await client.post(
                f"/api/v1/integrations/price-observations/{listing_id}",
                json=payload,
                headers={"X-Price-Ingestion-Key": ingestion_secret},
            )
            assert first.status_code == 201, first.text
            assert {"id", "wishlistId", "variantId", "addedAt"} <= set(first.json())
            assert first.json()["duplicate"] is False
            assert first.json()["alertsTriggered"] == 1
            assert first.json()["notificationsQueued"] == 1

            duplicate = await client.post(
                f"/api/v1/integrations/price-observations/{listing_id}",
                json=payload,
                headers={"X-Price-Ingestion-Key": ingestion_secret},
            )
            assert duplicate.status_code == 409, duplicate.text
            assert duplicate.json()["duplicate"] is True
            assert duplicate.json()["alertsTriggered"] == 0
            assert duplicate.json()["notificationsQueued"] == 0

        alert = await session.get(PriceAlert, alert_id)
        assert alert.status == "TRIGGERED"
        notification_count = await session.scalar(
            select(func.count()).select_from(AlertNotification).where(
                AlertNotification.price_alert_id == alert_id
            )
        )
        observation_count = await session.scalar(
            select(func.count()).select_from(PriceObservation).where(
                PriceObservation.listing_id == listing_id
            )
        )
        assert notification_count == 1
        assert observation_count == 1
    finally:
        app.dependency_overrides.pop(get_session, None)


@pytest.mark.asyncio
async def test_public_product_detail_comparison_and_history(postgres_session):
    from datetime import timedelta
    from httpx import ASGITransport, AsyncClient

    from app.database import get_session
    from app.main import app

    session = postgres_session
    product_id, variant_id = str(uuid4()), str(uuid4())
    retailer_id, listing_id = str(uuid4()), str(uuid4())
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    session.add_all([
        Product(id=product_id, name="Verified Test Headphones", brand="Studio", status="ACTIVE"),
        Retailer(id=retailer_id, name="Verified Test Store", status="ACTIVE"),
    ])
    await session.flush()
    session.add(ProductVariant(
        id=variant_id, product_id=product_id, sku="HEADPHONES-BLK",
        gtin="8901234567890", attributes={"colour": "black"},
    ))
    await session.flush()
    session.add(RetailerListing(
        id=listing_id, retailer_id=retailer_id, product_variant_id=variant_id,
        external_id="verified-headphones-1", product_url="https://store.example/headphones",
        title_at_source="Studio Headphones Black", currency="INR",
        verification_status="VERIFIED",
    ))
    await session.flush()
    session.add_all([
        PriceObservation(
            id=str(uuid4()), listing_id=listing_id, amount=Decimal("4999.00"),
            currency="INR", source_label="integration-test", observed_at=now - timedelta(days=1),
            shipping_amount=Decimal("100.00"), external_observation_id="headphones-old",
        ),
        PriceObservation(
            id=str(uuid4()), listing_id=listing_id, amount=Decimal("4599.00"),
            currency="INR", source_label="integration-test", observed_at=now,
            shipping_amount=Decimal("100.00"), external_observation_id="headphones-latest",
        ),
    ])
    await session.commit()

    async def override_session():
        yield session

    app.dependency_overrides[get_session] = override_session
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            detail = await client.get(f"/api/v1/products/{product_id}")
            comparison = await client.get(f"/api/v1/products/variants/{variant_id}/compare")
            history = await client.get(f"/api/v1/products/listings/{listing_id}/history")
        assert detail.status_code == 200, detail.text
        assert detail.json()["variants"][0]["listings"][0]["id"] == listing_id
        assert comparison.status_code == 200, comparison.text
        offer = comparison.json()["currencyGroups"][0]["offers"][0]
        assert offer["amount"] == "4599.00"
        assert offer["totalAmount"] == "4699.00"
        assert history.status_code == 200, history.text
        assert len(history.json()) == 2
    finally:
        app.dependency_overrides.pop(get_session, None)


@pytest.mark.asyncio
async def test_wishlist_is_user_scoped_and_matches_nestjs_contract(postgres_session):
    from datetime import timedelta
    import jwt
    from httpx import ASGITransport, AsyncClient

    from app.database import get_session
    from app.main import app
    from app.settings import settings

    session = postgres_session
    user_id, other_user_id = str(uuid4()), str(uuid4())
    product_id, variant_id = str(uuid4()), str(uuid4())
    wishlist_id = str(uuid4())
    session.add_all([
        User(id=user_id, email=f"{user_id}@wishlist.test", password_hash="test", full_name="Wishlist Owner"),
        User(id=other_user_id, email=f"{other_user_id}@wishlist.test", password_hash="test", full_name="Other User"),
        Product(id=product_id, name="Wishlist Product", status="ACTIVE"),
    ])
    await session.flush()
    session.add(ProductVariant(id=variant_id, product_id=product_id, sku="WISH-001"))
    session.add(Wishlist(id=wishlist_id, user_id=user_id, name="Saved Products"))
    await session.commit()
    token = jwt.encode({
        "sub": user_id, "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
    }, settings.jwt_access_secret, algorithm=settings.jwt_algorithm)
    other_token = jwt.encode({
        "sub": other_user_id, "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
    }, settings.jwt_access_secret, algorithm=settings.jwt_algorithm)

    async def override_session():
        yield session

    app.dependency_overrides[get_session] = override_session
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            headers = {"Authorization": f"Bearer {token}"}
            first = await client.post(f"/api/v1/products/me/wishlists/{wishlist_id}/items", json={"variantId": variant_id}, headers=headers)
            assert first.status_code == 201, first.text
            duplicate = await client.post(f"/api/v1/products/me/wishlists/{wishlist_id}/items", json={"variantId": variant_id}, headers=headers)
            assert duplicate.status_code == 409, duplicate.text
            created = await client.post(
                "/api/v1/products/me/wishlists", json={"name": "Price Watch"}, headers=headers
            )
            assert created.status_code == 201, created.text
            assert created.json()["name"] == "Price Watch"
            blank_name = await client.post(
                "/api/v1/products/me/wishlists", json={"name": "   "}, headers=headers
            )
            assert blank_name.status_code == 422

            listing = await client.get("/api/v1/products/me/wishlists", headers=headers)
            assert listing.status_code == 200, listing.text
            assert len(listing.json()) == 2
            owned = next(item for item in listing.json() if item["id"] == wishlist_id)
            assert owned["userId"] == user_id
            assert len(owned["items"]) == 1
            assert owned["items"][0]["wishlistId"] == wishlist_id
            item_id = owned["items"][0]["id"]
            removed = await client.delete(f"/api/v1/products/me/wishlists/{wishlist_id}/items/{item_id}", headers=headers)
            assert removed.status_code == 200 and removed.json() == {"deleted": True}
            forbidden = await client.get("/api/v1/products/me/wishlists", headers={"Authorization": f"Bearer {other_token}"})
            assert forbidden.status_code == 200
            assert forbidden.json() == []
            foreign = await client.post(f"/api/v1/products/me/wishlists/{wishlist_id}/items", json={"variantId": variant_id}, headers={"Authorization": f"Bearer {other_token}"})
            assert foreign.status_code == 404
    finally:
        app.dependency_overrides.pop(get_session, None)


@pytest.mark.asyncio
async def test_price_alert_lifecycle_and_notifications_are_user_scoped(postgres_session):
    from datetime import timedelta
    import jwt
    from httpx import ASGITransport, AsyncClient

    from app.database import get_session
    from app.main import app
    from app.settings import settings

    session = postgres_session
    user_id, other_user_id = str(uuid4()), str(uuid4())
    product_id, variant_id = str(uuid4()), str(uuid4())
    alert_id = str(uuid4())
    session.add_all([
        User(id=user_id, email=f"{user_id}@alerts.test", password_hash="test", full_name="Alert Owner"),
        User(id=other_user_id, email=f"{other_user_id}@alerts.test", password_hash="test", full_name="Other User"),
        Product(id=product_id, name="Alert Product", status="ACTIVE"),
    ])
    await session.flush()
    session.add(ProductVariant(id=variant_id, product_id=product_id, sku="ALERT-001"))
    session.add(PriceAlert(
        id=alert_id, user_id=user_id, product_variant_id=variant_id,
        target_amount=Decimal("2500.00"), currency="INR", status="ACTIVE",
    ))
    await session.flush()
    session.add(AlertNotification(
        id=str(uuid4()), user_id=user_id, price_alert_id=alert_id,
        status="PENDING", attempts=0,
    ))
    await session.commit()

    def make_token(subject):
        return jwt.encode({
            "sub": subject, "type": "access",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        }, settings.jwt_access_secret, algorithm=settings.jwt_algorithm)

    async def override_session():
        yield session

    app.dependency_overrides[get_session] = override_session
    try:
        headers = {"Authorization": f"Bearer {make_token(user_id)}"}
        other_headers = {"Authorization": f"Bearer {make_token(other_user_id)}"}
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            listed = await client.get("/api/v1/products/me/price-alerts", headers=headers)
            assert listed.status_code == 200
            assert [row["id"] for row in listed.json()] == [alert_id]

            created = await client.post(
                "/api/v1/products/me/price-alerts",
                json={"productVariantId": variant_id, "targetAmount": "1999.99", "currency": "INR"},
                headers=headers,
            )
            assert created.status_code == 201, created.text
            created_id = created.json()["id"]
            assert created.json()["status"] == "ACTIVE"

            invalid = await client.post(
                "/api/v1/products/me/price-alerts",
                json={"productVariantId": variant_id, "targetAmount": "0", "currency": "INR"},
                headers=headers,
            )
            assert invalid.status_code == 422

            foreign = await client.patch(
                f"/api/v1/products/me/price-alerts/{alert_id}/pause", headers=other_headers
            )
            assert foreign.status_code == 404

            paused = await client.patch(
                f"/api/v1/products/me/price-alerts/{created_id}/pause", headers=headers
            )
            assert paused.status_code == 200 and paused.json()["status"] == "PAUSED"
            resumed = await client.patch(
                f"/api/v1/products/me/price-alerts/{created_id}/resume", headers=headers
            )
            assert resumed.status_code == 200 and resumed.json()["status"] == "ACTIVE"
            archived = await client.patch(
                f"/api/v1/products/me/price-alerts/{created_id}/archive", headers=headers
            )
            assert archived.status_code == 200 and archived.json()["status"] == "ARCHIVED"
            cannot_resume = await client.patch(
                f"/api/v1/products/me/price-alerts/{created_id}/resume", headers=headers
            )
            assert cannot_resume.status_code == 404

            notifications = await client.get("/api/v1/products/me/notifications", headers=headers)
            assert notifications.status_code == 200
            assert len(notifications.json()) == 1
            assert notifications.json()[0]["priceAlertId"] == alert_id
            foreign_notifications = await client.get(
                "/api/v1/products/me/notifications", headers=other_headers
            )
            assert foreign_notifications.status_code == 200
            assert foreign_notifications.json() == []
    finally:
        app.dependency_overrides.pop(get_session, None)
