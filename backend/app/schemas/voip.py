from pydantic import BaseModel, Field


class VoipSignalIn(BaseModel):
    kind: str = Field(..., max_length=32)
    payload: dict = Field(default_factory=dict)


class VoipDirectoryUser(BaseModel):
    username: str
    display_name: str | None = None
    role: str
    is_active: bool


class VoipPstnConfig(BaseModel):
    enabled: bool
    phone_number: str | None = None
    inbound_enabled: bool = False


class VoipAccessTokenOut(BaseModel):
    token: str
    identity: str
    phone_number: str | None = None
