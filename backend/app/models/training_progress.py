"""Per-user onboarding and sales training progress."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, JSON, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class UserTrainingProgress(Base):
    __tablename__ = "user_training_progress"

    username: Mapped[str] = mapped_column(
        String(64), ForeignKey("team_users.username", ondelete="CASCADE"), primary_key=True
    )
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    completed_modules: Mapped[list] = mapped_column(JSON, default=list)
    pitch_draft: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
