import os

os.environ.setdefault("JWT_ACCESS_SECRET", "test-access-secret-with-at-least-32-bytes")
os.environ.setdefault("JWT_REFRESH_SECRET", "test-refresh-secret-with-at-least-32-bytes")

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

def test_product_catalogue_rejects_out_of_range_limit():
    response = client.get("/api/v1/products?limit=0")
    assert response.status_code == 422

def test_product_routes_are_registered():
    paths = app.openapi()["paths"]
    assert "/api/v1/products/variants/{variant_id}/compare" in paths
    assert "get" in paths["/api/v1/products/variants/{variant_id}/compare"]
    assert "/api/v1/products/listings/{listing_id}/history" in paths
    assert "get" in paths["/api/v1/products/listings/{listing_id}/history"]
    assert "get" in paths["/api/v1/products/{product_id}"]

def test_variant_comparison_is_public():
    operation = app.openapi()["paths"]["/api/v1/products/variants/{variant_id}/compare"]["get"]
    assert "security" not in operation


def test_price_ingestion_route_is_registered():
    paths = app.openapi()["paths"]
    assert "/api/v1/integrations/price-observations/{listing_id}" in paths
    assert "post" in paths["/api/v1/integrations/price-observations/{listing_id}"]


def test_price_observation_schema_accepts_camel_case_and_decimal_money():
    from app.price_ingestion import PriceObservationWrite
    payload = PriceObservationWrite.model_validate({
        "amount": "1299.00",
        "currency": "INR",
        "sourceLabel": "Approved feed",
        "observedAt": "2026-12-28T10:30:00Z",
        "externalObservationId": "feed-001",
        "shippingAmount": "40.00",
    })
    assert str(payload.amount) == "1299.00"
    assert payload.external_observation_id == "feed-001"


def test_price_observation_schema_rejects_invalid_currency_and_money():
    import pytest
    from pydantic import ValidationError
    from app.price_ingestion import PriceObservationWrite
    base = {"amount": "10.00", "currency": "inr", "sourceLabel": "feed",
            "observedAt": "2026-12-28T10:30:00Z"}
    with pytest.raises(ValidationError):
        PriceObservationWrite.model_validate(base)
    base["currency"] = "INR"
    base["amount"] = "10.001"
    with pytest.raises(ValidationError):
        PriceObservationWrite.model_validate(base)
