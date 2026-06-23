"""
Optional Playwright adapter for JS-rendered public directory pages.

Enable only for sources that permit automated access in their ToS and robots.txt.
Requires: playwright install chromium
"""

from __future__ import annotations

import httpx

from app.core.compliance import robots_checker, rate_limiter
from app.core.config import settings
from app.services.scraper.base import BaseAdapter, RawLead, SearchFilters


class PlaywrightDirectoryAdapter(BaseAdapter):
    """
    Template for dynamic sites. Disabled by default — implement per-source with legal review.
    """

    name = "playwright_directory"
    enabled = False

    async def search(self, filters: SearchFilters) -> list[RawLead]:
        if not self.enabled:
            return []
        # Example skeleton — do not point at arbitrary sites without permission
        return []


async def fetch_rendered_html(url: str) -> str | None:
    if not await robots_checker.allowed(url, httpx.AsyncClient()):
        return None
    await rate_limiter.wait(url)
    try:
        from playwright.async_api import async_playwright
    except ImportError:
        return None
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(user_agent=settings.scraper_user_agent)
        await page.goto(url, wait_until="domcontentloaded", timeout=30000)
        html = await page.content()
        await browser.close()
        return html
