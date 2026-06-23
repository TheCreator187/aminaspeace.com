"""SEC EDGAR public company lookup."""

from __future__ import annotations

import re
from typing import Any

import httpx

from app.core.compliance import rate_limiter
from app.core.config import settings

SEC_HEADERS = {"User-Agent": settings.scraper_user_agent, "Accept": "application/json"}
TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"
EFTS_SEARCH = "https://efts.sec.gov/LATEST/search-index"
_ticker_cache: dict[str, dict] | None = None


async def _load_tickers(client: httpx.AsyncClient) -> dict[str, dict]:
    global _ticker_cache
    if _ticker_cache is not None:
        return _ticker_cache
    await rate_limiter.wait("sec.gov")
    try:
        r = await client.get(TICKERS_URL, headers=SEC_HEADERS, timeout=20.0)
        _ticker_cache = {} if r.status_code >= 400 else {e.get("title", "").lower(): e for e in r.json().values()}
    except Exception:
        _ticker_cache = {}
    return _ticker_cache


async def lookup_public_company(company_name: str, client: httpx.AsyncClient) -> dict[str, Any]:
    if not company_name or len(company_name) < 3:
        return {}
    tickers = await _load_tickers(client)
    nl = company_name.lower()
    match = next((e for t, e in tickers.items() if nl in t or t in nl), None)
    if match:
        cik = str(match.get("cik_str", "")).zfill(10)
        return {"sec_match": True, "cik": cik, "ticker": match.get("ticker"), "company_name": match.get("title"), "is_public_company": True, "edgar_url": f"https://data.sec.gov/submissions/CIK{cik}.json", "source": "sec_edgar"}
    return {"sec_match": False}
