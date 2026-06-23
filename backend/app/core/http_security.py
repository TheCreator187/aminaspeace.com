"""HTTP hardening middleware."""

from __future__ import annotations

import re

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings

_BLOCKED_PATHS = re.compile(
    r"^/(api/)?(docs|redoc|openapi\.json|\.env|\.git|wp-admin|wp-login|phpmyadmin)",
    re.I,
)
_SUSPICIOUS = re.compile(
    r"(union\s+select|sleep\s*\(|benchmark\s*\(|<script|javascript:|\.{2}/|/etc/passwd)",
    re.I,
)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        response.headers["X-XSS-Protection"] = "0"
        if request.url.scheme == "https" or settings.production_hardening:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["Cache-Control"] = "no-store"
        return response


class RequestGuardMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        path = request.url.path
        if _BLOCKED_PATHS.search(path):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        raw = f"{path}?{request.url.query}"
        if _SUSPICIOUS.search(raw):
            return JSONResponse({"detail": "Bad request"}, status_code=400)
        if request.method in ("POST", "PUT", "PATCH"):
            length = request.headers.get("content-length")
            if length and length.isdigit():
                size = int(length)
                max_bytes = settings.max_request_body_bytes
                if request.url.path.startswith(f"{settings.api_prefix}/messages"):
                    max_bytes = settings.team_message_max_attachment_bytes * 6
                if size > max_bytes:
                    return JSONResponse({"detail": "Payload too large"}, status_code=413)
        return await call_next(request)
