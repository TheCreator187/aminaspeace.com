"""Team instant messages, conversations, and attachments."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class MessageConversation(Base):
    __tablename__ = "message_conversations"
    __table_args__ = (
        UniqueConstraint("direct_key", name="uq_message_conversations_direct_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kind: Mapped[str] = mapped_column(String(16), index=True)  # direct | group
    name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    direct_key: Mapped[str | None] = mapped_column(String(131), nullable=True)
    created_by: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), index=True
    )

    members: Mapped[list["MessageConversationMember"]] = relationship(
        back_populates="conversation",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    messages: Mapped[list["TeamMessage"]] = relationship(
        back_populates="conversation",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class MessageConversationMember(Base):
    __tablename__ = "message_conversation_members"
    __table_args__ = (
        UniqueConstraint("conversation_id", "username", name="uq_message_conversation_member"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    conversation_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("message_conversations.id", ondelete="CASCADE"), index=True
    )
    username: Mapped[str] = mapped_column(String(64), index=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_read_message_id: Mapped[int | None] = mapped_column(Integer, nullable=True)

    conversation: Mapped[MessageConversation] = relationship(back_populates="members")


class TeamMessage(Base):
    __tablename__ = "team_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    conversation_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("message_conversations.id", ondelete="CASCADE"), index=True, nullable=True
    )
    author_username: Mapped[str] = mapped_column(String(64), index=True)
    body: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)

    conversation: Mapped[MessageConversation | None] = relationship(back_populates="messages")
    attachments: Mapped[list["TeamMessageAttachment"]] = relationship(
        back_populates="message",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class TeamMessageAttachment(Base):
    __tablename__ = "team_message_attachments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    message_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("team_messages.id", ondelete="CASCADE"), index=True
    )
    stored_name: Mapped[str] = mapped_column(String(256))
    original_filename: Mapped[str] = mapped_column(String(512))
    content_type: Mapped[str] = mapped_column(String(128))
    size_bytes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    message: Mapped[TeamMessage] = relationship(back_populates="attachments")
