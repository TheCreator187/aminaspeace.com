"""Brute-force protection for team login."""

from __future__ import annotations

import asyncio
import time
from collections import defaultdict

from fastapi import HTTPException, Request, status

from app.core.config import settings

_lock = asyncio.Lock()
_ip_failures: dict[str, list[float]] = defaultdict(list)
_user_failures: dict[str, list[float]] = defaultdict(list)


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    if request.client:
        return request.client.host
    return "unknown"


def _prune(bucket: list[float], window: float) -> list[float]:
    cutoff = time.monotonic() - window
    return [t for t in bucket if t > cutoff]


async def ensure_login_allowed(request: Request, username: str) -> None:
    window = settings.login_lockout_minutes * 60
    ip = client_ip(request)
    user = username.strip().lower()[:64]
    async with _lock:
        ip_hits = _prune(_ip_failures[ip], window)
        user_hits = _prune(_user_failures[user], window)
        if len(ip_hits) >= settings.login_max_attempts_per_ip:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many login attempts. Try again later.",
            )
        if len(user_hits) >= settings.login_max_attempts_per_user:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many login attempts. Try again later.",
            )


async def record_login_failure(request: Request, username: str) -> None:
    window = settings.login_lockout_minutes * 60
    ip = client_ip(request)
    user = username.strip().lower()[:64]
    now = time.monotonic()
    async with _lock:
        _ip_failures[ip] = _prune(_ip_failures[ip], window) + [now]
        _user_failures[user] = _prune(_user_failures[user], window) + [now]


async def clear_login_failures(request: Request, username: str) -> None:
    ip = client_ip(request)
    user = username.strip().lower()[:64]
    async with _lock:
        _ip_failures.pop(ip, None)
        _user_failures.pop(user, None)
