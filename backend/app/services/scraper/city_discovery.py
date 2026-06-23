"""Per-city discovery — one comprehensive OSM scan per city (no parallel Overpass)."""

from __future__ import annotations

from app.services.scraper.base import BaseAdapter, RawLead, SearchFilters
from app.services.scraper.overpass import OverpassAdapter


class CityDiscoveryAdapter(BaseAdapter):
    """Single comprehensive OSM business scan per city — avoids Overpass rate limits."""

    name = "city_all_sources"

    async def search(self, filters: SearchFilters) -> list[RawLead]:
        if not filters.city:
            return []

        adapter = OverpassAdapter()
        try:
            leads = await adapter.search(filters)
        except Exception as exc:
            raise RuntimeError(f"osm:{exc}") from exc

        if not leads:
            raise RuntimeError("osm:0 results — OpenStreetMap may be busy; retry shortly")

        # Owner-tagged businesses first, then alphabetical
        leads.sort(key=lambda l: (0 if (l.extra or {}).get("contact_name") else 1, l.name.lower()))
        return leads[: filters.limit]
