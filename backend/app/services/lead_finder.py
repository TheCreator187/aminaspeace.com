"""Orchestrates live scrapers, enrichment, CRM persistence."""

from __future__ import annotations

import asyncio
from urllib.parse import urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.compliance import sanitize_record
from app.core.config import settings
from app.models.audit import AuditLog
from app.models.business import Business, SearchJob
from app.services.scraper.base import RawLead, SearchFilters
from app.services.scraper.city_discovery import CityDiscoveryAdapter
from app.services.scraper.state_grid import cities_for_state, normalize_state_code
from app.services.intelligence import build_outreach_intel
from app.services.scraper.website_enricher import enrich_from_website
from app.services.scraper.contact_extractor import estimate_company_size
from app.services.scraper.domain_lookup import domain_from_url, lookup_domain_rdap, merge_rdap_contacts
from app.services.company_profile import build_company_profile
from app.services.registry.pipeline import enrich_with_sec
from app.services.scoring import score_lead

def _adapters_for(filters: SearchFilters) -> list:
    """Per-city: OSM maps, owner-tagged OSM, and broad sweep — all free sources."""
    if filters.city:
        return [CityDiscoveryAdapter()]
    return []




def _passes_filters(enrichment: dict, filters: SearchFilters) -> bool:
    if filters.small_business_only and enrichment.get("company_size_tier") == "large":
        return False
    if filters.owner_focus:
        owner_score = enrichment.get("owner_priority_score") or 0
        has_owner = bool(enrichment.get("contact_name"))
        if not has_owner and owner_score < 15:
            return False
    return True


def _domain(url: str | None) -> str | None:
    if not url:
        return None
    u = url if "://" in url else f"https://{url}"
    try:
        return urlparse(u).netloc.lower().removeprefix("www.")
    except Exception:
        return None


def _is_demo_lead(lead: RawLead) -> bool:
    if lead.source == "demo_public":
        return True
    if lead.website and ".example" in lead.website:
        return True
    return False


def _dedupe_key(lead: RawLead) -> str:
    d = _domain(lead.website)
    if d:
        return f"domain:{d}"
    return f"name:{lead.name.lower()}:{(lead.city or '').lower()}"


def _merge_osm_extra(lead: RawLead, enrichment: dict) -> None:
    if not lead.extra:
        return
    osm = dict(enrichment.get("osm") or {})
    for key, value in lead.extra.items():
        if value is not None and value != "":
            osm[key] = value
    enrichment["osm"] = osm
    for field in ("opening_hours", "cuisine", "brand", "street", "postcode", "facebook", "instagram"):
        if lead.extra.get(field) and field not in enrichment:
            enrichment[field] = lead.extra[field]
    if lead.extra.get("contact_name") and not enrichment.get("contact_name"):
        enrichment["contact_name"] = lead.extra["contact_name"]
    if lead.extra.get("contact_title") and not enrichment.get("contact_title"):
        enrichment["contact_title"] = lead.extra["contact_title"]
    if lead.extra.get("contacts") and not enrichment.get("contacts"):
        enrichment["contacts"] = lead.extra["contacts"]
    if lead.extra.get("company_registry"):
        enrichment.setdefault("company_registry", lead.extra["company_registry"])
    if lead.extra.get("registered_address") and not enrichment.get("registered_address"):
        enrichment["registered_address"] = lead.extra["registered_address"]
    if lead.extra.get("owner_first"):
        enrichment["owner_first"] = True


async def _apply_external_lookups(
    lead: RawLead, enrichment: dict, client: httpx.AsyncClient
) -> None:
    domain = domain_from_url(lead.website)
    if domain:
        rdap = await lookup_domain_rdap(domain, client)
        merge_rdap_contacts(enrichment, rdap)
        if rdap.get("registrant_email") and not lead.email and not enrichment.get("discovered_email"):
            enrichment["discovered_email"] = rdap["registrant_email"]
        if rdap.get("registrant_phone") and not lead.phone and not enrichment.get("discovered_phone"):
            enrichment["discovered_phone"] = rdap["registrant_phone"]

    await enrich_with_sec(lead.name, enrichment, client)

    size = estimate_company_size(lead.extra, enrichment)
    enrichment.update(size)


async def _enrich_lead(
    lead: RawLead, client: httpx.AsyncClient, product: str, deep_web_scan: bool = True
):
    enrichment = await enrich_from_website(lead, client, product=product, deep_web_scan=deep_web_scan)
    _merge_osm_extra(lead, enrichment)
    await _apply_external_lookups(lead, enrichment, client)
    if enrichment.get("discovered_email") and not lead.email:
        lead.email = enrichment["discovered_email"]
    elif enrichment.get("json_ld_email") and not lead.email:
        lead.email = enrichment["json_ld_email"]
    if enrichment.get("discovered_phone") and not lead.phone:
        lead.phone = enrichment["discovered_phone"]
    enrichment.update(build_company_profile(lead, enrichment))
    enrichment["outreach_intel"] = build_outreach_intel(lead, enrichment, product)
    score, score_factors = score_lead(lead, enrichment, product)
    enrichment["score_factors"] = score_factors
    return lead, enrichment, score


async def _save_lead(session: AsyncSession, lead: RawLead, enrichment: dict, score: float, owner_username: str | None = None) -> None:
    if lead.state:
        lead.state = normalize_state_code(lead.state) or lead.state
    existing = await session.execute(
        select(Business).where(Business.name == lead.name, Business.city == lead.city).limit(1)
    )
    row = existing.scalar_one_or_none()
    payload = sanitize_record({
        "name": lead.name,
        "website": lead.website,
        "phone": lead.phone,
        "email": lead.email,
        "city": lead.city,
        "state": lead.state,
        "industry": lead.industry,
        "employee_band": lead.employee_band,
        "revenue_band": lead.revenue_band,
        "lead_score": score,
        "enrichment": enrichment,
        "source": lead.source,
        "source_id": lead.source_id,
        "owner_username": owner_username,
    })
    if row:
        for k, v in payload.items():
            setattr(row, k, v)
        if row.crm_status is None:
            row.crm_status = "new"
    else:
        session.add(Business(**payload, crm_status="new"))


