"""In-process sliding-window rate limiter."""

from __future__ import annotations

import time
from collections import defaultdict, deque

from app.core.config import get_settings
from app.core.exceptions import RateLimitedError


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self.per_minute_override: int | None = None

    def reset(self) -> None:
        self._hits.clear()
        self.per_minute_override = None

    @property
    def limit(self) -> int:
        if self.per_minute_override is not None:
            return self.per_minute_override
        return get_settings().rate_limit_per_minute

    def check(self, key: str) -> None:
        now = time.monotonic()
        bucket = self._hits[key]
        while bucket and now - bucket[0] > 60:
            bucket.popleft()
        if len(bucket) >= self.limit:
            raise RateLimitedError("Rate limit exceeded. Try again in a minute.")
        bucket.append(now)


rate_limiter = RateLimiter()
