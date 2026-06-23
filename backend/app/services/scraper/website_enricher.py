"""Enrich leads from publicly published company websites (robots-aware)."""

from __future__ import annotations

import json
import re
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from app.core.compliance import is_public_business_email, rate_limiter, robots_checker
from app.core.config import settings
from app.services.loan_catalog import detect_loan_types, paths_for_product
from app.services.loan_intercept import compute_intercept_score, merge_intercept_into_signals
from app.services.scraper.domain_crawler import crawl_domain_contacts
from app.services.scraper.base import RawLead
from app.services.scraper.contact_extractor import extract_contacts_from_html, merge_contact_signals

ECOMMERCE_SIGNALS = re.compile(
    r"shop|cart|checkout|woocommerce|shopify|stripe\.com|buy now",
    re.I,
)
TECH_SIGNALS = {
    "shopify": "shopify",
    "woocommerce": "woocommerce",
    "squarespace": "squarespace",
    "wix": "wix",
    "wordpress": "wordpress",
    "react": "react",
    "next.js": "nextjs",
}
FINANCING_SCAN = re.compile(
    r"\b(working capital|line of credit|business loan|sba(?:\s+loan)?|"
    r"equipment financing|merchant cash advance|invoice factoring|"
    r"commercial mortgage|bridge loan|refinance|expansion capital|"
    r"term loan|revolving credit|asset-based lending|purchase order financing|"
    r"accounts receivable|cash flow financing|startup funding|growth capital)\b",
    re.I,
)
LOAN_INTENT_SCAN = re.compile(
    r"\b(apply for (?:a )?(?:loan|financing|funding|credit)|"
    r"get funded|seeking funding|need funding|looking for (?:a )?loan|"
    r"business loan application|loan application|financing application|"
    r"pre-qualify|prequalify|pre-approval|get pre-approved|"
    r"request (?:a )?(?:quote|financing)|apply now|start your application|"
    r"submit (?:your )?application|funding request|capital request|"
    r"equipment lease apply|lease application|"
    r"sba (?:7\s*\(\s*a\s*\)|504|express|microloan)|"
    r"merchant cash advance apply|mca application)\b",
    re.I,
)
LOAN_FORM_SIGNALS = re.compile(
    r"<form[^>]*(?:loan|financ|fund|capital|credit|apply|sba|mca)",
    re.I,
)
LOAN_INTENT_PATHS = (
    "/apply",
    "/apply-now",
    "/application",
    "/financing",
    "/business-financing",
    "/get-funded",
    "/get-funding",
    "/funding",
    "/loans",
    "/business-loans",
    "/sba-loan",
    "/sba-loans",
    "/equipment-financing",
    "/equipment-lease",
    "/working-capital",
    "/merchant-cash-advance",
    "/pre-qualify",
    "/prequalify",
    "/capital",
    "/request-funding",
)
SUBPAGE_PATHS = (
    "/contact", "/contact-us", "/about", "/about-us",
    "/team", "/our-team", "/leadership", "/staff", "/owners", "/meet-the-team",
)
PHONE_RE = re.compile(
    r"(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}"
    r"|\+\d{1,3}[-.\s]?\d{2,4}[-.\s]?\d{3,4}[-.\s]?\d{3,4}"
)
EMAIL_RE = re.compile(
    r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}",
)
SOCIAL_PATTERNS = {
    "linkedin": re.compile(r"https?://(?:[\w.]+)?linkedin\.com/[\w\-/]+", re.I),
    "facebook": re.compile(r"https?://(?:[\w.]+)?facebook\.com/[\w.\-/]+", re.I),
    "instagram": re.compile(r"https?://(?:[\w.]+)?instagram\.com/[\w.\-/]+", re.I),
    "twitter": re.compile(r"https?://(?:[\w.]+)?(?:twitter|x)\.com/[\w.\-/]+", re.I),
    "youtube": re.compile(r"https?://(?:[\w.]+)?youtube\.com/[\w.\-/]+", re.I),
}


def _same_domain(base: str, other: str) -> bool:
    try:
        b = urlparse(base if "://" in base else f"https://{base}")
        o = urlparse(other)
        return (o.netloc or b.netloc).lower().removeprefix("www.") == b.netloc.lower().removeprefix("www.")
    except Exception:
        return False


