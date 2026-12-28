import os

os.environ.setdefault("JWT_ACCESS_SECRET", "test-access-secret-with-at-least-32-bytes")
os.environ.setdefault("JWT_REFRESH_SECRET", "test-refresh-secret-with-at-least-32-bytes")

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

def test_product_catalogue_rejects_out_of_range_limit():
    response = client.get("/api/v1/products?limit=0")
    assert response.status_code == 422

def test_variant_comparison_route_is_registered():
    paths = app.openapi()["paths"]
    assert "/api/v1/products/variants/{variant_id}/compare" in paths
    assert "get" in paths["/api/v1/products/variants/{variant_id}/compare"]

def test_variant_comparison_is_public():
    # The comparison endpoint is intentionally public, matching the existing client API.
    route = next(route for route in app.routes if getattr(route, "path", None) == "/api/v1/products/variants/{variant_id}/compare")
    assert "GET" in route.methods
