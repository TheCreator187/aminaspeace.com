from datetime import datetime

from pydantic import BaseModel


class SessionActivityIn(BaseModel):
    type: str = "page_view"
    detail: str
    meta: dict | None = None


class UserSessionOut(BaseModel):
    id: int
    session_id: str
    username: str
    role: str
    ip_address: str | None
    user_agent: str | None
    status: str
    login_at: datetime
    logout_at: datetime | None
    last_seen_at: datetime | None
    activity_count: int
    activities: list | None = None
    login_meta: dict | None = None

    model_config = {"from_attributes": True}


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    role: str
    session_id: str
