"""Create and update user session logs."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from sqlalchemy import func, select, update

from app.core.config import settings
from app.models.user_session import UserSession

MAX_ACTIVITIES = 400


def _now() -> datetime:
    return datetime.now(UTC)



def _idle_cutoff() -> datetime:
    minutes = max(5, int(settings.session_idle_minutes or 30))
    return _now() - timedelta(minutes=minutes)


async def expire_stale_sessions(session: AsyncSession) -> int:
    """Mark sessions idle past the threshold as expired (tab closed without logout)."""
    cutoff = _idle_cutoff()
    result = await session.execute(
        update(UserSession)
        .where(UserSession.status == "active")
        .where(func.coalesce(UserSession.last_seen_at, UserSession.login_at) < cutoff)
        .values(status="expired", logout_at=_now())
    )
    return int(result.rowcount or 0)


async def count_online_users(session: AsyncSession) -> int:
    """Distinct users with a non-idle active session."""
    await expire_stale_sessions(session)
    cutoff = _idle_cutoff()
    q = await session.execute(
        select(func.count(func.distinct(UserSession.username))).where(
            UserSession.status == "active",
            func.coalesce(UserSession.last_seen_at, UserSession.login_at) >= cutoff,
        )
    )
    return int(q.scalar_one() or 0)

async def start_session(
    session: AsyncSession,
    *,
    username: str,
    role: str,
    ip_address: str | None,
    user_agent: str | None,
    extra: dict | None = None,
) -> UserSession:
    sid = str(uuid.uuid4())
    row = UserSession(
        session_id=sid,
        username=username,
        role=role,
        ip_address=ip_address,
        user_agent=(user_agent or "")[:512] or None,
        status="active",
        login_at=_now(),
        last_seen_at=_now(),
        activities=[{"at": _now().isoformat(), "type": "login", "detail": "Signed in"}],
        login_meta=extra or {},
    )
    session.add(row)
    await session.flush()
    return row


async def get_session(session: AsyncSession, session_id: str) -> UserSession | None:
    from sqlalchemy import select

    q = await session.execute(select(UserSession).where(UserSession.session_id == session_id))
    return q.scalar_one_or_none()


async def append_activity(
    session: AsyncSession,
    session_id: str,
    *,
    activity_type: str,
    detail: str,
    meta: dict | None = None,
) -> None:
    row = await get_session(session, session_id)
    if not row or row.status != "active":
        return
    row.last_seen_at = _now()
    acts = list(row.activities or [])
    entry = {"at": _now().isoformat(), "type": activity_type, "detail": detail}
    if meta:
        entry["meta"] = meta
    acts.append(entry)
    if len(acts) > MAX_ACTIVITIES:
        acts = acts[-MAX_ACTIVITIES:]
    row.activities = acts


async def end_session(
    session: AsyncSession,
    session_id: str,
    *,
    reason: str = "logout",
) -> UserSession | None:
    row = await get_session(session, session_id)
    if not row:
        return None
    if row.status == "active":
        row.status = "logged_out" if reason == "logout" else reason
        row.logout_at = _now()
        row.last_seen_at = _now()
        acts = list(row.activities or [])
        acts.append({"at": _now().isoformat(), "type": "logout", "detail": reason})
        row.activities = acts[-MAX_ACTIVITIES:]
    return row


async def touch_session(session: AsyncSession, session_id: str, path: str, method: str) -> None:
    await append_activity(
        session,
        session_id,
        activity_type="api",
        detail=f"{method} {path}",
    )
