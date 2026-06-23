from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.team import TeamUser
from app.models.training_progress import UserTrainingProgress
from app.schemas.training import PitchDraft, TrainingProgressOut

TOTAL_TRAINING_MODULES = 12  # 11 sales chapters + CRM guide


def _pitch_from_row(data: dict | None) -> PitchDraft:
    raw = data or {}
    return PitchDraft(
        opening=str(raw.get("opening", "")),
        qualifying=str(raw.get("qualifying", "")),
        productFit=str(raw.get("productFit", "")),
        featuresBenefits=str(raw.get("featuresBenefits", "")),
        close=str(raw.get("close", "")),
    )


def progress_to_out(row: UserTrainingProgress) -> TrainingProgressOut:
    modules = list(row.completed_modules or [])
    return TrainingProgressOut(
        username=row.username,
        onboarding_completed=bool(row.onboarding_completed),
        completed_modules=modules,
        pitch_draft=_pitch_from_row(row.pitch_draft),
        updated_at=row.updated_at,
    )


async def get_or_create_progress(db: AsyncSession, username: str) -> UserTrainingProgress:
    row = await db.get(UserTrainingProgress, username)
    if row:
        return row
    row = UserTrainingProgress(
        username=username,
        onboarding_completed=False,
        completed_modules=[],
        pitch_draft={},
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


async def update_progress(
    db: AsyncSession,
    username: str,
    *,
    onboarding_completed: bool | None = None,
    completed_modules: list[str] | None = None,
    pitch_draft: dict | None = None,
) -> UserTrainingProgress:
    row = await get_or_create_progress(db, username)
    if onboarding_completed is not None:
        row.onboarding_completed = onboarding_completed
    if completed_modules is not None:
        row.completed_modules = completed_modules
    if pitch_draft is not None:
        row.pitch_draft = pitch_draft
    await db.commit()
    await db.refresh(row)
    return row


def pitch_sections_filled(pitch: dict | None) -> int:
    raw = pitch or {}
    keys = ("opening", "qualifying", "productFit", "featuresBenefits", "close")
    return sum(1 for k in keys if str(raw.get(k, "")).strip())


async def admin_training_overview(db: AsyncSession) -> list[dict]:
    users = (await db.execute(select(TeamUser).order_by(TeamUser.username))).scalars().all()
    progress_rows = (
        await db.execute(select(UserTrainingProgress))
    ).scalars().all()
    by_user = {r.username: r for r in progress_rows}
    out: list[dict] = []
    for u in users:
        row = by_user.get(u.username)
        modules = list(row.completed_modules or []) if row else []
        pitch = row.pitch_draft if row else {}
        count = len(modules)
        pct = round((count / TOTAL_TRAINING_MODULES) * 100) if TOTAL_TRAINING_MODULES else 0
        out.append({
            "username": u.username,
            "role": u.role,
            "is_active": u.is_active,
            "onboarding_completed": bool(row.onboarding_completed) if row else False,
            "completed_modules": modules,
            "completed_count": count,
            "progress_pct": pct,
            "pitch_sections_filled": pitch_sections_filled(pitch),
            "pitch_draft": _pitch_from_row(pitch).model_dump(),
            "updated_at": row.updated_at if row else None,
        })
    return out
