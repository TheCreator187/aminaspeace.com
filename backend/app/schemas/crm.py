from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

CrmStatus = Literal["new", "contacted", "qualified", "proposal", "won", "lost"]


class BusinessCrmOut(BaseModel):
    id: int
    name: str
    website: str | None
    phone: str | None
    email: str | None
    city: str | None
    state: str | None
    industry: str | None
    lead_score: float
    source: str | None
    crm_status: str
    crm_notes: str | None
    assigned_to: str | None
    tags: list[str] = []
    next_follow_up: datetime | None
    last_contacted: datetime | None
    enrichment: dict | None = None

    model_config = {"from_attributes": True}


class BusinessCrmUpdate(BaseModel):
    crm_status: CrmStatus | None = None
    crm_notes: str | None = None
    assigned_to: str | None = None
    tags: list[str] | None = None
    next_follow_up: datetime | None = None


class CrmActivityCreate(BaseModel):
    channel: str = Field(..., max_length=32)
    subject: str | None = None
    notes: str | None = None


class PipelineStats(BaseModel):
    new: int
    contacted: int
    qualified: int
    proposal: int
    won: int
    lost: int
    total: int


class ManualLeadCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=512)
    city: str | None = Field(None, max_length=128)
    state: str | None = Field(None, max_length=64)
    phone: str | None = Field(None, max_length=64)
    email: str | None = Field(None, max_length=320)
    website: str | None = Field(None, max_length=512)
    industry: str | None = Field(None, max_length=128)
    crm_notes: str | None = None
    source_note: str | None = Field(
        None,
        max_length=512,
        description="Where this lead came from (referral, list, conference, etc.)",
    )
    assigned_to: str | None = Field(None, max_length=128)
    lead_score: float = Field(50, ge=0, le=100)


class BulkDeleteLeadsRequest(BaseModel):
    ids: list[int] = Field(..., min_length=1, max_length=500)


class CrmCsvImportResult(BaseModel):
    imported: int
    skipped: int
    errors: list[str] = []
    target_username: str | None = None