async def _save_lead_osm_only(
    session: AsyncSession,
    lead: RawLead,
    product: str,
    filters: SearchFilters,
    client: httpx.AsyncClient | None = None,
    *,
    job_id: int | None = None,
    defer_lookups: bool = True,
    owner_username: str | None = None,
) -> None:
    enrichment: dict = {"client_enrichment_pending": True, "enriched_on": "client"}
    if job_id is not None:
        enrichment["search_job_id"] = job_id
    _merge_osm_extra(lead, enrichment)
    if client and not defer_lookups and (lead.website or lead.email or lead.phone):
        await _apply_external_lookups(lead, enrichment, client)
    else:
        enrichment.update(estimate_company_size(lead.extra, enrichment))
    enrichment.update(build_company_profile(lead, enrichment))
    enrichment["outreach_intel"] = build_outreach_intel(lead, enrichment, product)
    score, score_factors = score_lead(lead, enrichment, product)
    enrichment["score_factors"] = score_factors
    await _save_lead(session, lead, enrichment, score, owner_username=owner_username)


async def run_search_job(
    session: AsyncSession,
    job_id: int,
    filters: SearchFilters,
    product: str = "sba",
    client_enrichment: bool = False,
    deep_web_scan: bool = True,
    owner_username: str | None = None,
) -> int:
    job = await session.get(SearchJob, job_id)
    if not job:
        return 0
    job.status = "running"
    if owner_username:
        job.owner_username = owner_username
    await session.commit()

    state_code = normalize_state_code(filters.state)
    if not state_code:
        job.status = "failed"
        job.error_message = "Invalid state code"
        await session.commit()
        return 0

    if filters.city:
        from app.services.scraper.geocoder import geocode_city
        geo = await geocode_city(filters.city, state_code)
        grid = cities_for_state(state_code, max_cities=50)
        match = next(((c, la, lo) for c, la, lo in grid if c.lower() == filters.city.lower()), None)
        if match:
            cities = [match]
        elif geo:
            cities = [(filters.city, geo["lat"], geo["lon"])]
        else:
            cities = []
    else:
        # Scan every city in the state grid
        cities = cities_for_state(state_code, max_cities=0)

    if not cities:
        job.status = "failed"
        job.error_message = f"No cities found for {state_code}"
        await session.commit()
        return 0

    per_city = min(settings.scraper_per_city_limit, max(60, filters.limit // max(len(cities), 1)))
    seen: set[str] = set()
    source_log: list[str] = []
    saved = 0

    async with httpx.AsyncClient() as client:
        for idx, (city_name, lat, lon) in enumerate(cities):
            if saved >= settings.scraper_max_pages_per_job:
                break

            job = await session.get(SearchJob, job_id)
            if job:
                job.city = f"{city_name} ({idx + 1}/{len(cities)})"
                await session.commit()

            city_filters = SearchFilters(
                state=state_code,
                city=city_name,
                lat=lat,
                lon=lon,
                limit=per_city,
                radius_km=filters.radius_km or 22,
                statewide=False,
                owner_focus=filters.owner_focus,
                broad_discovery=filters.broad_discovery,
                small_business_only=False,
            )

            city_leads: list[RawLead] = []
            for adapter in _adapters_for(city_filters):
                try:
                    batch = await adapter.search(city_filters)
                    source_log.append(f"{city_name}/{adapter.name}:{len(batch)}")
                    for lead in batch:
                        if _is_demo_lead(lead):
                            continue
                        key = _dedupe_key(lead)
                        if key not in seen:
                            seen.add(key)
                            city_leads.append(lead)
                except Exception as exc:
                    source_log.append(f"{city_name}/{adapter.name}:error:{exc}")

            for lead in city_leads:
                if saved >= settings.scraper_max_pages_per_job:
                    break
                try:
                    if client_enrichment:
                        await _save_lead_osm_only(
                            session, lead, product, filters, client,
                            job_id=job_id, defer_lookups=True, owner_username=owner_username,
                        )
                    else:
                        lead, enrichment, score = await _enrich_lead(lead, client, product, deep_web_scan)
                        if job_id is not None:
                            enrichment["search_job_id"] = job_id
                        await _save_lead(session, lead, enrichment, score, owner_username=owner_username)
                    saved += 1
                except Exception as exc:
                    source_log.append(f"{city_name}:save_error:{lead.name[:30]}:{exc}")

            await session.commit()

            job = await session.get(SearchJob, job_id)
            if job:
                job.result_count = saved
                job.sources_summary = ", ".join(source_log[-8:])
                await session.commit()

            # Pace Overpass requests — parallel queries get rate-limited
            if idx + 1 < len(cities):
                await asyncio.sleep(settings.scraper_city_delay_seconds)

    job = await session.get(SearchJob, job_id)
    if job:
        job.status = "completed"
        job.result_count = saved
        if saved == 0:
            job.error_message = (
                "No businesses found. OpenStreetMap may be busy — try again or pick one city."
            )
            job.sources_summary = ", ".join(source_log)
        else:
            job.error_message = None
            job.sources_summary = ", ".join(source_log[-12:])
    session.add(AuditLog(
        action="search_completed",
        entity_type="search_job",
        entity_id=job_id,
        details={"filters": filters.__dict__, "saved": saved, "sources": source_log, "cities": len(cities)},
    ))
    await session.commit()
    return saved
