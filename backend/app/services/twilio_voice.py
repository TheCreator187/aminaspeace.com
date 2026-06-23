"""Twilio Programmable Voice — browser PSTN calling."""

from __future__ import annotations

from twilio.jwt.access_token import AccessToken
from twilio.jwt.access_token.grants import VoiceGrant
from twilio.request_validator import RequestValidator

from starlette.requests import Request

from app.core.config import settings


def twilio_configured() -> bool:
    return settings.twilio_voice_enabled


def create_voice_access_token(identity: str) -> str:
    token = AccessToken(
        settings.twilio_account_sid,
        settings.twilio_api_key_sid,
        settings.twilio_api_key_secret,
        identity=identity[:128],
        ttl=3600,
    )
    grant = VoiceGrant(
        outgoing_application_sid=settings.twilio_twiml_app_sid,
        incoming_allow=True,
    )
    token.add_grant(grant)
    return token.to_jwt()


def twilio_webhook_url(request: Request) -> str:
    """Public URL Twilio signed (HTTPS + Host), not the internal proxy URL."""
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "https").split(",")[0].strip()
    host = (request.headers.get("host") or request.url.netloc).split(",")[0].strip()
    path = request.url.path
    query = request.url.query
    url = f"{proto}://{host}{path}"
    if query:
        url += f"?{query}"
    return url


def validate_twilio_request(url: str, params: dict[str, str], signature: str | None) -> bool:
    if not settings.twilio_auth_token or not signature:
        return False
    validator = RequestValidator(settings.twilio_auth_token)
    return validator.validate(url, params, signature)


def twiml_dial_number(to_number: str) -> str:
    caller = settings.twilio_phone_number
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial callerId="{caller}" answerOnBridge="true">{to_number}</Dial>
</Response>"""


def twiml_dial_client(client_identity: str, next_idx: int | None = None) -> str:
    action = ""
    if next_idx is not None:
        action = f' action="{settings.voip_webhook_base_url.rstrip("/")}/voip/voice/incoming/next?idx={next_idx}"'
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial timeout="18"{action} answerOnBridge="true">
    <Client>{client_identity}</Client>
  </Dial>
</Response>"""


def twiml_say(message: str) -> str:
    safe = message.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return f'<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">{safe}</Say></Response>'


def inbound_users(fallback: list[str] | None = None) -> list[str]:
    configured = settings.twilio_inbound_user_list
    if configured:
        return configured
    return fallback or []
