"""Compliance: robots.txt, rate limits, blocked PII fields."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import httpx

from app.core.config import settings

BLOCKED_FIELD_PATTERNS = [
    re.compile(r"ssn|social.?security", re.I),
    re.compile(r"date.?of.?birth|dob", re.I),
    re.compile(r"bank.?account|routing", re.I),
    re.compile(r"credit.?score|fico", re.I),
    re.compile(r"annual.?income", re.I),
]


@dataclass
class RateLimiter:
    min_interval: float = 1.0 / max(settings.scraper_requests_per_second, 0.1)
    _last: dict[str, float] = field(default_factory=dict)

    async def wait(self, url: str) -> None:
        import asyncio

        host = urlparse(url).netloc or "default"
        now = time.monotonic()
        last = self._last.get(host, 0.0)
        delta = now - last
        if delta < self.min_interval:
            await asyncio.sleep(self.min_interval - delta)
        self._last[host] = time.monotonic()


rate_limiter = RateLimiter()


class RobotsChecker:
    def __init__(self) -> None:
        self._cache: dict[str, RobotFileParser | None] = {}

    async def allowed(self, url: str, client: httpx.AsyncClient) -> bool:
        if not settings.scraper_respect_robots:
            return True
        parsed = urlparse(url)
        if not parsed.scheme or not parsed.netloc:
            return False
        base = f"{parsed.scheme}://{parsed.netloc}"
        if base not in self._cache:
            rp = RobotFileParser()
            robots_url = f"{base}/robots.txt"
            try:
                await rate_limiter.wait(robots_url)
                r = await client.get(
                    robots_url,
                    headers={"User-Agent": settings.scraper_user_agent},
                    timeout=10.0,
                )
                if r.status_code == 200:
                    rp.parse(r.text.splitlines())
                    self._cache[base] = rp
                else:
                    self._cache[base] = None
            except Exception:
                self._cache[base] = None
        rp = self._cache[base]
        if rp is None:
            return True
        return rp.can_fetch(settings.scraper_user_agent, url)


robots_checker = RobotsChecker()


def sanitize_record(data: dict) -> dict:
    clean = {}
    for k, v in data.items():
        if any(p.search(k) for p in BLOCKED_FIELD_PATTERNS):
            continue
        if isinstance(v, str) and any(p.search(v) for p in BLOCKED_FIELD_PATTERNS):
            continue
        clean[k] = v
    return clean


def is_public_business_email(email: str | None) -> bool:
    if not email:
        return False
    e = email.strip().lower()
    return "@" in e and not any(x in e for x in ("noreply", "no-reply", "donotreply"))
