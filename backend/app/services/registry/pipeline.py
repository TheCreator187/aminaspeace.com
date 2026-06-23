"""Multi-source registry normalization pipeline."""

from __future__ import annotations

from typing import Any

import httpx

from app.services.registry.owner_roles import normalize_officers, owner_quality_summary, pick_best_owner
from app.services.registry.sec_edgar import lookup_public_company
from app.services.registry.state_catalog import source_for_state


def normalize_registry_record(officers: list[dict], *, state_code: str, company_name: str) -> dict[str, Any]:
    normalized = normalize_officers(officers)
    best = pick_best_owner(officers)
    quality = owner_quality_summary(officers)
    catalog = source_for_state(state_code)
    result: dict[str, Any] = {
        "contacts": normalized[:10],
        "owner_quality": quality,
        "registry_source_meta": {
            "state": state_code,
            "sos_name": catalog.sos_name,
            "primary_method": catalog.primary_method.value,
            "bulk_available": catalog.bulk_available,
            "notes": catalog.notes,
        },
    }
    if best:
        result["contact_name"] = best.get("name")
        result["contact_title"] = best.get("title")
        result["normalized_role"] = best.get("normalized_role")
        result["owner_confidence"] = best.get("owner_confidence")
        result["is_registered_agent"] = best.get("is_registered_agent", False)
        if best.get("is_owner"):
            result["owner_first"] = True
    if quality.get("agent_only_filing"):
        result["data_quality_warning"] = (
            f"{company_name}: registered agent only on file — true owner not public (common DE/WY/NV)."
        )
    return result


async def enrich_with_sec(company_name: str, enrichment: dict[str, Any], client: httpx.AsyncClient) -> None:
    sec = await lookup_public_company(company_name, client)
    if not sec.get("sec_match"):
        return
    enrichment["sec_filing"] = {k: v for k, v in sec.items() if k != "source"}
    enrichment["is_public_company"] = True
    enrichment.setdefault("company_registry", {})["sec_edgar"] = sec
