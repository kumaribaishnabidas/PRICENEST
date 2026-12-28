from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

def test_health_endpoint_returns_service_status():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["runtime"] == "python"
