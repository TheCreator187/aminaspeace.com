"""Signed cookie + stateless browse tokens for admin-only OpenACH access."""

from __future__ import annotations

import hashlib
import hmac
import time

from app.core.config import settings

_COOKIE = "openach_admin"
_MAX_AGE = 8 * 3600


def _sign(payload: str) -> str:
    key = settings.amina_session_secret.encode()
    return hmac.new(key, payload.encode(), hashlib.sha256).hexdigest()


def _parse_signed(value: str | None) -> str | None:
    if not value or value.count(":") != 2:
        return None
    username, exp_s, sig = value.split(":", 2)
    body = f"{username}:{exp_s}"
    if not hmac.compare_digest(_sign(body), sig):
        return None
    try:
        if int(exp_s) < int(time.time()):
            return None
    except ValueError:
        return None
    return username


def make_openach_cookie(username: str) -> str:
    exp = int(time.time()) + _MAX_AGE
    body = f"{username}:{exp}"
    return f"{body}:{_sign(body)}"


def verify_openach_cookie(value: str | None) -> str | None:
    return _parse_signed(value)


def openach_cookie_name() -> str:
    return _COOKIE


def make_browse_token(username: str) -> str:
    """Stateless token (works across uvicorn workers)."""
    return make_openach_cookie(username)


def verify_browse_token(token: str | None) -> str | None:
    return _parse_signed(token)
