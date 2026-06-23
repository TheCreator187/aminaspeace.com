"""Extract owner/decision-maker contact signals from public website content."""

from __future__ import annotations

import json
import re
from typing import Any

from bs4 import BeautifulSoup

CONTACT_PAGE_PATHS = (
    "/contact",
    "/contact-us",
    "/about",
    "/about-us",
    "/team",
    "/our-team",
    "/leadership",
    "/management",
    "/staff",
    "/owners",
    "/meet-the-team",
    "/who-we-are",
)

OWNER_LINE_RE = re.compile(
    r"(?:"
    r"(?:owned|operated|founded|started|established)\s+by\s+"
    r"|(?:owner|founder|president|ceo|principal|proprietor)\s*[:\-–—]\s*"
    r")"
    r"([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})",
    re.I,
)

NAME_WITH_TITLE_RE = re.compile(
    r"([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s*[,–—\-]\s*"
    r"(owner|co-owner|founder|co-founder|president|ceo|principal|"
    r"managing partner|general manager|proprietor)",
    re.I,
)

TITLE_BEFORE_NAME_RE = re.compile(
    r"(owner|co-owner|founder|co-founder|president|ceo|principal|"
    r"managing partner|general manager|proprietor)\s*[:\-–—]\s*"
    r"([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})",
    re.I,
)

SMALL_BUSINESS_RE = re.compile(
    r"\b("
    r"family[- ]owned|locally owned|local business|small business|"
    r"mom[- ]and[- ]pop|independent|single location|boutique|"
    r"woman[- ]owned|minority[- ]owned|veteran[- ]owned|"
    r"husband and wife|locally operated"
    r")\b",
    re.I,
)

LARGE_BUSINESS_RE = re.compile(
    r"\b("
    r"fortune\s*500|nasdaq|nyse|publicly traded|investor relations|"
    r"corporate headquarters|nationwide locations|\d+\s+locations|"
    r"franchise opportunities|franchising|global leader|"
    r"multinational|enterprise[- ]scale|\d{3,}\+?\s+employees|"
    r"worldwide offices|nyse:|nasdaq:"
    r")\b",
    re.I,
)

NATIONAL_BRANDS = {
    "mcdonald", "starbucks", "walmart", "target", "home depot", "lowes",
    "costco", "subway", "dominos", "pizza hut", "burger king", "taco bell",
    "dunkin", "7-eleven", "cvs", "walgreens", "rite aid", "kroger",
    "safeway", "whole foods", "trader joe", "best buy", "apple store",
    "marriott", "hilton", "hyatt", "holiday inn", "fedex", "ups store",
}


def _clean_name(name: str) -> str | None:
    n = re.sub(r"\s+", " ", name.strip())
    if len(n) < 4 or len(n) > 48:
        return None
    parts = n.split()
    if len(parts) > 4:
        return None
    skip = {"the", "our", "your", "contact", "email", "phone", "business", "company", "team"}
    if any(p.lower() in skip for p in parts):
        return None
    if not all(p[0].isupper() for p in parts if p.isalpha()):
        return None
    return n


def _add_contact(
    contacts: list[dict[str, str]],
    seen: set[str],
    name: str | None,
    title: str | None = None,
    source: str = "website",
) -> None:
    if not name:
        return
    cleaned = _clean_name(name)
    if not cleaned:
        return
    key = cleaned.lower()
    if key in seen:
        return
    seen.add(key)
    entry: dict[str, str] = {"name": cleaned, "source": source}
    if title:
        entry["title"] = title.strip().title() if len(title) < 40 else title[:40]
    contacts.append(entry)


