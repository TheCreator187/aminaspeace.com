"""Lead scoring from public enrichment signals — financing fit heuristic."""

from __future__ import annotations

from app.services.scraper.base import RawLead

PRODUCT_WEIGHTS = {
    "all": {"website": 8, "email": 12, "phone": 10, "small_business": 20, "contact_name": 15},
    "sba": {"employee_band": 15, "industry": 10, "website": 10, "email": 15, "phone": 10, "small_business": 20, "contact_name": 12},
    "mca": {"ecommerce": 25, "website": 15, "phone": 15, "employee_band": 10, "small_business": 18, "contact_name": 10},
    "equipment": {"industry": 20, "employee_band": 15, "phone": 10},
    "real_estate": {"industry": 25, "website": 10, "email": 10},
    "personal": {"email": 15, "phone": 10, "website": 10},
    "working_capital": {"website": 10, "email": 15, "phone": 10, "industry": 10, "small_business": 20, "contact_name": 12},
    "line_of_credit": {"website": 10, "email": 15, "industry": 10},
    "bridge": {"industry": 25, "website": 10, "email": 10},
}

HIGH_VALUE_INDUSTRIES = {
    "construction",
    "manufacturing",
    "healthcare",
    "hospitality",
    "real_estate",
    "automotive",
    "logistics",
}




def owner_priority_score(lead: RawLead, enrichment: dict) -> tuple[float, list[str]]:
    """Score 0-100 prioritizing identifiable small-business owners/decision-makers."""
    score = 0.0
    factors: list[str] = []

    name = enrichment.get("contact_name")
    if name:
        score += 40
        factors.append(f"+40 owner/decision-maker: {name}")
    title = (enrichment.get("contact_title") or "").lower()
    if any(t in title for t in ("owner", "founder", "president", "ceo", "principal", "member", "director")):
        score += 20
        factors.append(f"+20 owner title ({enrichment.get('contact_title')})")

    contacts = enrichment.get("contacts") or []
    if len(contacts) > 1:
        score += 8
        factors.append(f"+8 {len(contacts)} contacts on file")

    email = lead.email or enrichment.get("discovered_email")
    phone = lead.phone or enrichment.get("discovered_phone")
    if email:
        score += 18
        factors.append("+18 owner/business email")
    if phone:
        score += 12
        factors.append("+12 owner/business phone")

    if enrichment.get("sec_filing", {}).get("sec_match"):
        score += 10
        factors.append("+10 SEC EDGAR match")

    if enrichment.get("is_small_business_target"):
        score += 15
        factors.append("+15 confirmed small business")
    elif enrichment.get("company_size_tier") == "small":
        score += 10
        factors.append("+10 likely small business")
    elif enrichment.get("company_size_tier") == "large":
        score -= 35
        factors.append("-35 large/chain — deprioritized")

    oq = enrichment.get("owner_quality") or {}
    if oq.get("agent_only_filing"):
        score -= 30
        factors.append("-30 agent-only filing (not verified owner)")
    elif oq.get("has_verified_owner"):
        score += 12
        factors.append(f"+12 verified registry owner ({oq.get('owner_count', 1)} on file)")
    conf = enrichment.get("owner_confidence")
    if conf and conf >= 0.9:
        score += 8
        factors.append(f"+8 high owner confidence ({conf})")
    if enrichment.get("is_registered_agent"):
        score -= 40
        factors.append("-40 contact is registered agent service")
    if enrichment.get("owner_first") or (lead.extra or {}).get("owner_first"):
        score += 5
        factors.append("+5 registry owner-first lead")

    return max(0.0, min(score, 100.0)), factors


def contact_completeness(lead: RawLead, enrichment: dict) -> float:
    score = 0.0
    if lead.email or enrichment.get("discovered_email"):
        score += 33.0
    if lead.phone or enrichment.get("discovered_phone"):
        score += 33.0
    if lead.website:
        score += 34.0
    return min(score, 100.0)


