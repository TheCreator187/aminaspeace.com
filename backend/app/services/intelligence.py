"""Outreach intelligence from public enrichment — talking points and financing signals."""

from __future__ import annotations

from urllib.parse import quote_plus

from app.services.scraper.base import RawLead

FINANCING_SIGNAL_LABELS = {
    "working capital": "Mentioned working capital needs",
    "line of credit": "Line of credit interest",
    "business loan": "Business loan language on site",
    "sba": "SBA-related content",
    "equipment": "Equipment financing signals",
    "merchant cash": "MCA / cash advance signals",
    "invoice": "Invoice / AR financing signals",
    "commercial mortgage": "Commercial real estate financing",
    "refinance": "Refinance language",
    "expansion": "Growth / expansion funding",
}


def _maps_url(lead: RawLead, enrichment: dict) -> str | None:
    osm = enrichment.get("osm") or {}
    lat = osm.get("lat") or enrichment.get("lat")
    lon = osm.get("lon") or enrichment.get("lon")
    if lat is not None and lon is not None:
        return f"https://www.google.com/maps/search/?api=1&query={lat},{lon}"
    parts = [lead.name, lead.city, lead.state]
    q = ", ".join(p for p in parts if p)
    if not q:
        return None
    return f"https://www.google.com/maps/search/?api=1&query={quote_plus(q)}"


def contact_quality(lead: RawLead, enrichment: dict) -> dict:
    email = lead.email or enrichment.get("discovered_email")
    phone = lead.phone or enrichment.get("discovered_phone")
    website = lead.website
    socials = enrichment.get("social_links") or {}
    has_social = any(socials.values())

    score = 0
    if email:
        score += 35
    if phone:
        score += 30
    if website:
        score += 20
    if has_social:
        score += 10
    if enrichment.get("meta_description") or enrichment.get("json_ld_name"):
        score += 5

    if enrichment.get("contact_name"):
        score += 15
    if enrichment.get("contacts") and len(enrichment.get("contacts", [])) > 1:
        score += 5

    tier = "high" if score >= 70 else "medium" if score >= 45 else "low"
    return {
        "score": min(score, 100),
        "tier": tier,
        "has_email": bool(email),
        "has_phone": bool(phone),
        "has_website": bool(website),
        "has_social": has_social,
        "has_owner": bool(enrichment.get("contact_name")),
        "contact_name": enrichment.get("contact_name"),
        "contact_title": enrichment.get("contact_title"),
    }


def financing_signals(enrichment: dict) -> list[str]:
    out: list[str] = []
    for kw in enrichment.get("financing_keywords") or []:
        label = FINANCING_SIGNAL_LABELS.get(kw.lower(), f"Keyword: {kw}")
        if label not in out:
            out.append(label)
    if enrichment.get("has_ecommerce"):
        out.append("E-commerce / online sales presence")
    stack = enrichment.get("tech_stack") or []
    if stack:
        out.append(f"Web stack: {', '.join(stack[:4])}")
    for sig in enrichment.get("applicant_signals") or []:
        if sig not in out:
            out.append(sig)
    if enrichment.get("is_loan_seeker"):
        tier = enrichment.get("intercept_tier") or "warm"
        out.insert(0, f"Intercept opportunity ({tier}) — active funding or competitor loan signals")
    if enrichment.get("opening_hours"):
        out.append("Published business hours (active location)")
    return out[:12]


def talking_points(lead: RawLead, enrichment: dict, product: str) -> list[str]:
    points: list[str] = []
    city = lead.city or "the local market"
    ind = lead.industry or "business"
    intent = enrichment.get("loan_intent_score") or 0
    if intent >= 25 or enrichment.get("is_loan_seeker"):
        tier = enrichment.get("intercept_tier") or ("hot" if intent >= 45 else "warm")
        points.append(f"Intercept priority {tier} ({intent}/100) — prospect may be shopping or tied to another lender.")
    for sig in (enrichment.get("applicant_signals") or [])[:4]:
        points.append(sig)
    if enrichment.get("has_loan_form"):
        points.append("Loan/financing form detected on site — confirm timeline and amount needed.")
    brands = enrichment.get("lender_brands_mentioned") or []
    if brands:
        points.append("Mentioned lenders on site: " + ", ".join(brands[:4]) + " — position better rate/terms.")
    if enrichment.get("competitor_lender_mentions"):
        points.append("Language suggests existing lender relationship — win-away pitch.")
    if enrichment.get("current_loan_phrases"):
        points.append("Refinance/payoff language — ask balance, rate, and maturity.")
    if enrichment.get("loan_intent_paths_found"):
        points.append("Financing pages: " + ", ".join(enrichment["loan_intent_paths_found"][:5]) + ".")
    from app.services.loan_catalog import LOAN_TYPE_LABELS
    for lt in (enrichment.get("loan_types_detected") or [])[:4]:
        points.append(f"Site mentions {LOAN_TYPE_LABELS.get(lt, lt)} financing.")

    points.append(f"{lead.name} operates as a {ind} in {city}.")

    if product == "sba":
        points.append("SBA programs may fit established operators with documented revenue.")
    elif product == "mca":
        points.append("Revenue-based products align when card/online sales volume is visible.")
    elif product == "equipment":
        points.append("Equipment or asset-backed terms when capex needs are likely.")
    elif product == "real_estate":
        points.append("Owner-occupied or investment property financing may apply.")
    elif product == "working_capital":
        points.append("Working capital / cash-flow products for payroll, inventory, or seasonal gaps.")
    elif product == "line_of_credit":
        points.append("Revolving line fits uneven cash flow or opportunistic draws.")
    elif product == "bridge":
        points.append("Bridge or short-term capital for acquisitions, renovations, or timing gaps.")
    else:
        points.append("Match product to stated use of funds and business profile.")

    if enrichment.get("has_ecommerce"):
        points.append("Site shows e-commerce — cash-flow lending may resonate.")
    contact = enrichment.get("contact_name")
    if contact:
        title = enrichment.get("contact_title") or "owner/decision-maker"
        points.append(f"Reach out to {contact} ({title}) — name found from public sources.")
    if enrichment.get("company_registry", {}).get("company_name"):
        reg = enrichment["company_registry"]
        points.append(f"Registered entity: {reg.get('company_name')} ({reg.get('current_status', 'active')}).")
    if enrichment.get("is_small_business_target"):
        points.append("Small business profile — higher likelihood of owner decision-making.")
    elif enrichment.get("company_size_tier") == "large":
        points.append("Large/chain profile — may need longer sales cycle or corporate approval.")
    if enrichment.get("discovered_email") or enrichment.get("discovered_phone"):
        points.append("Additional contact paths found on the public website.")
    if enrichment.get("cuisine") or enrichment.get("osm", {}).get("cuisine"):
        cuisine = enrichment.get("cuisine") or (enrichment.get("osm") or {}).get("cuisine")
        points.append(f"Venue type signal: {cuisine}.")
    if enrichment.get("brand") or (enrichment.get("osm") or {}).get("brand"):
        points.append("Recognized brand tag on map data — may indicate multi-location or franchise.")

    return points[:8]


def build_outreach_intel(
    lead: RawLead,
    enrichment: dict,
    product: str = "sba",
) -> dict:
    """Aggregate outreach-ready intel from lead + enrichment."""
    cq = contact_quality(lead, enrichment)
    return {
        "talking_points": talking_points(lead, enrichment, product),
        "financing_signals": financing_signals(enrichment),
        "maps_url": _maps_url(lead, enrichment),
        "contact_quality": cq,
        "product": product,
    }
