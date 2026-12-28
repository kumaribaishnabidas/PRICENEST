import os

os.environ.setdefault("JWT_ACCESS_SECRET", "test-access-secret-with-at-least-32-bytes")
os.environ.setdefault("JWT_REFRESH_SECRET", "test-refresh-secret-with-at-least-32-bytes")

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_register_rejects_short_password():
    response = client.post("/api/v1/auth/register", json={"email": "test@example.com", "password": "short", "full_name": "Test User"})
    assert response.status_code == 422

def test_login_rejects_invalid_email():
    response = client.post("/api/v1/auth/login", json={"email": "invalid", "password": "password"})
    assert response.status_code == 422

from app.schemas import RefreshRequest, RegisterRequest

def test_auth_requests_accept_existing_camel_case_contract():
    refresh = RefreshRequest.model_validate({"refreshToken": "r" * 32})
    assert refresh.refresh_token == "r" * 32
    registration = {
        "email": "new-user@example.com",
        "password": "long-enough-password",
        "fullName": "New User",
        
    }
    parsed = RegisterRequest.model_validate(registration)
    assert parsed.full_name == "New User"

def test_product_catalogue_rejects_out_of_range_limit():
    response = client.get("/api/v1/products?limit=0")
    assert response.status_code == 422
