"""Public voluntary forms — no authentication."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.audit import AuditLog
from app.models.inquiry import BusinessLoanInquiry, PersonalLoanInquiry
from app.models.outreach import OptOut
from app.schemas.inquiries import BusinessInquiryCreate
from app.schemas.leads import OptOutCreate, PersonalInquiryCreate

router = APIRouter()


@router.post("/inquiries/personal", status_code=201)
async def create_personal_inquiry(
    body: PersonalInquiryCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    if body.company_website:
        return {"id": 0, "status": "received"}
    row = PersonalLoanInquiry(
        full_name=body.full_name,
        email=body.email,
        phone=body.phone,
        city=body.city,
        state=body.state,
        loan_purpose=body.loan_purpose,
        amount_requested=body.amount_requested,
        consent_privacy=body.consent_privacy,
        consent_marketing=body.consent_marketing,
        tcpa_consent=body.tcpa_consent,
    )
    db.add(row)
    db.add(AuditLog(action="personal_inquiry", entity_type="personal_loan_inquiry"))
    await db.commit()
    await db.refresh(row)
    return {"id": row.id, "status": "received"}


@router.post("/inquiries/business", status_code=201)
async def create_business_inquiry(
    body: BusinessInquiryCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    if body.company_website:
        return {"id": 0, "status": "received"}
    row = BusinessLoanInquiry(
        business_name=body.business_name,
        contact_name=body.contact_name,
        email=body.email,
        phone=body.phone,
        city=body.city,
        state=body.state,
        industry=body.industry,
        loan_purpose=body.loan_purpose,
        amount_requested=body.amount_requested,
        annual_revenue=body.annual_revenue,
        time_in_business=body.time_in_business,
        product_interest=body.product_interest,
        consent_privacy=body.consent_privacy,
        consent_marketing=body.consent_marketing,
        tcpa_consent=body.tcpa_consent,
    )
    db.add(row)
    db.add(AuditLog(action="business_inquiry", entity_type="business_loan_inquiry"))
    await db.commit()
    await db.refresh(row)
    return {"id": row.id, "status": "received"}


@router.post("/opt-out", status_code=201)
async def opt_out(body: OptOutCreate, db: Annotated[AsyncSession, Depends(get_db)]) -> dict:
    if not body.email and not body.phone:
        raise HTTPException(400, "Email or phone required")
    db.add(OptOut(email=body.email, phone=body.phone, reason=body.reason))
    await db.commit()
    return {"status": "opted_out"}
