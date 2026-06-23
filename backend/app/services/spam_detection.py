"""Heuristics for bot/spam loan form submissions."""

from __future__ import annotations

import html
import re
from typing import Any

URL_IN_TEXT = re.compile(r"https?://|www\.|\b[a-z0-9-]+\.(org|com|net|xyz|click|top|ru|su|info|biz)\b", re.I)
SCAM_PATTERN = re.compile(r"BALANCE|USD\s*[⇒=>]|graph\.org|crypto|bitcoin|telegram", re.I)
EMOJI_PATTERN = re.compile(r"[\U0001F300-\U0001FAFF\U00002600-\U000027BF]")
HEADLESS_UA = re.compile(r"headless|phantomjs|selenium|puppeteer|playwright|curl/|python-requests|scrapy", re.I)
RANDOM_SLUG = re.compile(r"^[a-z0-9]{4,12}$", re.I)

DISPOSABLE_EMAIL_DOMAINS = {
    "wshu.net",
    "mailinator.com",
    "guerrillamail.com",
    "tempmail.com",
    "yopmail.com",
    "10minutemail.com",
    "throwaway.email",
    "getnada.com",
    "sharklasers.com",
}


def clean_submission_text(value: Any) -> str:
    if value is None:
        return ""
    text = html.unescape(str(value).strip())
    return re.sub(r"\s+", " ", text)


def _email_domain(email: str) -> str:
    parts = email.rsplit("@", 1)
    return parts[-1].lower() if len(parts) == 2 else ""


def spam_reasons(raw: dict, row: dict) -> list[str]:
    reasons: list[str] = []

    for field in ("first_name", "last_name", "business_name", "message"):
        val = clean_submission_text(raw.get(field))
        if not val:
            continue
        if URL_IN_TEXT.search(val):
            reasons.append(f"url_in_{field}")
        if SCAM_PATTERN.search(val):
            reasons.append(f"scam_pattern_in_{field}")
        if EMOJI_PATTERN.search(val):
            reasons.append(f"emoji_in_{field}")

    contact = clean_submission_text(row.get("contact_name"))
    business = clean_submission_text(row.get("business_name"))
    if URL_IN_TEXT.search(contact) or SCAM_PATTERN.search(contact) or EMOJI_PATTERN.search(contact):
        reasons.append("spam_contact_name")
    if business and RANDOM_SLUG.fullmatch(business) and len(business) <= 8:
        reasons.append("random_business_slug")

    email = str(row.get("email") or "").lower()
    domain = _email_domain(email)
    if domain in DISPOSABLE_EMAIL_DOMAINS:
        reasons.append("disposable_email")

    ua = str(raw.get("user_agent") or "")
    if HEADLESS_UA.search(ua):
        reasons.append("headless_user_agent")

    phone_digits = re.sub(r"\D", "", str(row.get("phone") or ""))
    if phone_digits and (len(phone_digits) < 10 or len(phone_digits) > 11):
        reasons.append("invalid_phone_length")

    # High-confidence combos
    if "headless_user_agent" in reasons and "disposable_email" in reasons:
        reasons.append("bot_combo")

    return sorted(set(reasons))


def is_spam_submission(raw: dict, row: dict) -> tuple[bool, list[str]]:
    reasons = spam_reasons(raw, row)
    high_confidence = {
        "spam_contact_name",
        "bot_combo",
        "disposable_email",
        "headless_user_agent",
    }
    if any(r.startswith("url_in_") or r.startswith("scam_pattern_in_") for r in reasons):
        return True, reasons
    if any(r in high_confidence for r in reasons):
        return True, reasons
    if len(reasons) >= 2:
        return True, reasons
    return False, reasons


def spam_note(reasons: list[str]) -> str:
    return f"Auto-flagged spam: {', '.join(reasons)}"
