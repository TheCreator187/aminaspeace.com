"""Team calendar queries and mutations."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.team_users import is_admin
from app.models.calendar_event import CalendarEvent
from app.schemas.calendar import CalendarEventCreate, CalendarEventOut, CalendarEventUpdate
from app.services.team_messages import load_active_users, participant_out


def _event_out(row: CalendarEvent) -> CalendarEventOut:
    attendees = row.attendee_usernames if isinstance(row.attendee_usernames, list) else []
    return CalendarEventOut(
        id=row.id,
        title=row.title,
        description=row.description,
        location=row.location,
        starts_at=row.starts_at,
        ends_at=row.ends_at,
        all_day=bool(row.all_day),
        created_by=row.created_by,
        color=row.color,
        attendee_usernames=[str(u) for u in attendees],
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


async def list_events_in_range(
    db: AsyncSession,
    *,
    start: datetime,
    end: datetime,
) -> list[CalendarEventOut]:
    q = (
        select(CalendarEvent)
        .where(
            CalendarEvent.starts_at < end,
            CalendarEvent.ends_at > start,
        )
        .order_by(CalendarEvent.starts_at)
    )
    rows = (await db.execute(q)).scalars().all()
    return [_event_out(r) for r in rows]


async def get_event(db: AsyncSession, event_id: int) -> CalendarEvent | None:
    q = await db.execute(select(CalendarEvent).where(CalendarEvent.id == event_id))
    return q.scalar_one_or_none()


async def create_event(
    db: AsyncSession,
    *,
    user: str,
    body: CalendarEventCreate,
) -> CalendarEventOut:
    active = {u.username for u in await load_active_users(db)}
    attendees = [u for u in body.attendee_usernames if u in active and u != user]
    row = CalendarEvent(
        title=body.title.strip(),
        description=(body.description or "").strip() or None,
        location=(body.location or "").strip() or None,
        starts_at=body.starts_at,
        ends_at=body.ends_at,
        all_day=body.all_day,
        created_by=user,
        color=body.color or "blue",
        attendee_usernames=attendees,
    )
    db.add(row)
    await db.flush()
    return _event_out(row)


async def update_event(
    db: AsyncSession,
    *,
    event_id: int,
    user: str,
    body: CalendarEventUpdate,
) -> CalendarEventOut:
    row = await get_event(db, event_id)
    if not row:
        raise LookupError("event not found")
    if row.created_by != user and not await is_admin(db, user):
        raise PermissionError("not allowed")
    if body.title is not None:
        row.title = body.title.strip()
    if body.description is not None:
        row.description = body.description.strip() or None
    if body.location is not None:
        row.location = body.location.strip() or None
    if body.starts_at is not None:
        row.starts_at = body.starts_at
    if body.ends_at is not None:
        row.ends_at = body.ends_at
    if body.all_day is not None:
        row.all_day = body.all_day
    if body.color is not None:
        row.color = body.color
    if body.attendee_usernames is not None:
        active = {u.username for u in await load_active_users(db)}
        row.attendee_usernames = [u for u in body.attendee_usernames if u in active]
    if row.ends_at < row.starts_at:
        raise ValueError("ends_at must be on or after starts_at")
    row.updated_at = datetime.now(UTC)
    await db.flush()
    return _event_out(row)


async def delete_event(db: AsyncSession, *, event_id: int, user: str) -> bool:
    row = await get_event(db, event_id)
    if not row:
        return False
    if row.created_by != user and not await is_admin(db, user):
        raise PermissionError("not allowed")
    await db.delete(row)
    return True


async def list_participants(db: AsyncSession, user: str):
    rows = await load_active_users(db)
    return [participant_out(r) for r in rows if r.username != user]
