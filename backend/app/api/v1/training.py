from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.config import settings
from app.core.security import require_admin, require_team_user
from app.schemas.training import AdminPrequalifyLinkOut, PitchDraft, PrequalifyLinkOut, TrainingProgressOut, TrainingProgressUpdate
from app.services.training_progress import get_or_create_progress, progress_to_out, update_progress
from sqlalchemy import select
from app.models.team import TeamUser

router = APIRouter(prefix="/training")


@router.get("/progress", response_model=TrainingProgressOut)
async def get_my_progress(
    user: Annotated[str, Depends(require_team_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> TrainingProgressOut:
    row = await get_or_create_progress(db, user)
    return progress_to_out(row)


@router.put("/progress", response_model=TrainingProgressOut)
async def save_my_progress(
    body: TrainingProgressUpdate,
    user: Annotated[str, Depends(require_team_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> TrainingProgressOut:
    row = await update_progress(
        db,
        user,
        onboarding_completed=body.onboarding_completed,
        completed_modules=body.completed_modules,
        pitch_draft=body.pitch_draft.model_dump() if body.pitch_draft else None,
    )
    return progress_to_out(row)


def _prequalify_url(username: str) -> str:
    base = settings.purecapital_site_url.rstrip("/")
    return f"{base}/prequalify.html?rep={username}"


@router.get("/prequalify-link", response_model=PrequalifyLinkOut)
async def my_prequalify_link(
    user: Annotated[str, Depends(require_team_user)],
) -> PrequalifyLinkOut:
    return PrequalifyLinkOut(username=user, url=_prequalify_url(user))


@router.get("/prequalify-links", response_model=list[AdminPrequalifyLinkOut])
async def all_prequalify_links(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
) -> list[AdminPrequalifyLinkOut]:
    rows = (await db.execute(select(TeamUser).order_by(TeamUser.username))).scalars().all()
    return [
        AdminPrequalifyLinkOut(
            username=r.username,
            url=_prequalify_url(r.username),
            role=r.role,
            is_active=r.is_active,
        )
        for r in rows
    ]
