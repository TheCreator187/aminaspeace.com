from datetime import datetime

from pydantic import BaseModel, Field


class PitchDraft(BaseModel):
    opening: str = ""
    qualifying: str = ""
    productFit: str = ""
    featuresBenefits: str = ""
    close: str = ""


class TrainingProgressUpdate(BaseModel):
    onboarding_completed: bool | None = None
    completed_modules: list[str] | None = None
    pitch_draft: PitchDraft | None = None


class TrainingProgressOut(BaseModel):
    username: str
    onboarding_completed: bool
    completed_modules: list[str]
    pitch_draft: PitchDraft
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}


class AdminTrainingProgressOut(BaseModel):
    username: str
    role: str
    is_active: bool
    onboarding_completed: bool
    completed_modules: list[str]
    completed_count: int
    progress_pct: int
    pitch_sections_filled: int
    pitch_draft: PitchDraft = Field(default_factory=PitchDraft)
    updated_at: datetime | None = None


class PrequalifyLinkOut(BaseModel):
    username: str
    url: str


class AdminPrequalifyLinkOut(PrequalifyLinkOut):
    role: str
    is_active: bool
