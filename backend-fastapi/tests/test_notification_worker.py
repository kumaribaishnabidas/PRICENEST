import pytest

from app.notification_worker import _retry_delay_seconds, _webhook_config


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



def test_retry_delay_is_exponential_and_bounded():
    assert [_retry_delay_seconds(attempt) for attempt in range(1, 7)] == [
        30, 60, 120, 240, 480, 960
    ]
    assert _retry_delay_seconds(20) == 3600


def test_retry_delay_does_not_go_below_first_attempt():
    assert _retry_delay_seconds(0) == 30
