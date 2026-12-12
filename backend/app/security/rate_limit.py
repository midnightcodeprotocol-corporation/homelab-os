"""In-memory sliding-window rate limiter for authentication endpoints."""
import threading
import time


class RateLimiter:
    """Bounded sliding-window rate limiter keyed by client IP."""

    def __init__(self, max_attempts: int = 8, window_seconds: int = 300, max_keys: int = 4096) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self.max_keys = max_keys
        self._attempts: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _prune_stale(self, cutoff: float) -> None:
        """Evict expired entries to prevent unbounded memory growth under IP-spray attacks."""
        stale = [k for k, ts_list in self._attempts.items() if not any(t > cutoff for t in ts_list)]
        for k in stale:
            del self._attempts[k]
        if len(self._attempts) >= self.max_keys:
            # Evict oldest inserted key if still at capacity
            oldest = next(iter(self._attempts))
            del self._attempts[oldest]

    def is_limited(self, key: str) -> bool:
        """Return True if the key has exceeded max_attempts within window_seconds."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            recent = [ts for ts in self._attempts.get(key, []) if ts > cutoff]
            if recent:
                self._attempts[key] = recent
            else:
                self._attempts.pop(key, None)
            return len(recent) >= self.max_attempts

    def record_failure(self, key: str) -> None:
        """Record a failed attempt for the given key."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            if key not in self._attempts and len(self._attempts) >= self.max_keys:
                self._prune_stale(cutoff)
            recent = [ts for ts in self._attempts.get(key, []) if ts > cutoff]
            recent.append(now)
            self._attempts[key] = recent

    def reset(self, key: str) -> None:
        """Clear recorded failures for a key after successful auth."""
        with self._lock:
            self._attempts.pop(key, None)


login_rate_limiter = RateLimiter(max_attempts=8, window_seconds=300)
setup_rate_limiter = RateLimiter(max_attempts=5, window_seconds=300)
