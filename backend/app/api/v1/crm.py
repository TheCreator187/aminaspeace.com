from datetime import UTC, datetime
from typing import Annotated


import csv
import io

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import Float, cast, delete, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_team_user
from app.core.team_users import get_user_record, is_admin
from app.core.workspace import apply_business_scope, load_visible_owners, user_owns_business
from app.models.business import CRM_STATUSES, Business
from app.models.outreach import OutreachLog
from app.models.audit import AuditLog
from app.api.v1.leads import _csv_intel, _format_address
from app.schemas.crm import (
    BulkDeleteLeadsRequest,
    BusinessCrmOut,
    BusinessCrmUpdate,
    CrmActivityCreate,
    CrmCsvImportResult,
    ManualLeadCreate,
    PipelineStats,
)
from app.services.crm_import import import_pipeline_csv

router = APIRouter(prefix="/crm")


@router.get("/pipeline", response_model=PipelineStats)
async def pipeline_stats(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> PipelineStats:
    counts = {s: 0 for s in CRM_STATUSES}
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    stmt = select(Business.crm_status, func.count()).where(Business.source != "demo_public").where((Business.website.is_(None)) | (~Business.website.ilike("%.example%")))
    stmt = apply_business_scope(stmt, vis)
    rows = (await db.execute(stmt.group_by(Business.crm_status))).all()
    for status, cnt in rows:
        if status in counts:
            counts[status] = cnt
    total = sum(counts.values())
    return PipelineStats(total=total, **counts)


@router.get("/leads", response_model=list[BusinessCrmOut])
async def list_crm_leads(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    status: str | None = None,
    q: str | None = None,
    assigned_to: str | None = None,
    live_only: bool = Query(True),
    hot_prospects_only: bool = Query(False),
    min_loan_intent: int = Query(28, ge=0, le=100),
    limit: int = Query(500, le=500),
) -> list[BusinessCrmOut]:
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    stmt = select(Business).order_by(desc(Business.lead_score)).limit(limit)
    stmt = apply_business_scope(stmt, vis)
    if live_only:
        stmt = stmt.where(Business.source != "demo_public").where((Business.website.is_(None)) | (~Business.website.ilike("%.example%")))
    if status:
        stmt = stmt.where(Business.crm_status == status)
    if assigned_to:
        stmt = stmt.where(Business.assigned_to == assigned_to)
    if hot_prospects_only:
        stmt = stmt.where(
            Business.enrichment.isnot(None),
            cast(Business.enrichment["loan_intent_score"].astext, Float) >= min_loan_intent,
        )
    if q:
        like = f"%{q}%"
        stmt = stmt.where(
            or_(
                Business.name.ilike(like),
                Business.email.ilike(like),
                Business.city.ilike(like),
                Business.phone.ilike(like),
                Business.industry.ilike(like),
            )
        )
    rows = (await db.execute(stmt)).scalars().all()
    return [BusinessCrmOut.model_validate(r) for r in rows]




@router.get("/export/csv")
async def export_pipeline_csv(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    status: str | None = None,
    q: str | None = None,
    assigned_to: str | None = None,
    live_only: bool = Query(True),
    hot_prospects_only: bool = Query(False),
    min_loan_intent: int = Query(28, ge=0, le=100),
    limit: int = Query(5000, le=5000),
) -> StreamingResponse:
    """Export pipeline listings as CSV (same filters as list, higher row cap)."""
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    stmt = select(Business).order_by(desc(Business.lead_score)).limit(limit)
    stmt = apply_business_scope(stmt, vis)
    if live_only:
        stmt = stmt.where(Business.source != "demo_public").where((Business.website.is_(None)) | (~Business.website.ilike("%.example%")))
    if status:
        stmt = stmt.where(Business.crm_status == status)
    if assigned_to:
        stmt = stmt.where(Business.assigned_to == assigned_to)
    if hot_prospects_only:
        stmt = stmt.where(
            Business.enrichment.isnot(None),
            cast(Business.enrichment["loan_intent_score"].astext, Float) >= min_loan_intent,
        )
    if q:
        like = f"%{q}%"
        stmt = stmt.where(
            or_(
                Business.name.ilike(like),
                Business.email.ilike(like),
                Business.city.ilike(like),
                Business.phone.ilike(like),
                Business.industry.ilike(like),
            )
        )
    rows = (await db.execute(stmt)).scalars().all()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(
        [
            "id",
            "name",
            "website",
            "phone",
            "email",
            "city",
            "state",
            "industry",
            "address",
            "lead_score",
            "source",
            "crm_status",
            "crm_notes",
            "assigned_to",
            "tags",
            "last_contacted",
            "next_follow_up",
            "talking_points",
            "signals",
            "loan_intent_score",
            "is_loan_seeker",
        ]
    )
    for r in rows:
        talking, signals = _csv_intel(r)
        enr = r.enrichment or {}
        w.writerow(
            [
                r.id,
                r.name,
                r.website,
                r.phone,
                r.email,
                r.city,
                r.state,
                r.industry,
                _format_address(r),
                r.lead_score,
                r.source,
                r.crm_status,
                r.crm_notes or "",
                r.assigned_to or "",
                " | ".join(r.tags or []),
                r.last_contacted.isoformat() if r.last_contacted else "",
                r.next_follow_up.isoformat() if r.next_follow_up else "",
                talking,
                signals,
                enr.get("loan_intent_score", ""),
                enr.get("is_loan_seeker", ""),
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=amina-pipeline.csv"},
    )


@router.patch("/leads/{lead_id}", response_model=BusinessCrmOut)
async def update_lead(
    lead_id: int,
    body: BusinessCrmUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> BusinessCrmOut:
    row = await db.get(Business, lead_id)
    if not row:
        raise HTTPException(404, "Lead not found")
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    if not user_owns_business(row, user, vis):
        raise HTTPException(403, "Not your workspace")
    data = body.model_dump(exclude_unset=True)
    if "crm_status" in data and data["crm_status"] not in CRM_STATUSES:
        raise HTTPException(400, "Invalid CRM status")
    for k, v in data.items():
        setattr(row, k, v)
    await db.commit()
    await db.refresh(row)
    return BusinessCrmOut.model_validate(row)


@router.post("/leads/{lead_id}/activities", status_code=201)
async def log_activity(
    lead_id: int,
    body: CrmActivityCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    row = await db.get(Business, lead_id)
    if not row:
        raise HTTPException(404, "Lead not found")
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    if not user_owns_business(row, user, vis):
        raise HTTPException(403, "Not your workspace")
    row.last_contacted = datetime.now(UTC)
    if row.crm_status == "new":
        row.crm_status = "contacted"
    db.add(OutreachLog(
        business_id=lead_id,
        channel=body.channel,
        subject=body.subject,
        notes=body.notes,
    ))
    await db.commit()
    return {"status": "logged"}






@router.post("/import/csv", response_model=CrmCsvImportResult)
async def import_csv_leads(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    file: UploadFile = File(...),
    target_username: Annotated[str | None, Form()] = None,
) -> CrmCsvImportResult:
    """Import pipeline leads from a user-uploaded CSV file."""
    if not file.filename:
        raise HTTPException(400, "Missing file")
    lower = file.filename.lower()
    if not (lower.endswith(".csv") or (file.content_type or "").startswith("text/")):
        raise HTTPException(400, "Upload a .csv file")
    content = await file.read()
    if not content.strip():
        raise HTTPException(400, "CSV file is empty")

    owner = (target_username or "").strip() or user
    if owner != user:
        admin = await is_admin(db, user)
        if not admin:
            raise HTTPException(403, "Only admins can import CSV into another user's pipeline")
        record = await get_user_record(db, owner)
        if not record or not record.is_active:
            raise HTTPException(400, f"Unknown or inactive user: {owner}")

    result = await import_pipeline_csv(
        db,
        owner_username=owner,
        content=content,
        filename=file.filename,
        imported_by=user if owner != user else None,
    )
    if result.imported == 0 and result.errors:
        raise HTTPException(400, result.errors[0])
    return CrmCsvImportResult(
        imported=result.imported,
        skipped=result.skipped,
        errors=result.errors[:50],
        target_username=owner,
    )

@router.post("/leads/manual", response_model=BusinessCrmOut, status_code=201)
async def create_manual_lead(
    body: ManualLeadCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> BusinessCrmOut:
    """Add a lead from an external list, referral, or other resource."""
    enrichment: dict = {
        "manual_entry": True,
        "enriched_on": "manual",
        "source_note": (body.source_note or "").strip() or None,
    }
    row = Business(
        name=body.name.strip(),
        website=(body.website or "").strip() or None,
        phone=(body.phone or "").strip() or None,
        email=(body.email or "").strip().lower() or None,
        city=(body.city or "").strip() or None,
        state=(body.state or "").strip() or None,
        industry=(body.industry or "").strip() or None,
        lead_score=body.lead_score,
        enrichment=enrichment,
        source="manual",
        source_id=f"manual/{body.name[:48]}",
        crm_status="new",
        crm_notes=body.crm_notes,
        assigned_to=body.assigned_to or user,
        owner_username=user,
        tags=["manual"],
    )
    db.add(row)
    await db.flush()
    db.add(
        AuditLog(
            action="manual_lead_created",
            entity_type="business",
            entity_id=row.id,
            details={"name": row.name, "source_note": body.source_note},
        )
    )
    await db.commit()
    await db.refresh(row)
    return BusinessCrmOut.model_validate(row)


@router.post("/leads/bulk-delete")
async def bulk_delete_leads(
    body: BulkDeleteLeadsRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    ids = list(dict.fromkeys(body.ids))[:500]
    rows = (await db.execute(select(Business).where(Business.id.in_(ids)))).scalars().all()
    if not rows:
        raise HTTPException(404, "No matching leads found")
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    rows = [r for r in rows if user_owns_business(r, user, vis)]
    if not rows:
        raise HTTPException(403, "Not your workspace")
    found_ids = [r.id for r in rows]
    await db.execute(delete(OutreachLog).where(OutreachLog.business_id.in_(found_ids)))
    for row in rows:
        await db.delete(row)
    db.add(
        AuditLog(
            action="leads_bulk_deleted",
            entity_type="business",
            details={"ids": found_ids, "count": len(found_ids)},
        )
    )
    await db.commit()
    return {"status": "deleted", "count": len(found_ids)}

@router.delete("/leads/{lead_id}")
async def delete_lead(
    lead_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    row = await db.get(Business, lead_id)
    if not row:
        raise HTTPException(404)
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    if not user_owns_business(row, user, vis):
        raise HTTPException(403, "Not your workspace")
    await db.execute(delete(OutreachLog).where(OutreachLog.business_id == lead_id))
    await db.delete(row)
    await db.commit()
    return {"status": "deleted"}
