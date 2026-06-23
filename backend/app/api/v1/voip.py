from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import require_team_user
from app.models.team import TeamUser
from app.schemas.voip import VoipAccessTokenOut, VoipDirectoryUser, VoipPstnConfig, VoipSignalIn
from app.services.twilio_voice import create_voice_access_token, twilio_configured
from app.services.voip_signal import fetch, publish

router = APIRouter(prefix="/voip")


@router.get("/config", response_model=VoipPstnConfig)
async def voip_pstn_config(
    user: Annotated[str, Depends(require_team_user)],
) -> VoipPstnConfig:
    enabled = twilio_configured()
    return VoipPstnConfig(
        enabled=enabled,
        phone_number=settings.twilio_phone_number if enabled else None,
        inbound_enabled=enabled,
    )


@router.post("/token", response_model=VoipAccessTokenOut)
async def voip_access_token(
    user: Annotated[str, Depends(require_team_user)],
) -> VoipAccessTokenOut:
    if not twilio_configured():
        raise HTTPException(503, "PSTN calling is not configured. Add Twilio credentials to the server environment.")
    return VoipAccessTokenOut(
        token=create_voice_access_token(user),
        identity=user,
        phone_number=settings.twilio_phone_number,
    )


@router.get("/directory", response_model=list[VoipDirectoryUser])
async def voip_directory(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> list[VoipDirectoryUser]:
    rows = (await db.execute(select(TeamUser).where(TeamUser.is_active.is_(True)).order_by(TeamUser.username))).scalars().all()
    return [
        VoipDirectoryUser(
            username=r.username,
            display_name=r.display_name or r.nickname,
            role=r.role,
            is_active=r.is_active,
        )
        for r in rows
    ]


@router.post("/signal/{room_id}")
async def post_voip_signal(
    room_id: str,
    body: VoipSignalIn,
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    room = room_id.strip()[:128]
    if not room:
        raise HTTPException(400, "Invalid room")
    msg = publish(room, user, body.kind, body.payload)
    return {"status": "ok", "at": msg["at"]}


@router.get("/signal/{room_id}")
async def get_voip_signals(
    room_id: str,
    user: Annotated[str, Depends(require_team_user)],
    since: float = 0,
) -> dict:
    room = room_id.strip()[:128]
    if not room:
        raise HTTPException(400, "Invalid room")
    return {"messages": fetch(room, since=since)}
