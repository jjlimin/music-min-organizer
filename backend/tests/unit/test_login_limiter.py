"""The login limiter on its own, with a fake clock."""

from app.auth import LoginLimiter


def test_limiter_unblocks_after_window():
    now = [1000.0]
    limiter = LoginLimiter(max_failures=2, window_seconds=60, clock=lambda: now[0])
    limiter.record_failure("1.2.3.4")
    now[0] += 10
    limiter.record_failure("1.2.3.4")
    assert limiter.retry_after("1.2.3.4") == 50
    assert limiter.retry_after("5.6.7.8") == 0  # other addresses are not affected
    now[0] += 50
    assert limiter.retry_after("1.2.3.4") == 0
