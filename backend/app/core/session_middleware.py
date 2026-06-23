"""Log authenticated API usage into the active user session."""

from __future__ import annotations

import asyncio
import time

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.core.security import session_id_from_request
from app.core.database import SessionLocal
from app.services.session_log import append_activity

# Debounce identical path logs per session
_last: dict[tuple[str, str], float] = {}
_DEBOUNCE_SEC = 20
_SKIP_SUFFIXES = ("/auth/me",)


class SessionActivityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        path = request.url.path
        if not path.startswith("/api/v1/") or request.method == "OPTIONS":
            return response
        if path.endswith("/auth/login") or path.endswith("/auth/logout"):
            return response
        auth = request.headers.get("authorization", "")
        if not auth.lower().startswith("bearer "):
            return response
        from fastapi.security import HTTPAuthorizationCredentials

        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=auth.split(" ", 1)[1])
        sid = session_id_from_request(creds)
        if not sid:
            return response
        if any(path.endswith(s) for s in _SKIP_SUFFIXES):
            return response
        key = (sid, f"{request.method}:{path}")
        now = time.monotonic()
        if now - _last.get(key, 0) < _DEBOUNCE_SEC:
            return response
        _last[key] = now

        async def _log():
            try:
                async with SessionLocal() as db:
                    await append_activity(
                        db,
                        sid,
                        activity_type="api",
                        detail=f"{request.method} {path}",
                        meta={"status": response.status_code},
                    )
                    await db.commit()
            except Exception:
                pass

        asyncio.create_task(_log())
        return response