def score_lead(lead: RawLead, enrichment: dict, product: str = "sba") -> tuple[float, list[str]]:
    w = PRODUCT_WEIGHTS.get(product, PRODUCT_WEIGHTS["sba"])
    score = 0.0
    factors: list[str] = []

    if lead.website and w.get("website"):
        score += w["website"]
        factors.append(f"+{w['website']} public website")
    if lead.email and w.get("email"):
        score += w["email"]
        factors.append(f"+{w['email']} email on file")
    if lead.phone and w.get("phone"):
        score += w["phone"]
        factors.append(f"+{w['phone']} phone on file")

    ind = (lead.industry or "").lower()
    if any(h in ind for h in HIGH_VALUE_INDUSTRIES) and w.get("industry"):
        score += w["industry"]
        factors.append(f"+{w['industry']} high-value industry")

    band = lead.employee_band or ""
    if band in ("1-10", "11-50") and w.get("employee_band"):
        score += w["employee_band"]
        factors.append(f"+{w['employee_band']} small business band {band}")
    elif band == "51-200" and w.get("employee_band"):
        bonus = max(w["employee_band"] - 5, 5)
        score += bonus
        factors.append(f"+{bonus} mid-size band {band}")

    if enrichment.get("has_ecommerce") and w.get("ecommerce"):
        score += w["ecommerce"]
        factors.append(f"+{w['ecommerce']} e-commerce signals")

    if enrichment.get("tech_stack") and product in ("mca", "sba"):
        bonus = min(len(enrichment["tech_stack"]) * 3, 12)
        score += bonus
        factors.append(f"+{bonus} tech stack depth")

    if enrichment.get("discovered_email") and not lead.email:
        score += 8
        factors.append("+8 email discovered on site")
    if enrichment.get("discovered_phone") and not lead.phone:
        score += 5
        factors.append("+5 phone discovered on site")

    intel = enrichment.get("outreach_intel") or {}
    fin_count = len(intel.get("financing_signals") or enrichment.get("financing_keywords") or [])
    if fin_count:
        bonus = min(fin_count * 2, 10)
        score += bonus
        factors.append(f"+{bonus} financing/intel signals")

    intent = enrichment.get("loan_intent_score") or 0
    if intent >= 50:
        score += 15
        factors.append(f"+15 strong loan-seeker signals ({intent}/100)")
    elif intent >= 28:
        score += 8
        factors.append(f"+8 loan intent on public site ({intent}/100)")
    types = enrichment.get("loan_types_detected") or []
    if types:
        score += min(len(types) * 4, 12)
        factors.append(f"+{min(len(types)*4,12)} loan types on site ({', '.join(types[:3])})")
    if enrichment.get("is_loan_seeker"):
        score += 5
        factors.append("+5 flagged as loan seeker")
    if enrichment.get("has_loan_form"):
        score += 6
        factors.append("+6 loan/funding form detected")

    if enrichment.get("contact_name") and w.get("contact_name"):
        score += w["contact_name"]
        title = enrichment.get("contact_title") or "decision-maker"
        factors.append(f"+{w['contact_name']} owner/contact found ({title})")

    size_tier = enrichment.get("company_size_tier")
    size_score = enrichment.get("company_size_score") or 0
    if enrichment.get("is_small_business_target") and w.get("small_business"):
        score += w["small_business"]
        factors.append(f"+{w['small_business']} small business target (size score {size_score})")
    elif size_tier == "small" and w.get("small_business"):
        bonus = max(w["small_business"] - 6, 8)
        score += bonus
        factors.append(f"+{bonus} likely small business")
    elif size_tier == "large":
        score -= 15
        factors.append("-15 large/chain business (lower priority)")

    if enrichment.get("contacts") and len(enrichment["contacts"]) > 1:
        score += 4
        factors.append(f"+4 multiple contacts found ({len(enrichment['contacts'])})")

    cq = contact_completeness(lead, enrichment)
    if enrichment.get("contact_name"):
        score += 5
        factors.append("+5 decision-maker name on file")
    if cq >= 66:
        score += 6
        factors.append("+6 strong contact completeness")
    elif cq >= 33:
        score += 3
        factors.append("+3 partial contact completeness")

    profile_rank = enrichment.get("owner_rank_score")
    owner_score, owner_factors = owner_priority_score(lead, enrichment)
    enrichment["owner_priority_score"] = owner_score
    enrichment["owner_score_factors"] = owner_factors

    if not enrichment.get("contact_name"):
        score -= 20
        factors.append("-20 no owner name yet")

    # Owner-first blend: profile rank when available, else 70/30 owner/company
    if profile_rank is not None:
        final = min(round(float(profile_rank), 1), 100.0)
    else:
        blended = owner_score * 0.70 + min(score, 100) * 0.30
        final = min(round(blended, 1), 100.0)
    factors.extend(owner_factors[:4])
    factors.append(f"owner={owner_score}")
    factors.append(f"total={final}")
    return final, factors
