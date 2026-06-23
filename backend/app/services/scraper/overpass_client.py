"""Shared Overpass HTTP client with endpoint failover."""

from __future__ import annotations

import asyncio

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.compliance import rate_limiter
from app.core.config import settings

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.openstreetmap.ru/api/interpreter",
]


@retry(stop=stop_after_attempt(3), wait=wait_exponential(min=3, max=45))
async def overpass_query(query: str) -> dict:
    """Run an Overpass QL query; tries endpoints sequentially to avoid parallel overload."""
    last_err: Exception | None = None
    for url in OVERPASS_ENDPOINTS:
        try:
            await rate_limiter.wait(url)
            async with httpx.AsyncClient(timeout=120.0) as client:
                r = await client.post(
                    url,
                    data={"data": query},
                    headers={"User-Agent": settings.scraper_user_agent},
                )
                if r.status_code == 429:
                    await asyncio.sleep(8)
                    r.raise_for_status()
                r.raise_for_status()
                data = r.json()
                if data.get("elements"):
                    return data
                last_err = RuntimeError(f"{url} returned 0 elements")
        except Exception as exc:
            last_err = exc
            await asyncio.sleep(2)
            continue
    if last_err:
        raise last_err
    return {"elements": []}


def build_city_commercial_query(*, lat: float, lon: float, radius_m: int, limit: int) -> str:
    from app.services.scraper.commercial_tags import build_commercial_selectors

    parts = build_commercial_selectors(lat, lon, radius_m)
    union = "\n  ".join(parts)
    return f"[out:json][timeout:120];({union});out center {limit};"
