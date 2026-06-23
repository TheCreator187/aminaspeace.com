from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class MessageAuthorOut(BaseModel):
    username: str
    nickname: str | None = None
    display_name: str | None = None
    avatar_url: str | None = None
    role: str


class MessageAttachmentOut(BaseModel):
    id: int
    filename: str
    content_type: str
    size_bytes: int
    url: str


class MessageOut(BaseModel):
    id: int
    conversation_id: int | None = None
    body: str | None
    created_at: datetime
    author: MessageAuthorOut
    attachments: list[MessageAttachmentOut] = Field(default_factory=list)


class MessageListOut(BaseModel):
    messages: list[MessageOut]
    latest_id: int


class ParticipantOut(BaseModel):
    username: str
    nickname: str | None = None
    display_name: str | None = None
    avatar_url: str | None = None
    role: str


class ConversationMemberOut(ParticipantOut):
    pass


class ConversationSummaryOut(BaseModel):
    id: int
    kind: str
    name: str | None
    title: str
    members: list[ConversationMemberOut]
    last_message: MessageOut | None = None
    updated_at: datetime
    unread_count: int = 0


class ConversationListOut(BaseModel):
    conversations: list[ConversationSummaryOut]


class CreateConversationIn(BaseModel):
    kind: str = Field(pattern="^(direct|group)$")
    name: str | None = Field(default=None, max_length=128)
    member_usernames: list[str] = Field(min_length=1, max_length=50)

    @field_validator("member_usernames")
    @classmethod
    def strip_members(cls, values: list[str]) -> list[str]:
        cleaned = [v.strip() for v in values if v and v.strip()]
        if not cleaned:
            raise ValueError("Select at least one participant")
        return cleaned


class ConversationOut(BaseModel):
    id: int
    kind: str
    name: str | None
    title: str
    members: list[ConversationMemberOut]
    created_at: datetime
    updated_at: datetime



class MarkReadIn(BaseModel):
    message_id: int | None = None


class UnreadCountOut(BaseModel):
    total: int
