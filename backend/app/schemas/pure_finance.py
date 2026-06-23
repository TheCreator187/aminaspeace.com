from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ApplicationStatus = Literal["new", "contacted", "qualified", "proposal", "won", "lost"]



class PureFinanceAttachmentOut(BaseModel):
    name: str
    relative: str
    kind: str = "other"


class PureFinanceApplicationOut(BaseModel):
    id: int
    external_file: str
    contact_name: str
    business_name: str
    email: str
    phone: str | None
    city: str | None
    state: str | None
    zip_code: str | None
    funding_amount: str | None
    loan_type: str | None
    funds_purpose: str | None
    business_type: str | None
    years_in_business: str | None
    monthly_revenue: str | None
    ein: str | None
    source_page: str | None
    referred_by: str | None = None
    link_from: str | None = None
    message: str | None
    ssn_last4: str | None
    status: str
    notes: str | None
    assigned_to: str | None
    submitted_at: datetime | None
    synced_at: datetime
    created_at: datetime
    source: str = "purecapital.us"
    raw_payload: dict | None = None
    prequal_fields: dict[str, str] = Field(default_factory=dict)
    attachments: list[PureFinanceAttachmentOut] = Field(default_factory=list)

    model_config = {"from_attributes": True}


class PureFinanceApplicationUpdate(BaseModel):
    status: ApplicationStatus | None = None
    notes: str | None = None
    assigned_to: str | None = None


class PureFinanceSyncResult(BaseModel):
    imported: int
    updated: int
    skipped: int
    marked_processed: int | None = None
    directory: str | None = None
    error: str | None = None


class PureFinanceStats(BaseModel):
    total: int
    new: int
    pre_applications_total: int = 0
    pre_applications_new: int = 0