def _extract_json_ld(soup: BeautifulSoup) -> dict:
    out: dict = {}
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
        except (json.JSONDecodeError, TypeError):
            continue
        items = data if isinstance(data, list) else [data]
        for item in items:
            if not isinstance(item, dict):
                continue
            t = item.get("@type") or ""
            types = t if isinstance(t, list) else [t]
            if not any(x in ("LocalBusiness", "Organization", "Restaurant", "Store") for x in types):
                continue
            out["json_ld_name"] = item.get("name") or out.get("json_ld_name")
            out["json_ld_telephone"] = item.get("telephone") or out.get("json_ld_telephone")
            out["json_ld_email"] = item.get("email") or out.get("json_ld_email")
            addr = item.get("address")
            if isinstance(addr, dict):
                out["json_ld_street"] = addr.get("streetAddress")
                out["json_ld_city"] = addr.get("addressLocality")
                out["json_ld_state"] = addr.get("addressRegion")
                out["json_ld_postcode"] = addr.get("postalCode")
    return out


def _meta(soup: BeautifulSoup) -> dict:
    title = soup.title.string.strip() if soup.title and soup.title.string else None
    desc_tag = soup.find("meta", attrs={"name": re.compile(r"^description$", re.I)})
    desc = (desc_tag.get("content") or "").strip() if desc_tag else None
    og_site = soup.find("meta", property="og:site_name")
    site_name = (og_site.get("content") or "").strip() if og_site else None
    return {"meta_title": title, "meta_description": desc, "og_site_name": site_name}


def _social_from_html(html: str) -> dict[str, str | None]:
    found: dict[str, str | None] = {k: None for k in SOCIAL_PATTERNS}
    for key, pat in SOCIAL_PATTERNS.items():
        m = pat.search(html)
        if m:
            found[key] = m.group(0).split("?")[0].rstrip("/")
    return found


def _financing_keywords(text: str) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for m in FINANCING_SCAN.finditer(text):
        k = m.group(0).lower()
        if k not in seen:
            seen.add(k)
            out.append(m.group(0))
    return out[:15]


def _loan_intent_phrases(text: str) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for m in LOAN_INTENT_SCAN.finditer(text):
        k = m.group(0).lower()
        if k not in seen:
            seen.add(k)
            out.append(m.group(0))
    return out[:12]


def _discover_contact(soup: BeautifulSoup, text: str, lead: RawLead, json_ld: dict | None = None) -> dict:
    out: dict = {}
    if not lead.email and json_ld and json_ld.get("json_ld_email"):
        em = json_ld["json_ld_email"]
        if is_public_business_email(em):
            out["discovered_email"] = em
    if not lead.email and "discovered_email" not in out:
        for a in soup.select('a[href^="mailto:"]')[:8]:
            href = a.get("href", "")
            em = href.replace("mailto:", "").split("?")[0].strip()
            if is_public_business_email(em):
                out["discovered_email"] = em
                break
        if "discovered_email" not in out:
            for m in EMAIL_RE.finditer(text):
                em = m.group(0)
                if is_public_business_email(em):
                    out["discovered_email"] = em
                    break
    if not lead.phone:
        m = PHONE_RE.search(text)
        if m:
            out["discovered_phone"] = m.group(0).strip()
    return out


def compute_loan_intent_score(signals: dict) -> tuple[int, list[str]]:
    """Score 0-100 from public website signals indicating loan-seeking intent."""
    score = 0
    applicant_signals: list[str] = []

    intent_phrases = signals.get("loan_intent_phrases") or []
    if intent_phrases:
        pts = min(len(intent_phrases) * 12, 36)
        score += pts
        applicant_signals.append(f"Loan intent language ({len(intent_phrases)} phrases)")

    financing = signals.get("financing_keywords") or []
    if financing:
        pts = min(len(financing) * 5, 20)
        score += pts
        applicant_signals.append(f"Financing keywords ({len(financing)})")

    intent_paths = signals.get("loan_intent_paths_found") or []
    if intent_paths:
        pts = min(len(intent_paths) * 15, 30)
        score += pts
        applicant_signals.append(f"Public financing pages ({', '.join(intent_paths[:3])})")

    if signals.get("has_loan_form"):
        score += 20
        applicant_signals.append("Loan/financing form detected on public page")

    apply_links = signals.get("apply_link_count") or 0
    if apply_links:
        score += min(apply_links * 8, 16)
        applicant_signals.append(f"Apply/funding links ({apply_links})")

    return min(score, 100), applicant_signals


async def _fetch_page(url: str, client: httpx.AsyncClient) -> tuple[str | None, int | None, str | None]:
    if not await robots_checker.allowed(url, client):
        return None, None, "robots"
    await rate_limiter.wait(url)
    try:
        r = await client.get(
            url,
            headers={"User-Agent": settings.scraper_user_agent},
            timeout=15.0,
            follow_redirects=True,
        )
        if r.status_code >= 400:
            return None, r.status_code, None
        return r.text[:500_000], r.status_code, None
    except Exception as e:
        return None, None, str(e)[:200]


