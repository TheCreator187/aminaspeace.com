"""Normalize state registry officer titles to owner / agent / executive roles."""

from __future__ import annotations

import re
from typing import Any

REGISTERED_AGENT_ORGS = re.compile(
    r"\b("
    r"northwest registered|ct corporation|csc global|corporation service|"
    r"registered agents? inc|legalinc|incorp services|national registered|"
    r"harvard business services|registered agent solutions|incorp\.com"
    r")\b",
    re.I,
)

OWNER_TITLE_PATTERNS = [
    (re.compile(r"\b(owner|co-?owner|sole proprietor|proprietor)\b", re.I), "owner", 1.0),
    (re.compile(r"\b(founder|co-?founder|founding member)\b", re.I), "founder", 0.98),
    (re.compile(r"\b(managing member|general partner)\b", re.I), "managing_member", 0.95),
    (re.compile(r"\b(member)\b", re.I), "member", 0.85),
    (re.compile(r"\b(president|ceo|chief executive|principal)\b", re.I), "president_ceo", 0.92),
    (re.compile(r"\b(governor|manager|managing director)\b", re.I), "manager", 0.88),
    (re.compile(r"\b(vice president|vp|treasurer|secretary)\b", re.I), "officer", 0.75),
    (re.compile(r"\b(director|board member|trustee)\b", re.I), "director", 0.70),
    (re.compile(r"\b(incorporator|organizer)\b", re.I), "incorporator", 0.40),
]

AGENT_TITLE_PATTERNS = [
    re.compile(r"\bregistered agent\b", re.I),
    re.compile(r"\bresident agent\b", re.I),
    re.compile(r"\bstatutory agent\b", re.I),
    re.compile(r"\bagent for service\b", re.I),
    re.compile(r"^agent$", re.I),
]


def classify_officer(name, title):
    name = (name or "").strip()
    title = (title or "").strip()
    is_agent_org = bool(name and REGISTERED_AGENT_ORGS.search(name))
    is_agent_title = any(p.search(title) for p in AGENT_TITLE_PATTERNS)
    normalized_role = "unknown"
    owner_confidence = 0.0
    if is_agent_title or is_agent_org:
        normalized_role = "registered_agent"
        owner_confidence = 0.05
    else:
        for pattern, role, confidence in OWNER_TITLE_PATTERNS:
            if pattern.search(title):
                normalized_role = role
                owner_confidence = confidence
                break
    is_owner = owner_confidence >= 0.70 and normalized_role != "registered_agent"
    return {
        "name": name, "title": title or None,
        "normalized_role": normalized_role,
        "is_owner": is_owner,
        "is_decision_maker": owner_confidence >= 0.85,
        "is_registered_agent": is_agent_title or is_agent_org,
        "owner_confidence": round(owner_confidence, 2),
    }


def normalize_officers(officers):
    out = []
    for off in officers:
        name = off.get("name") or off.get("officer_name")
        title = off.get("title") or off.get("position")
        if not name:
            continue
        out.append({**off, **classify_officer(name, title), "source": off.get("source", "registry")})
    return out


def pick_best_owner(officers):
    normalized = normalize_officers(officers)
    candidates = [o for o in normalized if not o.get("is_registered_agent") and o.get("owner_confidence", 0) >= 0.70]
    if not candidates:
        candidates = [o for o in normalized if not o.get("is_registered_agent")] or normalized
    candidates.sort(key=lambda o: o.get("owner_confidence", 0), reverse=True)
    return candidates[0] if candidates else None


def owner_quality_summary(officers):
    normalized = normalize_officers(officers)
    owners = [o for o in normalized if o.get("is_owner")]
    agents = [o for o in normalized if o.get("is_registered_agent")]
    return {
        "owner_count": len(owners),
        "registered_agent_count": len(agents),
        "has_verified_owner": len(owners) > 0,
        "agent_only_filing": len(owners) == 0 and len(agents) > 0,
        "best_owner_confidence": max((o.get("owner_confidence", 0) for o in normalized), default=0),
    }
