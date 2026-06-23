from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_admin, require_team_user
from app.core.team_users import get_user_record
from app.models.audit import AuditLog
from app.models.team import TeamUser
from app.schemas.profile import UserProfileOut, UserProfileUpdate
from app.services.user_profile import (
    apply_profile_fields,
    avatar_api_path,
    avatar_file_path,
    avatars_dir,
    profile_out,
    remove_avatar_files,
)

router = APIRouter(prefix="/profile")

_ALLOWED_IMAGE = {"image/jpeg", "image/png", "image/webp", "image/gif"}
_EXT = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif"}


async def _team_user_row(db: AsyncSession, username: str) -> TeamUser:
    record = await get_user_record(db, username)
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    row = await db.get(TeamUser, record.username)
    if not row or not row.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return row


@router.get("/me", response_model=UserProfileOut)
async def get_my_profile(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> UserProfileOut:
    row = await _team_user_row(db, user)
    return profile_out(row)


@router.patch("/me", response_model=UserProfileOut)
async def update_my_profile(
    body: UserProfileUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> UserProfileOut:
    row = await _team_user_row(db, user)
    apply_profile_fields(row, body.model_dump(exclude_unset=True))
    db.add(AuditLog(action="profile_updated", entity_type="team_user", details={"username": user}))
    await db.commit()
    await db.refresh(row)
    return profile_out(row)


@router.get("/users/{username}", response_model=UserProfileOut)
async def get_user_profile(
    username: str,
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
) -> UserProfileOut:
    row = await _team_user_row(db, username)
    return profile_out(row)


@router.patch("/users/{username}", response_model=UserProfileOut)
async def update_user_profile(
    username: str,
    body: UserProfileUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> UserProfileOut:
    row = await _team_user_row(db, username)
    apply_profile_fields(row, body.model_dump(exclude_unset=True))
    db.add(AuditLog(action="profile_updated", entity_type="team_user", details={"username": username, "by": admin}))
    await db.commit()
    await db.refresh(row)
    return profile_out(row)


@router.post("/me/avatar", response_model=UserProfileOut)
async def upload_my_avatar(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    file: UploadFile = File(...),
) -> UserProfileOut:
    return await _save_avatar(db, user, file)


@router.post("/users/{username}/avatar", response_model=UserProfileOut)
async def upload_user_avatar(
    username: str,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
    file: UploadFile = File(...),
) -> UserProfileOut:
    return await _save_avatar(db, username, file, actor=admin)


async def _save_avatar(
    db: AsyncSession,
    username: str,
    file: UploadFile,
    *,
    actor: str | None = None,
) -> UserProfileOut:
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in _ALLOWED_IMAGE:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Upload a JPEG, PNG, WebP, or GIF image")
    data = await file.read()
    if not data or len(data) > 1024 * 1024:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Image must be between 1 byte and 1 MB")

    row = await _team_user_row(db, username)
    ext = _EXT[content_type]
    folder = avatars_dir()
    dest = folder / f"{row.username}{ext}"
    for old in folder.glob(f"{row.username}.*"):
        if old.is_file() and old != dest:
            old.unlink(missing_ok=True)
    tmp = folder / f"{row.username}.upload"
    tmp.write_bytes(data)
    tmp.replace(dest)
    row.avatar_url = avatar_api_path(row.username)
    db.add(AuditLog(action="avatar_updated", entity_type="team_user", details={"username": row.username, "by": actor or row.username}))
    await db.commit()
    await db.refresh(row)
    return profile_out(row)


async def _delete_avatar(
    db: AsyncSession,
    username: str,
    *,
    actor: str | None = None,
) -> UserProfileOut:
    row = await _team_user_row(db, username)
    remove_avatar_files(row.username)
    row.avatar_url = None
    db.add(AuditLog(action="avatar_deleted", entity_type="team_user", details={"username": row.username, "by": actor or row.username}))
    await db.commit()
    await db.refresh(row)
    return profile_out(row)


@router.delete("/me/avatar", response_model=UserProfileOut)
async def delete_my_avatar(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> UserProfileOut:
    return await _delete_avatar(db, user)


@router.delete("/users/{username}/avatar", response_model=UserProfileOut)
async def delete_user_avatar(
    username: str,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> UserProfileOut:
    return await _delete_avatar(db, username, actor=admin)



DEFAULT_AVATAR_SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="User">'
    '<rect width="120" height="120" rx="24" fill="#e8eef4"/>'
    '<circle cx="60" cy="46" r="22" fill="#5a7a94"/>'
    '<path d="M20 104c8-22 28-34 40-34s32 12 40 34" fill="#5a7a94"/>'
    "</svg>"
)


async def serve_avatar(username: str):
    path = avatar_file_path(username)
    if path:
        return FileResponse(
            path,
            headers={"Cache-Control": "public, max-age=31536000, immutable"},
        )
    return Response(content=DEFAULT_AVATAR_SVG, media_type="image/svg+xml")
