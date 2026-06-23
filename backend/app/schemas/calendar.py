from datetime import datetime

from pydantic import BaseModel, Field, field_validator

EVENT_COLORS = ("blue", "green", "amber", "rose", "violet", "slate")


class CalendarParticipantOut(BaseModel):
    username: str
    nickname: str | None = None
    display_name: str | None = None
    avatar_url: str | None = None
    role: str


class CalendarEventOut(BaseModel):
    id: int
    title: str
    description: str | None = None
    location: str | None = None
    starts_at: datetime
    ends_at: datetime
    all_day: bool
    created_by: str
    color: str | None = None
    attendee_usernames: list[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class CalendarEventListOut(BaseModel):
    events: list[CalendarEventOut]


class CalendarEventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=256)
    description: str | None = Field(default=None, max_length=8000)
    location: str | None = Field(default=None, max_length=512)
    starts_at: datetime
    ends_at: datetime
    all_day: bool = False
    color: str | None = Field(default="blue", max_length=16)
    attendee_usernames: list[str] = Field(default_factory=list)

    @field_validator("color")
    @classmethod
    def validate_color(cls, v: str | None) -> str | None:
        if v is None:
            return "blue"
        if v not in EVENT_COLORS:
            return "blue"
        return v

    @field_validator("ends_at")
    @classmethod
    def ends_after_start(cls, v: datetime, info) -> datetime:
        starts = info.data.get("starts_at")
        if starts and v < starts:
            raise ValueError("ends_at must be on or after starts_at")
        return v


class CalendarEventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=256)
    description: str | None = Field(default=None, max_length=8000)
    location: str | None = Field(default=None, max_length=512)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    all_day: bool | None = None
    color: str | None = Field(default=None, max_length=16)
    attendee_usernames: list[str] | None = None

    @field_validator("color")
    @classmethod
    def validate_color(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if v not in EVENT_COLORS:
            return "blue"
        return v
