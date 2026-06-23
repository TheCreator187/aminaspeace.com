"""Shallow same-domain crawl for public contact emails (robots-aware, capped)."""

from __future__ import annotations

import re
from collections import deque
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup

from app.core.compliance import is_public_business_email

# Skip non-HTML assets (adapted from Lead-Scraper extension list, trimmed)
SKIP_EXTENSIONS = (
    ".jpg", ".jpeg", ".png", ".gif", ".svg", ".webp", ".pdf", ".zip", ".mp4",
    ".mp3", ".css", ".js", ".woff", ".woff2", ".ico", ".xml", ".json", ".csv",
)

JUNK_EMAIL_SUBSTR = (
    "example.com", "email@yourdomain", "noreply", "no-reply", "sentry.io",
    "wixpress", "squarespace", "lodash", "webpack",
)

EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")


def _same_host(base_netloc: str, url: str) -> bool:
    try:
        return urlsplit(url).netloc.lower().removeprefix("www.") == base_netloc.lower().removeprefix("www.")
    except Exception:
        return False


def _skip_url(url: str) -> bool:
    path = urlsplit(url).path.lower()
    return any(path.endswith(ext) or f"{ext}/" in path for ext in SKIP_EXTENSIONS)


def _clean_email(raw: str) -> str | None:
    em = raw.strip().split("?")[0]
    if not is_public_business_email(em):
        return None
    low = em.lower()
    if any(j in low for j in JUNK_EMAIL_SUBSTR):
        return None
    if low.endswith((".png", ".jpg", ".jpeg", ".gif", ".webp")):
        return None
    return em


async def crawl_domain_contacts(
    base_url: str,
    fetch_page,
    *,
    max_pages: int = 10,
    max_links_per_page: int = 40,
) -> dict:
    """
    BFS same-domain pages. fetch_page(url) -> (html|None, err|None).
    Returns discovered_email, discovered_phone, pages_crawled, crawl_emails[].
    """
    base_url = base_url if "://" in base_url else f"https://{base_url}"
    netloc = urlsplit(base_url).netloc
    queue: deque[str] = deque([base_url])
    seen: set[str] = set()
    emails: list[str] = []
    phone: str | None = None
    pages = 0

    while queue and pages < max_pages:
        url = queue.popleft()
        if url in seen or _skip_url(url):
            continue
        seen.add(url)
        html, err = await fetch_page(url)
        if err or not html:
            continue
        pages += 1

        for em in EMAIL_RE.findall(html):
            cleaned = _clean_email(em)
            if cleaned and cleaned not in emails:
                emails.append(cleaned)

        try:
            soup = BeautifulSoup(html, "lxml")
            for a in soup.select('a[href^="mailto:"]')[:12]:
                href = a.get("href", "")
                cleaned = _clean_email(href.replace("mailto:", ""))
                if cleaned and cleaned not in emails:
                    emails.append(cleaned)
            if not phone:
                text = soup.get_text(" ", strip=True)
                pm = re.search(
                    r"(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}",
                    text,
                )
                if pm:
                    phone = pm.group(0).strip()
        except Exception:
            pass

        link_count = 0
        for href in re.findall(r'href=["\']([^"\']+)["\']', html, re.I):
            if link_count >= max_links_per_page:
                break
            full = urljoin(url, href.split("#")[0])
            if _skip_url(full) or not _same_host(netloc, full):
                continue
            if full not in seen and full not in queue:
                queue.append(full)
                link_count += 1

    out: dict = {
        "domain_crawl_pages": pages,
        "crawl_emails_found": emails[:5],
    }
    if emails:
        out["discovered_email"] = emails[0]
    if phone:
        out["discovered_phone"] = phone
    return out
