"""Shared FastAPI dependencies."""

from fastapi import Request

from app.core.config import settings
from app.core.rate_limit import make_limiter

_public_limiter = make_limiter(
    max_requests=settings.public_rate_limit_per_minute,
    window_seconds=60,
)
_api_limiter = make_limiter(
    max_requests=settings.api_rate_limit_per_minute,
    window_seconds=60,
)


async def enforce_public_rate_limit(request: Request) -> None:
    _public_limiter.check(request, "public")


async def enforce_api_rate_limit(request: Request) -> None:
    _api_limiter.check(request, "api")
