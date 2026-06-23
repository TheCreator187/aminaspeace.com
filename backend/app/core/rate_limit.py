"""In-memory rate limiting by client IP (single-server NYC-Lab)."""

from __future__ import annotations

import time
from collections import defaultdict
from threading import Lock

from fastapi import HTTPException, Request, status


class RateLimiter:
    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, list[float]] = defaultdict(list)
        self._lock = Lock()

    def _client_ip(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()[:64]
        if request.client:
            return request.client.host
        return "unknown"

    def check(self, request: Request, bucket: str) -> None:
        key = f"{bucket}:{self._client_ip(request)}"
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            hits = [t for t in self._hits[key] if t > cutoff]
            if len(hits) >= self.max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait and try again.",
                )
            hits.append(now)
            self._hits[key] = hits


def make_limiter(max_requests: int, window_seconds: int = 60) -> RateLimiter:
    return RateLimiter(max_requests=max_requests, window_seconds=window_seconds)
