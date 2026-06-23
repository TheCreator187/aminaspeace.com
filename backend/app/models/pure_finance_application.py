"""Loan applications submitted via purecapital.us (JSON files on disk)."""

from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

APPLICATION_STATUSES = ("new", "contacted", "qualified", "proposal", "won", "lost")


class PureFinanceApplication(Base):
    __tablename__ = "pure_finance_applications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    external_file: Mapped[str] = mapped_column(String(256), unique=True, index=True)
    contact_name: Mapped[str] = mapped_column(String(256))
    business_name: Mapped[str] = mapped_column(String(512), index=True)
    email: Mapped[str] = mapped_column(String(320), index=True)
    phone: Mapped[str | None] = mapped_column(String(64))
    city: Mapped[str | None] = mapped_column(String(128))
    state: Mapped[str | None] = mapped_column(String(64))
    zip_code: Mapped[str | None] = mapped_column(String(16))
    funding_amount: Mapped[str | None] = mapped_column(String(64))
    loan_type: Mapped[str | None] = mapped_column(String(128))
    funds_purpose: Mapped[str | None] = mapped_column(String(256))
    business_type: Mapped[str | None] = mapped_column(String(128))
    years_in_business: Mapped[str | None] = mapped_column(String(64))
    monthly_revenue: Mapped[str | None] = mapped_column(String(64))
    ein: Mapped[str | None] = mapped_column(String(32))
    source_page: Mapped[str | None] = mapped_column(String(256))
    referred_by: Mapped[str | None] = mapped_column(String(64), index=True)
    message: Mapped[str | None] = mapped_column(Text)
    ssn_last4: Mapped[str | None] = mapped_column(String(4))
    raw_payload: Mapped[dict | None] = mapped_column(JSONB, default=dict)
    status: Mapped[str] = mapped_column(String(32), default="new", index=True)
    notes: Mapped[str | None] = mapped_column(Text)
    assigned_to: Mapped[str | None] = mapped_column(String(128))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
