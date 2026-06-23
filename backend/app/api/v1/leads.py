import csv
import io
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import Float, cast, desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_team_user
from app.core.team_users import is_admin
from app.core.workspace import apply_business_scope, load_visible_owners, user_owns_business
from app.models.business import Business, SearchJob
from app.models.audit import AuditLog
from app.schemas.leads import (
    BusinessOut,
    EnrichBatchRequest,
    LeadSearchRequest,
    LeadSearchResponse,
    PageSnapshotOut,
    PageSnapshotRequest,
)
from app.services.lead_finder import run_search_job
from app.services.scraper.base import SearchFilters
from app.services.scraper.state_grid import STATE_NAMES, cities_for_state, normalize_state_code
from app.services.registry.state_catalog import STATE_REGISTRY_CATALOG, source_for_state, states_with_bulk_download

router = APIRouter()




def _state_matches(column, state: str):
    code = normalize_state_code(state)
    if not code:
        return column.ilike(f"%{state}%")
    name = STATE_NAMES.get(code, "")
    return or_(
        column.ilike(code),
        column.ilike(f"{code}%"),
        column.ilike(name),
        column.ilike(f"%{name}%"),
    )

@router.post("/search", response_model=LeadSearchResponse)
async def start_search(
    body: LeadSearchRequest,
    background: BackgroundTasks,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> LeadSearchResponse:
    job = SearchJob(
        industry="all_loans",
        city=body.state,
        state=body.state,
        status="pending",
        owner_username=user,
    )
    db.add(job)
    await db.flush()
    job_id = job.id
    filters = SearchFilters(
        state=body.state,
        city=body.city,
        limit=500,
        radius_km=22,
        statewide=False,
        owner_focus=False,
        small_business_only=False,
        deep_web_scan=True,
        broad_discovery=True,
    )

    async def _run() -> None:
        from app.core.database import SessionLocal

        async with SessionLocal() as session:
            try:
                await run_search_job(
                    session,
                    job_id,
                    filters,
                    product="all",
                    client_enrichment=True,
                    deep_web_scan=True,
                    owner_username=user,
                )
            except Exception as exc:
                job_row = await session.get(SearchJob, job_id)
                if job_row:
                    job_row.status = "failed"
                    job_row.error_message = str(exc)[:500]
                    await session.commit()

    background.add_task(_run)
    db.add(AuditLog(action="search_started", entity_type="search_job", entity_id=job_id))
    await db.commit()
    return LeadSearchResponse(
        job_id=job_id,
        status="pending",
        message="Search queued. Poll GET /search/{job_id} for results.",
    )








@router.get("/registry/catalog")
async def registry_catalog(state: str | None = None) -> dict:
    """Nationwide SoS source catalog — bulk vs scrape vs API per state."""
    if state:
        src = source_for_state(state)
        return {
            "state": src.state_code,
            "sos_name": src.sos_name,
            "primary_method": src.primary_method.value,
            "fallback_methods": [m.value for m in src.fallback_methods],
            "bulk_available": src.bulk_available,
            "notes": src.notes,
            "sos_url": src.sos_url,
        }
    return {
        "bulk_states": states_with_bulk_download(),
        "catalog": {
            code: {
                "sos_name": s.sos_name,
                "primary_method": s.primary_method.value,
                "bulk_available": s.bulk_available,
                "notes": s.notes,
            }
            for code, s in STATE_REGISTRY_CATALOG.items()
        },
    }

@router.get("/states/{state}/cities")
async def list_state_cities(state: str) -> dict:
    code = normalize_state_code(state)
    if not code:
        raise HTTPException(400, "Invalid state")
    grid = cities_for_state(code, max_cities=50)
    return {
        "state": code,
        "state_name": STATE_NAMES.get(code, code),
        "cities": [{"name": c, "lat": la, "lon": lo} for c, la, lo in grid],
    }

@router.get("/search/{job_id}")
async def get_search_status(
    job_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    job = await db.get(SearchJob, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    admin = await is_admin(db, user)
    if not admin and job.owner_username and job.owner_username != user:
        raise HTTPException(403, "Not your search")
    return {
        "job_id": job.id,
        "status": job.status,
        "result_count": job.result_count,
        "error_message": job.error_message,
        "industry": job.industry,
        "city": job.city,
        "sources_summary": job.sources_summary,
    }




@router.get("/search/{job_id}/businesses", response_model=list[BusinessOut])
async def list_search_job_businesses(
    job_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    limit: int = Query(200, ge=1, le=500),
) -> list[BusinessOut]:
    """Businesses saved by a specific search job."""
    job = await db.get(SearchJob, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    admin = await is_admin(db, user)
    if not admin and job.owner_username and job.owner_username != user:
        raise HTTPException(403, "Not your search")
    q = (
        select(Business)
        .where(Business.enrichment["search_job_id"].astext == str(job_id))
        .order_by(desc(Business.lead_score))
        .limit(limit)
    )
    rows = (await db.execute(q)).scalars().all()
    out: list[BusinessOut] = []
    for r in rows:
        item = BusinessOut.model_validate(r)
        factors = (r.enrichment or {}).get("score_factors")
        if factors:
            item = item.model_copy(update={"score_breakdown": factors})
        out.append(item)
    return out

@router.get("/businesses", response_model=list[BusinessOut])
async def list_businesses(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    city: str | None = None,
    state: str | None = None,
    industry: str | None = None,
    owners_only: bool = Query(False),
    small_business_only: bool = Query(False),
    min_score: float | None = Query(None, ge=0, le=100),
    loan_seekers_only: bool = Query(False),
    min_loan_intent: int = Query(28, ge=0, le=100),
    job_id: int | None = Query(None),
    limit: int = Query(100, ge=1, le=500),
) -> list[BusinessOut]:
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    q = select(Business).order_by(desc(Business.lead_score)).limit(limit)
    q = apply_business_scope(q, vis)
    if job_id is not None:
        q = q.where(Business.enrichment["search_job_id"].astext == str(job_id))
    if city:
        q = q.where(Business.city.ilike(f"%{city}%"))
    if state:
        q = q.where(_state_matches(Business.state, state))
    if industry:
        q = q.where(Business.industry.ilike(f"%{industry}%"))
    if min_score is not None:
        q = q.where(Business.lead_score >= min_score)
    if loan_seekers_only:
        q = q.where(
            Business.enrichment.isnot(None),
            cast(Business.enrichment["loan_intent_score"].astext, Float) >= min_loan_intent,
        )
    q = q.where(Business.source != "demo_public").where(
        (Business.website.is_(None)) | (~Business.website.ilike("%.example%"))
    )
    rows = (await db.execute(q)).scalars().all()
    if small_business_only:
        rows = [r for r in rows if (r.enrichment or {}).get("company_size_tier") not in ("large", "enterprise") or (r.enrichment or {}).get("company_worth_tier") in ("micro", "small", "mid", None)]
    def _rank(r):
        enr = r.enrichment or {}
        return (
            enr.get("owner_rank_score")
            or enr.get("owner_priority_score")
            or enr.get("personal_gains_score")
            or r.lead_score
        )
    if owners_only:
        # Prefer identified owners first; keep businesses pending owner enrichment
        rows.sort(key=lambda r: (
            0 if (r.enrichment or {}).get("contact_name") else 1,
            -_rank(r),
        ))
    else:
        rows.sort(key=lambda r: -_rank(r))
    out: list[BusinessOut] = []
    for r in rows:
        item = BusinessOut.model_validate(r)
        factors = (r.enrichment or {}).get("score_factors")
        if factors:
            item = item.model_copy(update={"score_breakdown": factors})
        out.append(item)
    return out


def _format_address(row: Business) -> str:
    enr = row.enrichment or {}
    osm = enr.get("osm") or {}
    parts = [
        osm.get("street") or enr.get("json_ld_street"),
        row.city,
        row.state,
        osm.get("postcode") or enr.get("json_ld_postcode"),
    ]
    return ", ".join(p for p in parts if p)


def _csv_intel(row: Business) -> tuple[str, str]:
    enr = row.enrichment or {}
    intel = enr.get("outreach_intel") or {}
    tp = intel.get("talking_points") or []
    sig = intel.get("financing_signals") or enr.get("financing_keywords") or []
    return (" | ".join(tp[:5]), " | ".join(sig[:8]))




@router.post("/leads/page-snapshots", response_model=list[PageSnapshotOut])
async def fetch_page_snapshots(
    body: PageSnapshotRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[PageSnapshotOut]:
    """Fetch public HTML for client-side parsing (heavy work runs in the browser)."""
    import httpx

    from app.services.scraper.base import RawLead
    from app.services.scraper.page_snapshots import fetch_page_snapshots as snap

    rows = (await db.execute(select(Business).where(Business.id.in_(body.business_ids)))).scalars().all()
    by_id = {r.id: r for r in rows}
    out: list[PageSnapshotOut] = []

    import asyncio

    MAX_HTML = 250_000

    def trim_pages(pages: list[dict]) -> list[dict]:
        trimmed = []
        for p in pages:
            row = dict(p)
            html = row.get("html")
            if isinstance(html, str) and len(html) > MAX_HTML:
                row["html"] = html[:MAX_HTML]
                row["html_truncated"] = True
            trimmed.append(row)
        return trimmed

    async with httpx.AsyncClient() as client:
        sem = asyncio.Semaphore(3)

        async def one(bid: int) -> PageSnapshotOut | None:
            row = by_id.get(bid)
            if not row:
                return None
            async with sem:
                lead = RawLead(
                    name=row.name,
                    website=row.website,
                    phone=row.phone,
                    email=row.email,
                    city=row.city,
                    state=row.state,
                    industry=row.industry,
                    employee_band=row.employee_band,
                    revenue_band=None,
                    source=row.source or "unknown",
                    source_id=row.source_id,
                    extra=(row.enrichment or {}).get("osm") or {},
                )
                pages = await snap(lead, client, max_subpages=12, product=body.product)
                return PageSnapshotOut(id=bid, website=row.website, pages=trim_pages(pages))

        results = await asyncio.gather(*[one(bid) for bid in body.business_ids])
        out = [r for r in results if r is not None]
    return out


@router.post("/leads/enrich-batch")
async def enrich_batch(
    body: EnrichBatchRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    """Persist enrichment computed on the client (CPU/WebGPU)."""
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    updated = 0
    for item in body.updates:
        row = await db.get(Business, item.id)
        if not row:
            continue
        if not user_owns_business(row, user, vis):
            continue
        enr = dict(item.enrichment)
        enr.pop("client_enrichment_pending", None)
        enr["enriched_on"] = enr.get("enriched_on") or "client"
        row.enrichment = enr
        row.lead_score = item.lead_score
        email = item.email or enr.get("discovered_email") or enr.get("json_ld_email")
        if isinstance(email, str) and email.strip():
            row.email = email.strip()
        phone = item.phone or enr.get("discovered_phone") or enr.get("json_ld_telephone")
        if isinstance(phone, str) and phone.strip():
            row.phone = phone.strip()
        updated += 1
    await db.commit()
    return {"updated": updated}

@router.get("/export/csv")
async def export_csv(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    job_id: int | None = None,
    limit: int = Query(500, le=5000),
) -> StreamingResponse:
    admin = await is_admin(db, user)
    vis = await load_visible_owners(db, user, admin)
    q = select(Business).order_by(desc(Business.lead_score)).limit(limit)
    q = apply_business_scope(q, vis)
    if job_id is not None:
        q = q.where(Business.enrichment["search_job_id"].astext == str(job_id))
    if job_id:
        pass  # future: filter by job batch id
    q = q.where(Business.source != "demo_public").where(
        (Business.website.is_(None)) | (~Business.website.ilike("%.example%"))
    )
    rows = (await db.execute(q)).scalars().all()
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
            "contact_name",
            "contact_title",
            "company_size_tier",
            "lead_score",
            "source",
            "talking_points",
            "signals",
            "loan_intent_score",
            "is_loan_seeker",
            "applicant_signals",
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
                enr.get("contact_name", ""),
                enr.get("contact_title", ""),
                enr.get("company_size_tier", ""),
                r.lead_score,
                r.source,
                talking,
                signals,
                enr.get("loan_intent_score", ""),
                enr.get("is_loan_seeker", ""),
                " | ".join((enr.get("applicant_signals") or [])[:6]),
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=business_leads.csv"},
    )



