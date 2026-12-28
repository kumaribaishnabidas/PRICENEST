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