def _parse_ld_item(
    item: dict,
    contacts: list[dict[str, str]],
    seen: set[str],
    business_info: dict[str, Any],
) -> None:
    t = item.get("@type") or ""
    types = [x.lower() for x in (t if isinstance(t, list) else [t])]

    if any(x in types for x in ("localbusiness", "organization", "restaurant", "store", "corporation")):
        if item.get("description") and not business_info.get("description"):
            business_info["description"] = str(item["description"])[:500]
        if item.get("foundingDate") and not business_info.get("year_founded"):
            business_info["year_founded"] = str(item["foundingDate"])[:4]
        if item.get("numberOfEmployees") and not business_info.get("employee_hint"):
            emp = item["numberOfEmployees"]
            if isinstance(emp, dict):
                business_info["employee_hint"] = emp.get("value") or emp.get("minValue")
            else:
                business_info["employee_hint"] = emp

        cp = item.get("contactPoint")
        points = cp if isinstance(cp, list) else ([cp] if cp else [])
        for point in points:
            if not isinstance(point, dict):
                continue
            _add_contact(contacts, seen, point.get("name"), point.get("contactType") or point.get("jobTitle"), "json_ld")
            if point.get("email") and not business_info.get("contact_email"):
                business_info["contact_email"] = point["email"]
            if point.get("telephone") and not business_info.get("contact_phone"):
                business_info["contact_phone"] = point["telephone"]

        founder = item.get("founder")
        founders = founder if isinstance(founder, list) else ([founder] if founder else [])
        for f in founders:
            if isinstance(f, dict):
                _add_contact(contacts, seen, f.get("name"), "Founder", "json_ld")
            elif isinstance(f, str):
                _add_contact(contacts, seen, f, "Founder", "json_ld")

    if "person" in types:
        _add_contact(contacts, seen, item.get("name"), item.get("jobTitle") or item.get("role"), "json_ld")


def _extract_from_json_ld(soup: BeautifulSoup) -> tuple[list[dict[str, str]], dict[str, Any]]:
    contacts: list[dict[str, str]] = []
    seen: set[str] = set()
    business_info: dict[str, Any] = {}

    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
        except (json.JSONDecodeError, TypeError):
            continue
        items = data if isinstance(data, list) else [data]
        for item in items:
            if not isinstance(item, dict):
                continue
            _parse_ld_item(item, contacts, seen, business_info)
            graph = item.get("@graph")
            if isinstance(graph, list):
                for sub in graph:
                    if isinstance(sub, dict):
                        _parse_ld_item(sub, contacts, seen, business_info)
    return contacts, business_info


def _extract_from_text(text: str, contacts: list[dict[str, str]], seen: set[str]) -> None:
    for m in OWNER_LINE_RE.finditer(text):
        _add_contact(contacts, seen, m.group(1), None, "about_page")
    for m in NAME_WITH_TITLE_RE.finditer(text):
        _add_contact(contacts, seen, m.group(1), m.group(2), "about_page")
    for m in TITLE_BEFORE_NAME_RE.finditer(text):
        _add_contact(contacts, seen, m.group(2), m.group(1), "about_page")


def _extract_from_team_sections(soup: BeautifulSoup, contacts: list[dict[str, str]], seen: set[str]) -> None:
    for el in soup.select(
        "[class*='team'], [class*='staff'], [class*='leadership'], "
        "[class*='owner'], [id*='team'], [id*='staff']"
    )[:8]:
        block = el.get_text(" ", strip=True)
        if len(block) > 2000:
            continue
        for m in NAME_WITH_TITLE_RE.finditer(block):
            _add_contact(contacts, seen, m.group(1), m.group(2), "team_section")
        for m in TITLE_BEFORE_NAME_RE.finditer(block):
            _add_contact(contacts, seen, m.group(2), m.group(1), "team_section")


def extract_contacts_from_html(html: str, page_path: str = "") -> dict[str, Any]:
    soup = BeautifulSoup(html, "lxml")
    text = soup.get_text(" ", strip=True)

    contacts: list[dict[str, str]] = []
    seen: set[str] = set()
    ld_contacts, business_info = _extract_from_json_ld(soup)
    for c in ld_contacts:
        _add_contact(contacts, seen, c.get("name"), c.get("title"), c.get("source", "json_ld"))

    if any(p in page_path.lower() for p in ("about", "team", "contact", "leadership", "staff", "owner")):
        _extract_from_text(text[:12000], contacts, seen)
        _extract_from_team_sections(soup, contacts, seen)

    return {
        "contacts": contacts[:8],
        "business_info": business_info,
        "small_business_signals": list({m.group(0) for m in SMALL_BUSINESS_RE.finditer(text[:15000])})[:6],
        "large_business_signals": list({m.group(0) for m in LARGE_BUSINESS_RE.finditer(text[:15000])})[:6],
    }