def _merge_page_signals(signals: dict, html: str, soup: BeautifulSoup, lead: RawLead, page_path: str = "") -> None:
    text = soup.get_text(" ", strip=True)
    signals.setdefault("page_text_parts", []).append(text)
    lower = html.lower()
    for needle, label in TECH_SIGNALS.items():
        if needle in lower and label not in signals["tech_stack"]:
            signals["tech_stack"].append(label)
    if ECOMMERCE_SIGNALS.search(html):
        signals["has_ecommerce"] = True
    for kw in _financing_keywords(text):
        if kw not in signals["financing_keywords"]:
            signals["financing_keywords"].append(kw)
    for phrase in _loan_intent_phrases(text):
        if phrase not in signals["loan_intent_phrases"]:
            signals["loan_intent_phrases"].append(phrase)
    if LOAN_FORM_SIGNALS.search(html):
        signals["has_loan_form"] = True
    apply_count = len(re.findall(r'href=["\'][^"\']*(?:apply|financ|fund|pre-qual|prequal)[^"\']*["\']', html, re.I))
    signals["apply_link_count"] = signals.get("apply_link_count", 0) + apply_count
    if page_path and any(p.strip("/") in page_path.lower() for p in LOAN_INTENT_PATHS):
        path_label = page_path.rstrip("/").split("/")[-1] or page_path
        if path_label not in signals["loan_intent_paths_found"]:
            signals["loan_intent_paths_found"].append(path_label)
    social = _social_from_html(html)
    for k, v in social.items():
        if v and not signals["social_links"].get(k):
            signals["social_links"][k] = v
    contact = _discover_contact(soup, text, lead, signals)
    signals.update({k: v for k, v in contact.items() if k not in signals})
    merge_contact_signals(signals, extract_contacts_from_html(html, page_path))


async def enrich_from_website(
    lead: RawLead,
    client: httpx.AsyncClient,
    product: str = "sba",
    deep_web_scan: bool = True,
) -> dict:
    if not lead.website:
        return {}
    base_url = lead.website if lead.website.startswith("http") else f"https://{lead.website}"

    html, status, err = await _fetch_page(base_url, client)
    if err == "robots":
        return {"enrichment_blocked": "robots.txt disallows fetch"}
    if err and not html:
        return {"fetch_error": err}
    if status and status >= 400 and not html:
        return {"http_status": status}

    signals: dict = {
        "has_ecommerce": False,
        "has_loan_form": False,
        "tech_stack": [],
        "financing_keywords": [],
        "loan_intent_phrases": [],
        "loan_intent_paths_found": [],
        "apply_link_count": 0,
        "social_links": {},
        "page_text_parts": [],
        "pages_fetched": [base_url],
    }

    if not html:
        return signals

    soup = BeautifulSoup(html, "lxml")
    signals.update(_meta(soup))
    signals.update(_extract_json_ld(soup))
    signals["social_links"].update(_social_from_html(html))
    _merge_page_signals(signals, html, soup, lead, urlparse(base_url).path)

    sub_fetched = 0
    crawl_paths = paths_for_product(product, broad=True)
    max_sub = settings.scraper_max_subpages
    for path in crawl_paths:
        if sub_fetched >= max_sub:
            break
        sub_url = urljoin(base_url.rstrip("/") + "/", path.lstrip("/"))
        if sub_url in signals["pages_fetched"]:
            continue
        if not _same_domain(base_url, sub_url):
            continue
        sub_html, sub_status, sub_err = await _fetch_page(sub_url, client)
        if sub_err == "robots" or not sub_html:
            continue
        sub_fetched += 1
        signals["pages_fetched"].append(sub_url)
        sub_soup = BeautifulSoup(sub_html, "lxml")
        _merge_page_signals(signals, sub_html, sub_soup, lead, path)

    combined = " ".join(signals.pop("page_text_parts", []))
    signals["page_text_sample"] = combined[:8000]
    merge_intercept_into_signals(signals, combined)
    loan_types = detect_loan_types(combined, signals.get("loan_intent_paths_found") or [])
    if loan_types:
        signals["loan_types_detected"] = loan_types
    if deep_web_scan and base_url:
        async def _fetch(u: str):
            h, st, er = await _fetch_page(u, client)
            return h, er
        crawl = await crawl_domain_contacts(
            base_url,
            _fetch,
            max_pages=settings.scraper_domain_crawl_max_pages,
        )
        for k, v in crawl.items():
            if k == "discovered_email" and v and not lead.email:
                signals["discovered_email"] = v
            elif k == "discovered_phone" and v and not signals.get("discovered_phone"):
                signals["discovered_phone"] = v
            else:
                signals[k] = v
    score, applicant_signals, tier = compute_intercept_score(signals, product=product)
    signals["loan_intent_score"] = score
    signals["intercept_tier"] = tier
    signals["applicant_signals"] = applicant_signals
    signals["is_loan_seeker"] = score >= 28
    if status:
        signals["http_status"] = status
    return signals
