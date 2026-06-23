"""Fetch public HTML for client-side enrichment (server I/O only, no parsing)."""

from __future__ import annotations

from urllib.parse import urljoin, urlparse

import httpx

from app.services.scraper.base import RawLead
from app.services.loan_catalog import paths_for_product
from app.services.scraper.website_enricher import _fetch_page, _same_domain



async def fetch_page_snapshots(
    lead: RawLead,
    client: httpx.AsyncClient,
    max_subpages: int = 8,
    product: str = "sba",
    deep_web_scan: bool = False,
) -> list[dict]:
    """Return raw HTML snapshots for the browser to parse on the user's CPU/GPU."""
    if not lead.website:
        return []
    base_url = lead.website if lead.website.startswith("http") else f"https://{lead.website}"
    out: list[dict] = []

    html, status, err = await _fetch_page(base_url, client)
    if err == "robots":
        return [{"url": base_url, "blocked": "robots.txt"}]
    if html:
        out.append({"url": base_url, "path": urlparse(base_url).path or "/", "html": html, "status": status})
    elif err:
        return [{"url": base_url, "error": err}]

    sub_fetched = 0
    path_broad = deep_web_scan
    for path in paths_for_product(product, broad=path_broad):
        if sub_fetched >= max_subpages:
            break
        sub_url = urljoin(base_url.rstrip("/") + "/", path.lstrip("/"))
        if any(s.get("url") == sub_url for s in out):
            continue
        if not _same_domain(base_url, sub_url):
            continue
        sub_html, sub_status, sub_err = await _fetch_page(sub_url, client)
        if sub_err == "robots" or not sub_html:
            continue
        sub_fetched += 1
        out.append({"url": sub_url, "path": path, "html": sub_html, "status": sub_status})

    if deep_web_scan and html:
        from app.core.config import settings
        from app.services.scraper.domain_crawler import crawl_domain_contacts

        async def _fetch(u: str):
            h, _st, er = await _fetch_page(u, client)
            return h, er

        crawl = await crawl_domain_contacts(
            base_url,
            _fetch,
            max_pages=min(settings.scraper_domain_crawl_max_pages, 10),
        )
        if crawl:
            meta = {
                "domain_crawl": {
                    k: v
                    for k, v in crawl.items()
                    if k in (
                        "discovered_email",
                        "discovered_phone",
                        "crawl_emails",
                        "pages_crawled",
                    )
                }
            }
            out.append({"url": base_url, "path": "/_crawl", "html": "", **meta})
    return out
