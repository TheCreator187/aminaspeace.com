"""Detect prospects actively seeking funding or carrying loans (public web signals only)."""

from __future__ import annotations

import re

from app.services.loan_catalog import product_fit_bonus

# Active shopping / application in progress
ACTIVE_APPLICATION = re.compile(
    r"\b("
    r"apply (?:now|today|online)|start (?:your )?application|submit (?:your )?application|"
    r"loan application|financing application|get (?:pre-)?approved|pre-qualify|prequalify|"
    r"get funded|request funding|funding request|check (?:your )?rate|instant quote|"
    r"application (?:status|portal|pending|submitted)|complete your application"
    r")\b",
    re.I,
)

# Likely working with or applied through another lender
COMPETITOR_CONTEXT = re.compile(
    r"\b("
    r"funded by|financed (?:through|with|by)|working with|partnered with|loan from|"
    r"approved by|pre-approved by|powered by|capital from|financing from|"
    r"our lender|your lender|existing lender|current lender"
    r")\b",
    re.I,
)

# Existing or recent loan obligations (refi / payoff / ongoing)
CURRENT_LOAN = re.compile(
    r"\b("
    r"refinance|refinancing|pay off (?:your )?loan|loan payoff|payoff amount|"
    r"outstanding (?:loan|balance|debt)|remaining balance|monthly payment|"
    r"existing loan|current loan|active loan|loan maturity|maturity date|"
    r"paid in full|loan paid off|renew (?:my )?loan|re-borrow|second position|"
    r"merchant cash advance balance|mca balance|sba loan balance"
    r")\b",
    re.I,
)

# Win-away / rate-shopping language
SWITCH_INTENT = re.compile(
    r"\b("
    r"better rates?|lower (?:apr|rate|payment)|compare lenders?|switch (?:lender|provider)|"
    r"beat (?:their|your|competitor) rate|win your business|switching lenders|"
    r"transfer your loan|move your financing"
    r")\b",
    re.I,
)

KNOWN_LENDERS = re.compile(
    r"\b("
    r"kabbage|ondeck|bluevine|fundbox|lendio|fundera|smartbiz|credibly|"
    r"paypal working capital|square capital|stripe capital|shopify capital|"
    r"quickbooks capital|sba\.gov|wells fargo business|chase business loans|"
    r"bank of america business|biz2credit|national funding|forward financing"
    r")\b",
    re.I,
)


def _unique_matches(pattern: re.Pattern[str], text: str, cap: int = 12) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for m in pattern.finditer(text):
        key = m.group(0).lower()
        if key not in seen:
            seen.add(key)
            out.append(m.group(0))
            if len(out) >= cap:
                break
    return out


def scan_intercept_text(text: str) -> dict:
    """Extract intercept-oriented phrases from visible page text."""
    if not text:
        return {
            "active_application_phrases": [],
            "competitor_lender_mentions": [],
            "current_loan_phrases": [],
            "switch_intent_phrases": [],
            "lender_brands_mentioned": [],
        }
    return {
        "active_application_phrases": _unique_matches(ACTIVE_APPLICATION, text, 10),
        "competitor_lender_mentions": _unique_matches(COMPETITOR_CONTEXT, text, 8),
        "current_loan_phrases": _unique_matches(CURRENT_LOAN, text, 10),
        "switch_intent_phrases": _unique_matches(SWITCH_INTENT, text, 8),
        "lender_brands_mentioned": _unique_matches(KNOWN_LENDERS, text, 8),
    }


def merge_intercept_into_signals(signals: dict, text: str) -> None:
    """Merge intercept scan into enrichment signals dict (in place)."""
    found = scan_intercept_text(text)
    for key, values in found.items():
        if not values:
            continue
        existing = list(signals.get(key) or [])
        for v in values:
            if v not in existing:
                existing.append(v)
        signals[key] = existing[:12]

    # Legacy fields used by UI/filters
    intent = list(signals.get("loan_intent_phrases") or [])
    for v in found["active_application_phrases"] + found["switch_intent_phrases"]:
        if v not in intent:
            intent.append(v)
    signals["loan_intent_phrases"] = intent[:15]

    fin = list(signals.get("financing_keywords") or [])
    for v in found["current_loan_phrases"]:
        if v not in fin:
            fin.append(v)
    signals["financing_keywords"] = fin[:15]


def compute_intercept_score(
    signals: dict, product: str | None = None
) -> tuple[int, list[str], str]:
    """
    Score 0–100 for prospects to intercept from other lenders.
    Tier: hot (>=45), warm (>=28), watch (<28).
    """
    score = 0
    notes: list[str] = []

    active = signals.get("active_application_phrases") or []
    if active:
        pts = min(len(active) * 14, 42)
        score += pts
        notes.append(f"Active funding search ({len(active)} signals)")

    competitors = signals.get("competitor_lender_mentions") or []
    lenders = signals.get("lender_brands_mentioned") or []
    comp_n = len(competitors) + len(lenders)
    if comp_n:
        pts = min(comp_n * 10, 30)
        score += pts
        if lenders:
            notes.append(f"Other lender mentioned: {', '.join(lenders[:3])}")
        else:
            notes.append(f"Competitor financing context ({len(competitors)})")

    current = signals.get("current_loan_phrases") or []
    if current:
        pts = min(len(current) * 8, 24)
        score += pts
        notes.append(f"Existing/payoff loan language ({len(current)})")

    switch = signals.get("switch_intent_phrases") or []
    if switch:
        pts = min(len(switch) * 10, 20)
        score += pts
        notes.append(f"Rate-shopping / switch intent ({len(switch)})")

    if signals.get("has_loan_form"):
        score += 18
        notes.append("Public loan/funding application form")

    paths = signals.get("loan_intent_paths_found") or []
    if paths:
        score += min(len(paths) * 12, 24)
        notes.append(f"Financing pages: {', '.join(paths[:3])}")

    apply_links = int(signals.get("apply_link_count") or 0)
    if apply_links:
        score += min(apply_links * 6, 12)

    if product:
        bonus, note = product_fit_bonus(product, signals.get("loan_types_detected") or [])
        if bonus:
            score += bonus
            if note:
                notes.append(note)
    score = min(score, 100)
    tier = "hot" if score >= 45 else "warm" if score >= 28 else "watch"
    return score, notes[:8], tier
