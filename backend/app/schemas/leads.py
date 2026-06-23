from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

LendingProduct = Literal[
    "all", "sba", "mca", "equipment", "real_estate", "personal",
    "working_capital", "line_of_credit", "bridge",
]


class LeadSearchRequest(BaseModel):
    """City-by-city owner search across a state."""
    state: str = Field(..., min_length=2, max_length=64)
    city: str | None = Field(None, max_length=128, description="Optional single city; omit to search all major cities in the state")


class LeadSearchResponse(BaseModel):
    job_id: int
    status: str
    message: str


class BusinessOut(BaseModel):
    id: int
    name: str
    website: str | None
    phone: str | None
    email: str | None
    city: str | None
    state: str | None
    industry: str | None
    employee_band: str | None
    lead_score: float
    source: str | None
    last_contacted: datetime | None
    enrichment: dict | None = None
    score_breakdown: list[str] | None = None
    crm_status: str = "new"

    model_config = {"from_attributes": True}


class PersonalInquiryCreate(BaseModel):
    company_website: str | None = Field(None, max_length=200)  # honeypot
    full_name: str = Field(..., min_length=2, max_length=256)
    email: EmailStr
    phone: str | None = None
    city: str | None = None
    state: str | None = None
    loan_purpose: str | None = None
    amount_requested: int | None = Field(None, ge=1000, le=5_000_000)
    consent_privacy: bool
    consent_marketing: bool = False
    tcpa_consent: bool = False

    @field_validator("consent_privacy")
    @classmethod
    def privacy_required(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Privacy policy consent is required")
        return v


class OptOutCreate(BaseModel):
    email: EmailStr | None = None
    phone: str | None = None
    reason: str | None = None


class PageSnapshotRequest(BaseModel):
    business_ids: list[int] = Field(..., min_length=1, max_length=24)
    product: LendingProduct = "sba"
    deep_web_scan: bool = Field(
        False,
        description="Deep same-domain crawl for emails and extra loan pages (slower).",
    )


class PageSnapshotOut(BaseModel):
    id: int
    website: str | None
    pages: list[dict]


class EnrichBatchItem(BaseModel):
    id: int
    enrichment: dict
    lead_score: float = Field(..., ge=0, le=100)
    email: str | None = None
    phone: str | None = None


class EnrichBatchRequest(BaseModel):
    updates: list[EnrichBatchItem] = Field(..., min_length=1, max_length=100)
