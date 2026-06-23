from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import hash_password, require_admin
from app.models.audit import AuditLog
from app.models.team import TeamUser, WorkspaceShare
from app.services.training_progress import admin_training_overview
from app.services.user_profile import apply_profile_fields, clear_all_avatar_files, remove_avatar_files, user_out_dict
from app.schemas.training import AdminTrainingProgressOut
from app.schemas.admin import (
    CreateShareRequest,
    CreateUserRequest,
    UpdateUserRequest,
    UserOut,
    WorkspaceShareOut,
)

router = APIRouter(prefix="/admin")


@router.get("/users", response_model=list[UserOut])
async def list_users(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
) -> list[UserOut]:
    rows = (await db.execute(select(TeamUser).order_by(TeamUser.username))).scalars().all()
    return [UserOut.model_validate(user_out_dict(r)) for r in rows]


@router.post("/users", response_model=UserOut, status_code=201)
async def create_user(
    body: CreateUserRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> UserOut:
    name = body.username.strip()
    if await db.get(TeamUser, name):
        raise HTTPException(409, "Username already exists")
    row = TeamUser(
        username=name,
        password_hash=hash_password(body.password),
        role=body.role,
        is_active=True,
    )
    db.add(row)
    db.add(AuditLog(action="user_created", entity_type="team_user", details={"username": name, "by": admin}))
    await db.commit()
    await db.refresh(row)
    return UserOut.model_validate(user_out_dict(row))


@router.patch("/users/{username}", response_model=UserOut)
async def update_user(
    username: str,
    body: UpdateUserRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> UserOut:
    row = await db.get(TeamUser, username)
    if not row:
        raise HTTPException(404, "User not found")
    if body.password:
        row.password_hash = hash_password(body.password)
    if body.role is not None:
        row.role = body.role
    if body.is_active is not None:
        if username == admin and not body.is_active:
            raise HTTPException(400, "Cannot deactivate your own account")
        row.is_active = body.is_active
    profile_patch = body.model_dump(exclude_unset=True, include={
        "nickname", "display_name", "email", "phone", "address", "emergency_contact_name", "linkedin",
    })
    if profile_patch:
        apply_profile_fields(row, profile_patch)
    db.add(AuditLog(action="user_updated", entity_type="team_user", details={"username": username, "by": admin}))
    await db.commit()
    await db.refresh(row)
    return UserOut.model_validate(user_out_dict(row))


@router.delete("/users/{username}")
async def delete_user(
    username: str,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> dict:
    if username == admin:
        raise HTTPException(400, "Cannot delete your own account")
    row = await db.get(TeamUser, username)
    if not row:
        raise HTTPException(404, "User not found")
    await db.execute(delete(WorkspaceShare).where(
        (WorkspaceShare.owner_username == username) | (WorkspaceShare.grantee_username == username)
    ))
    remove_avatar_files(username)
    await db.delete(row)
    db.add(AuditLog(action="user_deleted", entity_type="team_user", details={"username": username, "by": admin}))
    await db.commit()
    return {"status": "deleted", "username": username}




@router.post("/avatars/reset")
async def reset_all_avatars(
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> dict:
    removed = clear_all_avatar_files()
    await db.execute(update(TeamUser).values(avatar_url=None))
    db.add(AuditLog(action="avatars_reset", entity_type="team_user", details={"files_removed": removed, "by": admin}))
    await db.commit()
    return {"status": "ok", "files_removed": removed}


@router.get("/shares", response_model=list[WorkspaceShareOut])
async def list_shares(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
) -> list[WorkspaceShareOut]:
    rows = (await db.execute(select(WorkspaceShare).order_by(WorkspaceShare.owner_username))).scalars().all()
    return [WorkspaceShareOut.model_validate(r) for r in rows]


@router.post("/shares", response_model=WorkspaceShareOut, status_code=201)
async def create_share(
    body: CreateShareRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> WorkspaceShareOut:
    owner = body.owner_username.strip()
    grantee = body.grantee_username.strip()
    if owner == grantee:
        raise HTTPException(400, "Cannot share workspace with self")
    if not await db.get(TeamUser, owner):
        raise HTTPException(404, "Owner user not found")
    if not await db.get(TeamUser, grantee):
        raise HTTPException(404, "Grantee user not found")
    existing = (
        await db.execute(
            select(WorkspaceShare).where(
                WorkspaceShare.owner_username == owner,
                WorkspaceShare.grantee_username == grantee,
            )
        )
    ).scalar_one_or_none()
    if existing:
        return WorkspaceShareOut.model_validate(existing)
    row = WorkspaceShare(owner_username=owner, grantee_username=grantee, granted_by=admin)
    db.add(row)
    db.add(AuditLog(action="workspace_shared", entity_type="workspace_share", details={"owner": owner, "grantee": grantee}))
    await db.commit()
    await db.refresh(row)
    return WorkspaceShareOut.model_validate(row)


@router.delete("/shares/{share_id}")
async def delete_share(
    share_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> dict:
    row = await db.get(WorkspaceShare, share_id)
    if not row:
        raise HTTPException(404, "Share not found")
    await db.delete(row)
    await db.commit()
    return {"status": "deleted"}

@router.get("/training-progress", response_model=list[AdminTrainingProgressOut])
async def list_training_progress(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
) -> list[AdminTrainingProgressOut]:
    rows = await admin_training_overview(db)
    return [AdminTrainingProgressOut.model_validate(r) for r in rows]