def merge_contact_signals(signals: dict, page_result: dict) -> None:
    existing = signals.setdefault("contacts", [])
    seen = {c.get("name", "").lower() for c in existing if c.get("name")}
    for c in page_result.get("contacts") or []:
        name = c.get("name")
        if name and name.lower() not in seen:
            seen.add(name.lower())
            existing.append(c)
    signals["contacts"] = existing[:10]

    bi = signals.setdefault("business_info", {})
    for k, v in (page_result.get("business_info") or {}).items():
        if v and not bi.get(k):
            bi[k] = v

    for key in ("small_business_signals", "large_business_signals"):
        merged = list(signals.get(key) or [])
        for s in page_result.get(key) or []:
            if s not in merged:
                merged.append(s)
        signals[key] = merged[:8]

    contacts = signals.get("contacts") or []
    if contacts and not signals.get("contact_name"):
        primary = contacts[0]
        signals["contact_name"] = primary.get("name")
        if primary.get("title"):
            signals["contact_title"] = primary["title"]


def estimate_company_size(lead_extra: dict | None, enrichment: dict) -> dict[str, Any]:
    score = 50
    factors: list[str] = []
    tier = "unknown"

    band = (enrichment.get("employee_band") or "").lower()
    emp_hint = (enrichment.get("business_info") or {}).get("employee_hint")
    small_sigs = enrichment.get("small_business_signals") or []
    large_sigs = enrichment.get("large_business_signals") or []
    osm = enrichment.get("osm") or {}
    brand = (osm.get("brand") or enrichment.get("brand") or "").lower()
    name = (enrichment.get("json_ld_name") or "").lower()

    if band in ("1-10", "11-50"):
        score += 30
        tier = "small"
        factors.append(f"employee band {band} (ideal target)")
    elif band == "51-200":
        score += 10
        tier = "medium"
        factors.append("mid-size employee band (51-200)")
    elif band in ("201-500", "500+"):
        score -= 25
        tier = "large"
        factors.append(f"large employee band {band} (lower priority)")

    if emp_hint:
        try:
            n = int(str(emp_hint).replace(",", ""))
            if n <= 10:
                score += 25
                tier = "small"
                factors.append(f"~{n} employees (micro/small)")
            elif n <= 50:
                score += 20
                tier = "small"
                factors.append(f"~{n} employees (small business)")
            elif n <= 200:
                score += 5
                tier = tier if tier != "unknown" else "medium"
                factors.append(f"~{n} employees (mid-size)")
            else:
                score -= 20
                tier = "large"
                factors.append(f"~{n} employees (enterprise signal)")
        except (ValueError, TypeError):
            pass

    if small_sigs:
        score += min(len(small_sigs) * 8, 24)
        tier = "small" if tier == "unknown" else tier
        factors.append(f"local/small-business language ({', '.join(small_sigs[:2])})")

    if large_sigs:
        score -= min(len(large_sigs) * 10, 30)
        tier = "large"
        factors.append(f"enterprise/chain signals ({', '.join(large_sigs[:2])})")

    for nb in NATIONAL_BRANDS:
        if nb in brand or nb in name:
            score -= 35
            tier = "large"
            factors.append(f"national brand detected ({nb})")
            break

    if osm.get("brand") and not small_sigs:
        score -= 8
        factors.append("franchise/brand tag on map data")

    if enrichment.get("contact_name") and tier in ("unknown", "small"):
        score += 5
        factors.append("owner/decision-maker name found")

    score = max(0, min(100, score))
    if score >= 65:
        tier = tier if tier != "unknown" else "small"
    elif score <= 35:
        tier = "large" if tier == "unknown" else tier

    return {
        "company_size_tier": tier,
        "company_size_score": score,
        "company_size_factors": factors,
        "is_small_business_target": tier == "small" and score >= 55,
    }
