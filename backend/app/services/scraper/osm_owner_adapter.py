"""OSM Overpass — businesses with operator / owner / contact tags (no API key)."""

from __future__ import annotations


from app.core.config import settings
from app.services.scraper.base import BaseAdapter, RawLead, SearchFilters
from app.services.scraper.geocoder import geocode_city
from app.services.scraper.osm_lead import element_to_lead
from app.services.scraper.overpass_client import overpass_query
from app.services.scraper.state_grid import normalize_state_code


class OsmOwnerAdapter(BaseAdapter):
    """Find businesses where OSM already lists an operator or contact name — no API key."""

    name = "osm_owner_tags"

    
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

        radius_m = int((filters.radius_km or 18) * 1000)
        limit = min(filters.limit, 80)
        # Elements that already name an owner/operator in OSM — no paid API
        query = f"""
[out:json][timeout:90];
(
  node["operator"](around:{radius_m},{lat},{lon});
  way["operator"](around:{radius_m},{lat},{lon});
  node["contact:name"](around:{radius_m},{lat},{lon});
  way["contact:name"](around:{radius_m},{lat},{lon});
  node["owner"](around:{radius_m},{lat},{lon});
  way["owner"](around:{radius_m},{lat},{lon});
  node["name"]["contact:email"](around:{radius_m},{lat},{lon});
  way["name"]["contact:phone"](around:{radius_m},{lat},{lon});
);
out center {limit};
"""
        data = await overpass_query(query)
        leads: list[RawLead] = []
        seen: set[str] = set()
        for el in data.get("elements", []):
            lead = element_to_lead(
                el,
                city=filters.city,
                state_code=state_code,
                source=self.name,
                source_prefix="osm-owner",
                extra_base={"owner_tagged": True},
            )
            if not lead:
                continue
            key = f"{lead.name.lower()}:{(lead.extra or {}).get('contact_name', '').lower()}"
            if key in seen:
                continue
            seen.add(key)
            leads.append(lead)
            if len(leads) >= limit:
                break
        return leads
