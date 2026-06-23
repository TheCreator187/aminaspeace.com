from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_admin
from app.models.audit import AuditLog
from app.models.inquiry import BusinessLoanInquiry, PersonalLoanInquiry
from app.schemas.inquiries import (
    ApplicantStats,
    BusinessInquiryOut,
    BusinessInquiryUpdate,
    PersonalInquiryOut,
    PersonalInquiryUpdate,
)

router = APIRouter(prefix="/inquiries")


@router.get("/stats", response_model=ApplicantStats)
async def applicant_stats(db: Annotated[AsyncSession, Depends(get_db)]) -> ApplicantStats:
    p_total = await db.scalar(select(func.count()).select_from(PersonalLoanInquiry)) or 0
    p_new = await db.scalar(
        select(func.count()).select_from(PersonalLoanInquiry).where(PersonalLoanInquiry.status == "new")
    ) or 0
    b_total = await db.scalar(select(func.count()).select_from(BusinessLoanInquiry)) or 0
    b_new = await db.scalar(
        select(func.count()).select_from(BusinessLoanInquiry).where(BusinessLoanInquiry.status == "new")
    ) or 0
    return ApplicantStats(
        personal_total=p_total,
        personal_new=p_new,
        business_total=b_total,
        business_new=b_new,
        total=p_total + b_total,
    )


@router.get("/personal", response_model=list[PersonalInquiryOut])
async def list_personal_applicants(
    db: Annotated[AsyncSession, Depends(get_db)],
    status: str | None = None,
    q: str | None = None,
    limit: int = Query(200, le=500),
) -> list[PersonalInquiryOut]:
    query = select(PersonalLoanInquiry).order_by(desc(PersonalLoanInquiry.created_at)).limit(limit)
    if status:
        query = query.where(PersonalLoanInquiry.status == status)
    if q:
        like = f"%{q}%"
        query = query.where(
            PersonalLoanInquiry.full_name.ilike(like) | PersonalLoanInquiry.email.ilike(like)
        )
    rows = (await db.execute(query)).scalars().all()
    return [PersonalInquiryOut.model_validate(r) for r in rows]


