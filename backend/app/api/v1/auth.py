from datetime import UTC, datetime, timedelta
from typing import Annotated

from pydantic import BaseModel, Field

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.login_guard import clear_login_failures, client_ip, ensure_login_allowed, record_login_failure
from app.core.security import create_access_token, require_admin, require_team_user, session_id_from_request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.core.team_users import authenticate_team_user, get_user_record
from app.models.audit import AuditLog
from app.models.user_session import UserSession
from app.schemas.sessions import SessionActivityIn, UserSessionOut
from app.services.session_log import append_activity, end_session, expire_stale_sessions, start_session

router = APIRouter()
_bearer = HTTPBearer(auto_error=False)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    role: str
    session_id: str


class MeResponse(BaseModel):
    username: str
    role: str
    session_id: str | None = None


def _session_out(row: UserSession, *, include_activities: bool = False) -> UserSessionOut:
    return UserSessionOut(
        id=row.id,
        session_id=row.session_id,
        username=row.username,
        role=row.role,
        ip_address=row.ip_address,
        user_agent=row.user_agent,
        status=row.status,
        login_at=row.login_at,
        logout_at=row.logout_at,
        last_seen_at=row.last_seen_at,
        activity_count=len(row.activities or []),
        activities=list(row.activities or []) if include_activities else None,
        login_meta=row.login_meta,
    )


@router.post("/auth/login", response_model=LoginResponse)
async def login(
    body: LoginRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> LoginResponse:
    await ensure_login_allowed(request, body.username)
    row = await authenticate_team_user(db, body.username, body.password)
    if not row:
        await record_login_failure(request, body.username)
        db.add(
            AuditLog(
                action="login_failed",
                entity_type="auth",
                details={"username": body.username[:64]},
                ip_address=client_ip(request),
            )
        )
        await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
    await clear_login_failures(request, body.username)
    ua = request.headers.get("user-agent")
    await expire_stale_sessions(db)
    sess = await start_session(
        db,
        username=row.username,
        role=row.role,
        ip_address=client_ip(request),
        user_agent=ua,
        extra={"referer": request.headers.get("referer"), "accept_language": request.headers.get("accept-language")},
    )
    token = create_access_token(row.username, row.role, sess.session_id)
    db.add(AuditLog(action="login_success", entity_type="auth", details={"username": row.username, "session_id": sess.session_id}, ip_address=client_ip(request)))
    await db.commit()
    return LoginResponse(access_token=token, username=row.username, role=row.role, session_id=sess.session_id)


@router.post("/auth/logout")
async def logout(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    sid = session_id_from_request(creds)
    if sid:
        await end_session(db, sid, reason="logout")
    db.add(AuditLog(action="logout", entity_type="auth", details={"username": user, "session_id": sid}, ip_address=client_ip(request)))
    await db.commit()
    return {"status": "logged_out"}


@router.post("/auth/session/activity")
async def log_session_activity(
    body: SessionActivityIn,
    db: Annotated[AsyncSession, Depends(get_db)],
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    sid = session_id_from_request(creds)
    if not sid:
        return {"status": "no_session"}
    await append_activity(db, sid, activity_type=body.type, detail=body.detail, meta=body.meta)
    await db.commit()
    return {"status": "ok"}


@router.get("/auth/me", response_model=MeResponse)
async def auth_me(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> MeResponse:
    row = await get_user_record(db, user)
    return MeResponse(username=user, role=row.role if row else "user", session_id=session_id_from_request(creds))


@router.get("/admin/sessions", response_model=list[UserSessionOut])
async def list_sessions(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
    username: str | None = None,
    status: str | None = None,
    active_only: bool = False,
    include_activities: bool = False,
    limit: int = 100,
) -> list[UserSessionOut]:
    q = select(UserSession).order_by(desc(UserSession.login_at)).limit(min(limit, 500))
    if username:
        q = q.where(UserSession.username == username)
    if status:
        q = q.where(UserSession.status == status)
    if active_only:
        await expire_stale_sessions(db)
        await db.commit()
        cutoff_minutes = max(5, int(settings.session_idle_minutes or 30))
        cutoff = datetime.now(UTC) - timedelta(minutes=cutoff_minutes)
        q = q.where(UserSession.status == "active").where(
            func.coalesce(UserSession.last_seen_at, UserSession.login_at) >= cutoff
        )
    rows = (await db.execute(q)).scalars().all()
    return [_session_out(r, include_activities=include_activities) for r in rows]


@router.get("/admin/sessions/{session_id}", response_model=UserSessionOut)
async def get_session_detail(
    session_id: str,
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
) -> UserSessionOut:
    from app.services.session_log import get_session

    row = await get_session(db, session_id)
    if not row:
        raise HTTPException(404, "Session not found")
    return _session_out(row, include_activities=True)
