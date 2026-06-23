from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Float, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

CRM_STATUSES = ("new", "contacted", "qualified", "proposal", "won", "lost")


class Business(Base):
    __tablename__ = "businesses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(512), index=True)
    website: Mapped[str | None] = mapped_column(String(512), index=True)
    phone: Mapped[str | None] = mapped_column(String(64))
    email: Mapped[str | None] = mapped_column(String(320))
    city: Mapped[str | None] = mapped_column(String(128), index=True)
    state: Mapped[str | None] = mapped_column(String(64), index=True)
    country: Mapped[str] = mapped_column(String(2), default="US")
    industry: Mapped[str | None] = mapped_column(String(128), index=True)
    employee_band: Mapped[str | None] = mapped_column(String(32))
    revenue_band: Mapped[str | None] = mapped_column(String(32))
    lead_score: Mapped[float] = mapped_column(Float, default=0.0, index=True)
    enrichment: Mapped[dict | None] = mapped_column(JSONB, default=dict)
    source: Mapped[str | None] = mapped_column(String(64), index=True)
    source_id: Mapped[str | None] = mapped_column(String(256))
    owner_username: Mapped[str | None] = mapped_column(String(64), index=True)
    crm_status: Mapped[str] = mapped_column(String(32), default="new", index=True)
    crm_notes: Mapped[str | None] = mapped_column(Text)
    assigned_to: Mapped[str | None] = mapped_column(String(128))
    tags: Mapped[list | None] = mapped_column(JSONB, default=list)
    next_follow_up: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_contacted: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class SearchJob(Base):
    __tablename__ = "search_jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    industry: Mapped[str] = mapped_column(String(128))
    city: Mapped[str] = mapped_column(String(128))
    state: Mapped[str | None] = mapped_column(String(64))
    revenue_min: Mapped[int | None] = mapped_column(BigInteger)
    revenue_max: Mapped[int | None] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(32), default="pending")
    result_count: Mapped[int] = mapped_column(Integer, default=0)
    error_message: Mapped[str | None] = mapped_column(Text)
    sources_summary: Mapped[str | None] = mapped_column(Text)
    owner_username: Mapped[str | None] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