@router.patch("/personal/{inquiry_id}", response_model=PersonalInquiryOut)
async def update_personal_applicant(
    inquiry_id: int,
    body: PersonalInquiryUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PersonalInquiryOut:
    row = await db.get(PersonalLoanInquiry, inquiry_id)
    if not row:
        raise HTTPException(404, "Applicant not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    await db.commit()
    await db.refresh(row)
    return PersonalInquiryOut.model_validate(row)



@router.get("/business", response_model=list[BusinessInquiryOut])
async def list_business_applicants(
    db: Annotated[AsyncSession, Depends(get_db)],
    status: str | None = None,
    q: str | None = None,
    limit: int = Query(200, le=500),
) -> list[BusinessInquiryOut]:
    query = select(BusinessLoanInquiry).order_by(desc(BusinessLoanInquiry.created_at)).limit(limit)
    if status:
        query = query.where(BusinessLoanInquiry.status == status)
    if q:
        like = f"%{q}%"
        query = query.where(
            BusinessLoanInquiry.business_name.ilike(like)
            | BusinessLoanInquiry.contact_name.ilike(like)
            | BusinessLoanInquiry.email.ilike(like)
        )
    rows = (await db.execute(query)).scalars().all()
    return [BusinessInquiryOut.model_validate(r) for r in rows]


@router.patch("/business/{inquiry_id}", response_model=BusinessInquiryOut)
async def update_business_applicant(
    inquiry_id: int,
    body: BusinessInquiryUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> BusinessInquiryOut:
    row = await db.get(BusinessLoanInquiry, inquiry_id)
    if not row:
        raise HTTPException(404, "Applicant not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    await db.commit()
    await db.refresh(row)
    return BusinessInquiryOut.model_validate(row)


from app.models.pure_finance_application import PureFinanceApplication
from app.schemas.pure_finance import (
    PureFinanceApplicationOut,
    PureFinanceApplicationUpdate,
    PureFinanceAttachmentOut,
    PureFinanceStats,
    PureFinanceSyncResult,
)
from app.services.pure_finance_enrich import enrich_prequal_row
from app.services.pure_finance_files import (
    guess_media_type,
    is_prequal_application,
    resolve_attachment_path,
)
from app.services.pure_finance_sync import (
    sync_legacy_submissions,
    sync_prequalification_inbox,
    sync_pure_finance_submissions,
)
from fastapi.responses import FileResponse


def _application_out(row: PureFinanceApplication) -> PureFinanceApplicationOut:
    enriched = enrich_prequal_row(row)
    data = PureFinanceApplicationOut.model_validate(row).model_dump()
    data["raw_payload"] = enriched["raw_payload"]
    data["referred_by"] = enriched["referred_by"]
    data["link_from"] = enriched["link_from"]
    data["prequal_fields"] = enriched["prequal_fields"]
    data["attachments"] = [PureFinanceAttachmentOut(**a) for a in enriched["attachments"]]
    return PureFinanceApplicationOut(**data)


def _prequal_filter():
    return PureFinanceApplication.external_file.startswith("prequalification/")


def _website_filter():
    return ~PureFinanceApplication.external_file.startswith("prequalification/")


@router.post("/purecapital/sync", response_model=PureFinanceSyncResult)
async def sync_purecapital_applications(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
    sync_mode: str = Query("all", description="all | legacy | prequal"),
) -> PureFinanceSyncResult:
    mode = sync_mode.strip().lower()
    if mode not in ("all", "legacy", "prequal"):
        raise HTTPException(400, "sync_mode must be all, legacy, or prequal")
    result = await sync_pure_finance_submissions(db, mode=mode)
    if mode != "prequal":
        await db.commit()
    db.add(AuditLog(action="purecapital_sync", entity_type="pure_finance", details={**result, "sync_mode": mode}))
    await db.commit()
    return PureFinanceSyncResult(**result)


@router.get("/purecapital/stats", response_model=PureFinanceStats)
async def purecapital_stats(db: Annotated[AsyncSession, Depends(get_db)]) -> PureFinanceStats:
    total = await db.scalar(
        select(func.count()).select_from(PureFinanceApplication).where(_website_filter())
    ) or 0
    new = await db.scalar(
        select(func.count())
        .select_from(PureFinanceApplication)
        .where(_website_filter(), PureFinanceApplication.status == "new")
    ) or 0
    pre_total = await db.scalar(
        select(func.count()).select_from(PureFinanceApplication).where(_prequal_filter())
    ) or 0
    pre_new = await db.scalar(
        select(func.count())
        .select_from(PureFinanceApplication)
        .where(_prequal_filter(), PureFinanceApplication.status == "new")
    ) or 0
    return PureFinanceStats(total=total, new=new, pre_applications_total=pre_total, pre_applications_new=pre_new)


@router.get("/purecapital", response_model=list[PureFinanceApplicationOut])
async def list_purecapital_applications(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
    sync: bool = Query(True, description="Import new JSON files from disk before listing"),
    status: str | None = None,
    q: str | None = None,
    referred_by: str | None = None,
    source: str | None = Query(None, description="prequal | website"),
    has_referral: bool | None = Query(None, description="Deprecated — use source=prequal|website"),
    limit: int = Query(500, le=500),
) -> list[PureFinanceApplicationOut]:
    source_kind = (source or "").strip().lower()
    if not source_kind and has_referral is True:
        source_kind = "prequal"
    elif not source_kind and has_referral is False:
        source_kind = "website"

    if sync:
        try:
            if source_kind == "prequal":
                await sync_prequalification_inbox(db)
            elif source_kind == "website":
                await sync_legacy_submissions(db)
                await db.commit()
            else:
                await sync_pure_finance_submissions(db)
        except Exception:
            await db.rollback()

    query = select(PureFinanceApplication).order_by(
        desc(PureFinanceApplication.submitted_at), desc(PureFinanceApplication.id)
    ).limit(limit)
    if status:
        query = query.where(PureFinanceApplication.status == status)
    if q:
        like = f"%{q}%"
        query = query.where(
            PureFinanceApplication.business_name.ilike(like)
            | PureFinanceApplication.contact_name.ilike(like)
            | PureFinanceApplication.email.ilike(like)
        )
    if source_kind == "prequal":
        query = query.where(_prequal_filter())
    elif source_kind == "website":
        query = query.where(_website_filter())
    elif has_referral is True:
        query = query.where(PureFinanceApplication.referred_by.isnot(None))
    elif has_referral is False:
        query = query.where(PureFinanceApplication.referred_by.is_(None))

    if referred_by:
        query = query.where(PureFinanceApplication.referred_by == referred_by.strip())

    rows = (await db.execute(query)).scalars().all()
    return [_application_out(r) for r in rows]


@router.get("/purecapital/{app_id}/files/{file_path:path}")
async def get_purecapital_attachment(
    app_id: int,
    file_path: str,
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[str, Depends(require_admin)],
) -> FileResponse:
    row = await db.get(PureFinanceApplication, app_id)
    if not row or not is_prequal_application(row.external_file):
        raise HTTPException(404, "Application not found")
    path = resolve_attachment_path(row.external_file, file_path)
    if not path:
        raise HTTPException(404, "File not found")
    return FileResponse(path, media_type=guess_media_type(path), filename=path.name)


@router.patch("/purecapital/{app_id}", response_model=PureFinanceApplicationOut)
async def update_purecapital_application(
    app_id: int,
    body: PureFinanceApplicationUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PureFinanceApplicationOut:
    row = await db.get(PureFinanceApplication, app_id)
    if not row:
        raise HTTPException(404, "Application not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    await db.commit()
    await db.refresh(row)
    return _application_out(row)

@router.delete("/purecapital/{app_id}", status_code=204)
async def delete_purecapital_application(
    app_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[str, Depends(require_admin)],
) -> None:
    row = await db.get(PureFinanceApplication, app_id)
    if not row:
        raise HTTPException(404, "Application not found")
    db.add(
        AuditLog(
            action="purecapital_delete",
            entity_type="pure_finance",
            entity_id=app_id,
            details={"external_file": row.external_file, "by": admin},
        )
    )
    await db.delete(row)
    await db.commit()

