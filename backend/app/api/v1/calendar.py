from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_team_user
from app.models.audit import AuditLog
from app.schemas.calendar import (
    CalendarEventCreate,
    CalendarEventListOut,
    CalendarEventOut,
    CalendarEventUpdate,
    CalendarParticipantOut,
)
from app.services.calendar_events import (
    create_event,
    delete_event,
    get_event,
    list_events_in_range,
    list_participants,
    update_event,
)

router = APIRouter(prefix="/calendar")


@router.get("/participants", response_model=list[CalendarParticipantOut])
async def participants(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> list[CalendarParticipantOut]:
    return await list_participants(db, user)


@router.get("/events", response_model=CalendarEventListOut)
async def list_events(
    db: Annotated[AsyncSession, Depends(get_db)],
    _user: Annotated[str, Depends(require_team_user)],
    start: Annotated[datetime, Query(description="Range start (ISO 8601)")],
    end: Annotated[datetime, Query(description="Range end (ISO 8601)")],
) -> CalendarEventListOut:
    if end <= start:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "end must be after start")
    events = await list_events_in_range(db, start=start, end=end)
    return CalendarEventListOut(events=events)


@router.post("/events", response_model=CalendarEventOut, status_code=status.HTTP_201_CREATED)
async def post_event(
    body: CalendarEventCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> CalendarEventOut:
    out = await create_event(db, user=user, body=body)
    db.add(
        AuditLog(
            action="calendar_event_created",
            entity_type="calendar_event",
            details={"id": out.id, "title": out.title, "by": user},
        )
    )
    await db.commit()
    return out


@router.patch("/events/{event_id}", response_model=CalendarEventOut)
async def patch_event(
    event_id: int,
    body: CalendarEventUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> CalendarEventOut:
    try:
        out = await update_event(db, event_id=event_id, user=user, body=body)
    except LookupError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found") from None
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed to edit this event") from None
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e)) from e
    db.add(
        AuditLog(
            action="calendar_event_updated",
            entity_type="calendar_event",
            details={"id": event_id, "by": user},
        )
    )
    await db.commit()
    return out


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_event(
    event_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> None:
    try:
        ok = await delete_event(db, event_id=event_id, user=user)
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed to delete this event") from None
    if not ok:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    db.add(
        AuditLog(
            action="calendar_event_deleted",
            entity_type="calendar_event",
            details={"id": event_id, "by": user},
        )
    )
    await db.commit()


@router.get("/events/{event_id}", response_model=CalendarEventOut)
async def get_event_detail(
    event_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    _user: Annotated[str, Depends(require_team_user)],
) -> CalendarEventOut:
    from app.services.calendar_events import _event_out

    row = await get_event(db, event_id)
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    return _event_out(row)
