"""Company worth tiers and owner personal-gains proxies for lead ranking."""

from __future__ import annotations

from app.services.scraper.base import RawLead

WORTH_TIERS = ("micro", "small", "mid", "growth", "enterprise")

HIGH_WORTH_INDUSTRIES = {
    "healthcare", "medical", "dental", "legal", "law", "real_estate", "construction",
    "manufacturing", "finance", "insurance", "automotive", "logistics", "technology",
    "software", "engineering", "architecture", "hospitality", "restaurant",
}

OWNER_TITLES_HIGH_GAIN = ("owner", "founder", "president", "ceo", "principal", "managing member", "partner")


def _parse_employee_count(enrichment: dict) -> int | None:
    hint = (enrichment.get("business_info") or {}).get("employee_hint")
    if hint is not None:
        try:
            return int(str(hint).replace(",", ""))
        except (ValueError, TypeError):
            pass
    band = (enrichment.get("employee_band") or "").lower()
    midpoints = {"1-10": 5, "11-50": 25, "51-200": 100, "201-500": 350, "500+": 750}
    return midpoints.get(band)


def _industry_worth_bonus(industry: str | None) -> tuple[int, list[str]]:
    if not industry:
        return 0, []
    ind = industry.lower()
    for key in HIGH_WORTH_INDUSTRIES:
        if key in ind:
            return 12, [f"+12 high-value industry ({key})"]
    return 0, []


def build_company_profile(lead: RawLead, enrichment: dict) -> dict:
    """Classify company worth and owner personal-gains potential from public signals."""
    worth_score = 40.0
    personal_score = 35.0
    worth_factors: list[str] = []
    personal_factors: list[str] = []

    size_tier = enrichment.get("company_size_tier") or "unknown"
    size_score = float(enrichment.get("company_size_score") or 0)

    if size_tier == "small" or enrichment.get("is_small_business_target"):
        worth_score += 18
        personal_score += 20
        worth_factors.append("+18 confirmed small business")
        personal_factors.append("+20 owner likely controls decisions")
    elif size_tier == "medium":
        worth_score += 28
        personal_score += 15
        worth_factors.append("+28 mid-size company")
    elif size_tier == "large":
        worth_score += 45
        personal_score -= 10
        worth_factors.append("+45 large company (lower owner priority)")

    if size_score >= 65:
        worth_score += 10
        worth_factors.append(f"+10 size confidence ({size_score:.0f})")

    emp = _parse_employee_count(enrichment)
    if emp is not None:
        if emp <= 10:
            worth_score += 8
            personal_score += 22
            worth_factors.append(f"+8 micro team (~{emp} employees)")
            personal_factors.append(f"+22 solo/small owner (~{emp} staff)")
        elif emp <= 50:
            worth_score += 15
            personal_score += 18
            worth_factors.append(f"+15 small business (~{emp} employees)")
            personal_factors.append(f"+18 owner-operator scale (~{emp} staff)")
        elif emp <= 200:
            worth_score += 25
            personal_score += 12
            worth_factors.append(f"+25 mid-market (~{emp} employees)")
        else:
            worth_score += 40
            personal_score += 5
            worth_factors.append(f"+40 enterprise scale (~{emp} employees)")

    rev = (lead.revenue_band or enrichment.get("revenue_band") or "").lower()
    rev_bonus = {"under-500k": 5, "500k-2m": 15, "2m-10m": 30, "10m-50m": 45, "50m+": 60}
    for band, pts in rev_bonus.items():
        if band in rev:
            worth_score += pts
            personal_score += pts * 0.6
            worth_factors.append(f"+{pts} revenue band {band}")
            break

    ind_bonus, ind_factors = _industry_worth_bonus(lead.industry)
    worth_score += ind_bonus
    personal_score += ind_bonus * 0.5
    worth_factors.extend(ind_factors)

    if enrichment.get("has_ecommerce"):
        worth_score += 14
        personal_score += 10
        worth_factors.append("+14 e-commerce revenue channel")
        personal_factors.append("+10 online sales → owner cash flow")

    tech = enrichment.get("tech_stack") or []
    if len(tech) >= 2:
        worth_score += min(len(tech) * 3, 12)
        worth_factors.append(f"+{min(len(tech)*3,12)} digital maturity")

    owner_name = enrichment.get("contact_name")
    owner_title = (enrichment.get("contact_title") or "").lower()
    if owner_name:
        personal_score += 25
        personal_factors.append(f"+25 identified owner ({owner_name})")
    if any(t in owner_title for t in OWNER_TITLES_HIGH_GAIN):
        personal_score += 18
        personal_factors.append(f"+18 decision-maker title ({enrichment.get('contact_title')})")

    if lead.email or enrichment.get("discovered_email"):
        personal_score += 12
        personal_factors.append("+12 direct email path")
    if lead.phone or enrichment.get("discovered_phone"):
        personal_score += 8
        personal_factors.append("+8 direct phone path")

    if enrichment.get("sec_filing", {}).get("sec_match") or enrichment.get("is_public_company"):
        worth_score += 8
        personal_score += 6
        worth_factors.append("+8 SEC public company match")

    if (lead.extra or {}).get("owner_first") or enrichment.get("owner_first"):
        personal_score += 10
        personal_factors.append("+10 registry owner-first lead")

    small_sigs = enrichment.get("small_business_signals") or []
    if small_sigs:
        personal_score += min(len(small_sigs) * 4, 12)
        personal_factors.append("+ local/family-owned signals")

    large_sigs = enrichment.get("large_business_signals") or []
    if large_sigs:
        worth_score += 20
        personal_score -= 15
        worth_factors.append("- enterprise/chain signals (deprioritize owner outreach)")

    worth_score = max(0.0, min(100.0, worth_score))
    personal_score = max(0.0, min(100.0, personal_score))

    if worth_score >= 75:
        company_worth_tier, loan_capacity = "enterprise", "enterprise"
    elif worth_score >= 58:
        company_worth_tier, loan_capacity = "growth", "premium"
    elif worth_score >= 42:
        company_worth_tier, loan_capacity = "mid", "standard"
    elif worth_score >= 28:
        company_worth_tier, loan_capacity = "small", "standard"
    else:
        company_worth_tier, loan_capacity = "micro", "starter"

    owner_rank = round(personal_score * 0.55 + worth_score * 0.45, 1)

    return {
        "company_worth_tier": company_worth_tier,
        "company_worth_score": round(worth_score, 1),
        "company_worth_factors": worth_factors[:12],
        "personal_gains_score": round(personal_score, 1),
        "personal_gains_factors": personal_factors[:12],
        "loan_capacity_tier": loan_capacity,
        "owner_rank_score": owner_rank,
    }
