from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.v1.router import api_router
from app.core.config import settings, validate_security_config
from app.core.database import init_db
from app.core.http_security import RequestGuardMiddleware, SecurityHeadersMiddleware
from app.core.session_middleware import SessionActivityMiddleware


@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_security_config()
    from app.core.team_users import bundled_seed_users
    import logging
    logging.getLogger(__name__).info("Team auth: %s user(s) loaded", len(bundled_seed_users()))
    await init_db()
    yield


_openapi_url = None if settings.disable_api_docs else "/openapi.json"
_docs_url = None if settings.disable_api_docs else "/docs"
_redoc_url = None if settings.disable_api_docs else "/redoc"

app = FastAPI(
    title=settings.app_name,
    description=(
        "Business lead finder using public data only. "
        "Personal loan leads via voluntary opt-in forms."
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url=_docs_url,
    redoc_url=_redoc_url,
    openapi_url=_openapi_url,
)

if settings.production_hardening:
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=settings.trusted_host_list,
    )

app.add_middleware(SessionActivityMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestGuardMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "app": settings.app_name}
