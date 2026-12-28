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
