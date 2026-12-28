from app.main import app
from app.models import AlertNotification, PriceAlert


def test_alert_and_notification_models_map_expected_columns():
    assert "productVariantId" in PriceAlert.__table__.c
    assert "targetAmount" in PriceAlert.__table__.c
    assert "priceAlertId" in AlertNotification.__table__.c
    assert "nextAttemptAt" in AlertNotification.__table__.c
    assert any(\n        constraint.__class__.__name__ == "UniqueConstraint"\n        and [column.name for column in constraint.columns] == ["priceAlertId"]\n        for constraint in AlertNotification.__table__.constraints\n    )


def test_price_ingestion_route_is_registered():
    schema = app.openapi()
    assert "/api/v1/integrations/price-observations/{listing_id}" in schema["paths"]
