"""Public Twilio voice webhooks (validated by X-Twilio-Signature)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import enforce_public_rate_limit
from app.models.team import TeamUser
from app.services.twilio_voice import (
    inbound_users,
    twilio_configured,
    twiml_dial_client,
    twiml_dial_number,
    twiml_say,
    twilio_webhook_url,
    validate_twilio_request,
)

router = APIRouter(prefix="/voip/voice", dependencies=[Depends(enforce_public_rate_limit)])


async def _form_params(request: Request) -> dict[str, str]:
    form = await request.form()
    return {k: str(v) for k, v in form.items()}


async def _require_twilio(request: Request) -> dict[str, str]:
    if not twilio_configured():
        raise HTTPException(503, "Voice not configured")
    params = await _form_params(request)
    signature = request.headers.get("X-Twilio-Signature")
    url = twilio_webhook_url(request)
    if not validate_twilio_request(url, params, signature):
        raise HTTPException(403, "Invalid Twilio signature")
    return params


@router.post("/outgoing")
async def twilio_outgoing_voice(
    request: Request,
    _params: Annotated[dict[str, str], Depends(_require_twilio)],
) -> Response:
    """TwiML for outbound calls initiated from the browser Client SDK."""
    to_number = (_params.get("To") or _params.get("to") or "").strip()
    if not to_number:
        return Response(twiml_say("Missing destination number."), media_type="application/xml")
    return Response(twiml_dial_number(to_number), media_type="application/xml")


@router.post("/incoming")
async def twilio_incoming_voice(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    _params: Annotated[dict[str, str], Depends(_require_twilio)],
) -> Response:
    """TwiML when someone calls your Twilio phone number."""
    rows = (
        await db.execute(select(TeamUser.username).where(TeamUser.is_active.is_(True)).order_by(TeamUser.username))
    ).scalars().all()
    users = inbound_users(list(rows))
    if not users:
        return Response(twiml_say("No agents are available right now."), media_type="application/xml")
    next_idx = 1 if len(users) > 1 else None
    return Response(twiml_dial_client(users[0], next_idx), media_type="application/xml")


@router.post("/incoming/next")
async def twilio_incoming_next(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    _params: Annotated[dict[str, str], Depends(_require_twilio)],
    idx: int = Query(0, ge=0),
) -> Response:
    rows = (
        await db.execute(select(TeamUser.username).where(TeamUser.is_active.is_(True)).order_by(TeamUser.username))
    ).scalars().all()
    users = inbound_users(list(rows))
    status = (_params.get("DialCallStatus") or "").lower()
    if status == "completed" and (_params.get("DialCallDuration") or "0") not in ("0", ""):
        return Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', media_type="application/xml")
    if idx >= len(users):
        return Response(twiml_say("No agents are available right now."), media_type="application/xml")
    next_idx = idx + 1 if idx + 1 < len(users) else None
    return Response(twiml_dial_client(users[idx], next_idx), media_type="application/xml")
