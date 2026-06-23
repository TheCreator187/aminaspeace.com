from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

ApplicantStatus = Literal["new", "contacted", "qualified", "proposal", "won", "lost"]


class PersonalInquiryOut(BaseModel):
    id: int
    full_name: str
    email: str
    phone: str | None
    city: str | None
    state: str | None
    loan_purpose: str | None
    amount_requested: int | None
    consent_marketing: bool
    consent_privacy: bool
    tcpa_consent: bool
    notes: str | None
    status: str
    assigned_to: str | None
    created_at: datetime
    applicant_type: str = "personal"

    model_config = {"from_attributes": True}


class PersonalInquiryUpdate(BaseModel):
    status: ApplicantStatus | None = None
    notes: str | None = None
    assigned_to: str | None = None


class BusinessInquiryCreate(BaseModel):
    company_website: str | None = Field(None, max_length=200)  # honeypot
    business_name: str = Field(..., min_length=2, max_length=512)
    contact_name: str = Field(..., min_length=2, max_length=256)
    email: EmailStr
    phone: str | None = None
    city: str | None = None
    state: str | None = None
    industry: str | None = None
    loan_purpose: str | None = None
    amount_requested: int | None = Field(None, ge=1000, le=50_000_000)
    annual_revenue: str | None = None
    time_in_business: str | None = None
    product_interest: str | None = Field(None, max_length=64)
    consent_privacy: bool
    consent_marketing: bool = False
    tcpa_consent: bool = False

    @field_validator("consent_privacy")
    @classmethod
    def privacy_required(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Privacy policy consent is required")
        return v


class BusinessInquiryOut(BaseModel):
    id: int
    business_name: str
    contact_name: str
    email: str
    phone: str | None
    city: str | None
    state: str | None
    industry: str | None
    loan_purpose: str | None
    amount_requested: int | None
    annual_revenue: str | None
    time_in_business: str | None
    product_interest: str | None
    consent_marketing: bool
    consent_privacy: bool
    tcpa_consent: bool
    notes: str | None
    status: str
    assigned_to: str | None
    created_at: datetime
    applicant_type: str = "business"

    model_config = {"from_attributes": True}


class BusinessInquiryUpdate(BaseModel):
    status: ApplicantStatus | None = None
    notes: str | None = None
    assigned_to: str | None = None


class ApplicantStats(BaseModel):
    personal_total: int
    personal_new: int
    business_total: int
    business_new: int
    total: int
