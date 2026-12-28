import pytest

from app.notification_worker import _webhook_config


def test_webhook_requires_credentials(monkeypatch):
    monkeypatch.delenv("NOTIFICATION_WEBHOOK_URL", raising=False)
    monkeypatch.delenv("NOTIFICATION_WEBHOOK_TOKEN", raising=False)
    with pytest.raises(RuntimeError):
        _webhook_config()


def test_webhook_rejects_plain_http_outside_localhost(monkeypatch):
    monkeypatch.setenv("NOTIFICATION_WEBHOOK_URL", "http://example.com/hook")
    monkeypatch.setenv("NOTIFICATION_WEBHOOK_TOKEN", "test-token")
    with pytest.raises(RuntimeError):
        _webhook_config()


def test_webhook_accepts_https(monkeypatch):
    monkeypatch.setenv("NOTIFICATION_WEBHOOK_URL", "https://example.com/hook")
    monkeypatch.setenv("NOTIFICATION_WEBHOOK_TOKEN", "test-token")
    assert _webhook_config() == (
        "https://example.com/hook",
        "test-token",
    )
