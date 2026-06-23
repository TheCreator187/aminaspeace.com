from fastapi import APIRouter, Depends

from app.api.v1 import admin, auth, calendar, crm, openach_admin, inquiries, leads, messages, profile, public, training, voip, voip_webhooks, weather
from app.core.dependencies import enforce_api_rate_limit, enforce_public_rate_limit
from app.core.security import require_team_user

api_router = APIRouter()
api_router.include_router(auth.router, tags=["auth"])
api_router.include_router(openach_admin.router, tags=["openach"])
api_router.add_api_route(
    "/profile/avatars/{username}",
    profile.serve_avatar,
    methods=["GET"],
    tags=["profile"],
    response_model=None,
)
api_router.include_router(voip_webhooks.router, tags=["voip"])
api_router.include_router(
    public.router,
    tags=["public"],
    dependencies=[Depends(enforce_public_rate_limit)],
)

protected = APIRouter(
    dependencies=[Depends(require_team_user), Depends(enforce_api_rate_limit)],
)
protected.include_router(leads.router, tags=["leads"])
protected.include_router(crm.router, tags=["crm"])
protected.include_router(inquiries.router, tags=["inquiries"])
protected.include_router(training.router, tags=["training"])
protected.include_router(messages.router, tags=["messages"])
protected.include_router(calendar.router, tags=["calendar"])
protected.include_router(profile.router, tags=["profile"])
protected.include_router(weather.router, tags=["weather"])
protected.include_router(voip.router, tags=["voip"])
protected.include_router(admin.router, tags=["admin"])
api_router.include_router(protected)
