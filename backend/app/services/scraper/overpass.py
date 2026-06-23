"""OpenStreetMap Overpass — all commercial businesses near a city center."""

from __future__ import annotations

from app.services.scraper.base import BaseAdapter, RawLead, SearchFilters
from app.services.scraper.geocoder import geocode_city
from app.services.scraper.osm_lead import element_to_lead
from app.services.scraper.overpass_client import build_city_commercial_query, overpass_query
from app.services.scraper.state_grid import normalize_state_code


class OverpassAdapter(BaseAdapter):
    name = "openstreetmap_live"

    async def search(self, filters: SearchFilters) -> list[RawLead]:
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

        target = min(max(filters.limit, 40), 120)
        radius_m = int((filters.radius_km or 22) * 1000)
        # Request extra raw elements — many get filtered (duplicates, non-business)
        raw_limit = min(target * 3, 360)
        query = build_city_commercial_query(lat=lat, lon=lon, radius_m=radius_m, limit=raw_limit)
        data = await overpass_query(query)

        leads: list[RawLead] = []
        seen: set[str] = set()
        for el in data.get("elements", []):
            lead = element_to_lead(
                el,
                city=filters.city or "",
                state_code=state_code,
                source=self.name,
                source_prefix="osm",
            )
            if not lead:
                continue
            key = f"{lead.name.lower().strip()}:{round((lead.extra or {}).get('lat') or 0, 3)}"
            if key in seen:
                continue
            seen.add(key)
            leads.append(lead)
            if len(leads) >= target:
                break
        return leads
