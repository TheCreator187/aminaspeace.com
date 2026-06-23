"""Nominatim geocoding for US city searches (public OSM data)."""

from __future__ import annotations

import httpx

from app.core.compliance import rate_limiter
from app.core.config import settings

NOMINATIM = "https://nominatim.openstreetmap.org/search"


async def geocode_city(city: str, state: str | None, country: str = "US") -> dict | None:
    q = f"{city}, {state}" if state else city
    if country:
        q += f", {country}"
    await rate_limiter.wait(NOMINATIM)
    async with httpx.AsyncClient(timeout=20.0) as client:
        r = await client.get(
            NOMINATIM,
            params={"q": q, "format": "json", "limit": 1, "countrycodes": "us"},
            headers={"User-Agent": settings.scraper_user_agent},
        )
        r.raise_for_status()
        rows = r.json()
    if not rows:
        return None
    hit = rows[0]
    return {
        "lat": float(hit["lat"]),
        "lon": float(hit["lon"]),
        "display_name": hit.get("display_name", q),
        "city": city,
        "state": state,
    }
