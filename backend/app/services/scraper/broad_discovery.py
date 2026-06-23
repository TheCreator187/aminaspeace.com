"""Extra public listings: wider OSM commercial sweep in the search radius."""

from __future__ import annotations

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.compliance import rate_limiter, sanitize_record
from app.core.config import settings
from app.services.scraper.commercial_tags import BROAD_COMMERCIAL_TAGS
from app.services.scraper.base import BaseAdapter, RawLead, SearchFilters
from app.services.scraper.geocoder import geocode_city
from app.services.scraper.osm_lead import element_to_lead
from app.services.scraper.state_grid import normalize_state_code
from app.services.scraper.overpass_client import OVERPASS_ENDPOINTS, overpass_query


class BroadDiscoveryAdapter(BaseAdapter):
    name = "openstreetmap_broad"

    @retry(stop=stop_after_attempt(2), wait=wait_exponential(min=2, max=20))
    async def _query(self, query: str) -> dict:
        last_err: Exception | None = None
        for url in OVERPASS_ENDPOINTS:
            try:
                await rate_limiter.wait(url)
                async with httpx.AsyncClient(timeout=90.0) as client:
                    r = await client.post(
                        url,
                        data={"data": query},
                        headers={"User-Agent": settings.scraper_user_agent},
                    )
                    r.raise_for_status()
                    return r.json()
            except Exception as e:
                last_err = e
        raise last_err or RuntimeError("Broad Overpass query failed")

    async def search(self, filters: SearchFilters) -> list[RawLead]:
        if filters.statewide or not getattr(filters, "broad_discovery", True):
            return []
        if not filters.city:
            return []
        state_code = normalize_state_code(filters.state)
        if not state_code:
            return []
        if filters.lat is not None and filters.lon is not None:
            lat, lon = filters.lat, filters.lon
        else:
            geo = await geocode_city(filters.city, filters.state)
            if not geo:
                return []
            lat, lon = geo["lat"], geo["lon"]
        radius_m = int((filters.radius_km or 8) * 1000)
        parts = []
        for tag in BROAD_COMMERCIAL_TAGS[:8]:
            parts.append(f"node{tag}(around:{radius_m},{lat},{lon});")
            parts.append(f"way{tag}(around:{radius_m},{lat},{lon});")
        union = "\n  ".join(parts)
        limit = min(max(filters.limit, 30), 120)

        query = f"""
[out:json][timeout:90];
(
  {union}
);
out center {limit};
"""
        data = await overpass_query(query)
        leads: list[RawLead] = []
        seen: set[str] = set()

        for el in data.get("elements", []):
            lead = element_to_lead(
                el,
                city=filters.city or "",
                state_code=state_code,
                source=self.name,
                source_prefix="osm-broad",
                extra_base={"broad_discovery": True},
            )
            if not lead:
                continue
            key = lead.name.lower().strip()
            if key in seen:
                continue
            seen.add(key)
            leads.append(lead)
            if len(leads) >= limit:
                break
        return leads
