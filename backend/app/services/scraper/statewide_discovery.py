"""Statewide commercial discovery — parallel city sampling across a state."""

from __future__ import annotations

import asyncio

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.compliance import rate_limiter, sanitize_record
from app.core.config import settings
from app.services.scraper.commercial_tags import BROAD_COMMERCIAL_TAGS
from app.services.scraper.base import BaseAdapter, RawLead, SearchFilters
from app.services.scraper.geocoder import geocode_city
from app.services.scraper.overpass_client import OVERPASS_ENDPOINTS
from app.services.scraper.state_grid import cities_for_state, normalize_state_code

CHAIN_BRANDS = {"mcdonald", "starbucks", "walmart", "subway", "7-eleven", "cvs", "walgreens", "dunkin", "target", "costco"}
CORE_COMMERCIAL_TAGS = BROAD_COMMERCIAL_TAGS[:6]


def _state_matches(tag_state: str | None, state_code: str) -> bool:
    if not tag_state:
        return True
    normalized = normalize_state_code(tag_state.strip())
    return normalized == state_code.upper() if normalized else tag_state.upper() == state_code.upper()


def _owner_from_osm(tags: dict) -> tuple[str | None, str | None]:
    name = tags.get("operator") or tags.get("contact:name") or tags.get("owner")
    title = tags.get("contact:title") or ("Owner" if tags.get("operator") else None)
    return name, title


class StateWideDiscoveryAdapter(BaseAdapter):
    name = "statewide_osm"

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
        raise last_err or RuntimeError("Statewide Overpass query failed")

    def _build_query(self, lat: float, lon: float, radius_m: int, per_city_limit: int) -> str:
        parts = []
        for tag in CORE_COMMERCIAL_TAGS:
            parts.append(f"node{tag}(around:{radius_m},{lat},{lon});")
            parts.append(f"way{tag}(around:{radius_m},{lat},{lon});")
        union = "\n  ".join(parts)
        return f"""
[out:json][timeout:90];
(
  {union}
);
out center {per_city_limit};
"""

    async def _city_leads(
        self,
        city: str,
        lat: float,
        lon: float,
        state_code: str,
        radius_km: int,
        per_city_limit: int,
    ) -> list[RawLead]:
        radius_m = int(radius_km * 1000)
        data = await self._query(self._build_query(lat, lon, radius_m, per_city_limit))
        leads: list[RawLead] = []
        for el in data.get("elements", []):
            tags_map = el.get("tags") or {}
            name = tags_map.get("name") or tags_map.get("brand")
            if not name or len(name) < 2:
                continue
            addr_state = tags_map.get("addr:state")
            if addr_state and not _state_matches(addr_state, state_code):
                continue
            brand = (tags_map.get("brand") or "").lower()
            if brand and any(c in brand for c in CHAIN_BRANDS):
                continue
            center = el.get("center") or {}
            website = tags_map.get("website") or tags_map.get("contact:website")
            if website and ".example" in website:
                website = None
            owner_name, owner_title = _owner_from_osm(tags_map)
            raw = sanitize_record({
                "name": name,
                "website": website,
                "phone": tags_map.get("phone") or tags_map.get("contact:phone") or tags_map.get("contact:mobile"),
                "email": tags_map.get("email") or tags_map.get("contact:email"),
                "city": tags_map.get("addr:city") or city,
                "state": state_code,
            })
            cat = tags_map.get("shop") or tags_map.get("office") or tags_map.get("craft") or tags_map.get("amenity") or "commercial"
            extra: dict = {
                "lat": center.get("lat") or el.get("lat"),
                "lon": center.get("lon") or el.get("lon"),
                "category": cat,
                "statewide": True,
                "anchor_city": city,
                "brand": tags_map.get("brand"),
                "street": tags_map.get("addr:street"),
                "postcode": tags_map.get("addr:postcode"),
            }
            if owner_name:
                extra["contact_name"] = owner_name
                extra["contact_title"] = owner_title
                extra["owner_first"] = True
                extra["contacts"] = [{"name": owner_name, "title": owner_title or "Owner", "source": "osm"}]
            leads.append(
                RawLead(
                    name=raw["name"],
                    website=raw.get("website"),
                    phone=raw.get("phone"),
                    email=raw.get("email"),
                    city=raw.get("city"),
                    state=state_code,
                    industry=cat,
                    source=self.name,
                    source_id=f"osm-state/{el.get('type')}/{el.get('id')}",
                    extra=extra,
                )
            )
            if len(leads) >= per_city_limit:
                break
        return leads

    async def search(self, filters: SearchFilters) -> list[RawLead]:
        if not filters.statewide:
            return []
        state_code = normalize_state_code(filters.state)
        if not state_code:
            raise ValueError("Valid US state required for statewide search")
        max_cities = min(getattr(filters, "statewide_cities", 12), settings.scraper_statewide_cities)
        per_city = max(10, min(filters.limit // max(max_cities, 1) + 2, 30))
        radius_km = min(filters.radius_km or 22, 28)
        anchors = cities_for_state(state_code, max_cities=max_cities)
        if not anchors:
            raise ValueError(f"No city grid for state {state_code}")
        if filters.city and filters.city.strip():
            geo = await geocode_city(filters.city.strip(), state_code)
            if geo:
                anchors = [(filters.city.strip(), geo["lat"], geo["lon"])]
        sem = asyncio.Semaphore(4)

        async def fetch_city(city: str, lat: float, lon: float) -> list[RawLead]:
            async with sem:
                try:
                    return await self._city_leads(city, lat, lon, state_code, radius_km, per_city)
                except Exception:
                    return []

        batches = await asyncio.gather(*[fetch_city(c, la, lo) for c, la, lo in anchors])
        collected: list[RawLead] = []
        seen: set[str] = set()
        for batch in batches:
            if isinstance(batch, Exception):
                continue
            for lead in batch:
                key = f"{lead.name.lower().strip()}:{(lead.city or '').lower()}"
                if key in seen:
                    continue
                seen.add(key)
                collected.append(lead)
                if len(collected) >= filters.limit:
                    break
            if len(collected) >= filters.limit:
                break
        collected.sort(key=lambda l: (0 if (l.extra or {}).get("contact_name") else 1, l.name))
        return collected[: filters.limit]
