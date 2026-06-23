"""Loan-type paths, keywords, and classification for public-web lead discovery."""

from __future__ import annotations

import re
from typing import Literal

LoanTypeId = Literal[
    "sba",
    "mca",
    "equipment",
    "real_estate",
    "working_capital",
    "line_of_credit",
    "bridge",
    "invoice_factoring",
    "startup",
    "personal_business",
    "construction",
    "franchise",
]

# URL path segments to probe on business websites (public pages only)
COMMON_CONTACT_PATHS = (
    "/contact",
    "/contact-us",
    "/about",
    "/about-us",
    "/team",
    "/locations",
)

LOAN_PATHS_BY_TYPE: dict[str, tuple[str, ...]] = {
    "sba": (
        "/sba-loan",
        "/sba-loans",
        "/sba",
        "/government-loans",
        "/small-business-loan",
    ),
    "mca": (
        "/merchant-cash-advance",
        "/mca",
        "/cash-advance",
        "/revenue-based-financing",
    ),
    "equipment": (
        "/equipment-financing",
        "/equipment-lease",
        "/equipment-leasing",
        "/lease-application",
    ),
    "real_estate": (
        "/commercial-mortgage",
        "/commercial-real-estate",
        "/cre-loan",
        "/property-financing",
    ),
    "working_capital": (
        "/working-capital",
        "/working-capital-loan",
        "/capital",
        "/business-capital",
    ),
    "line_of_credit": (
        "/line-of-credit",
        "/business-line-of-credit",
        "/revolving-credit",
        "/credit-line",
    ),
    "bridge": (
        "/bridge-loan",
        "/bridge-financing",
        "/short-term-loan",
        "/interim-financing",
    ),
    "invoice_factoring": (
        "/invoice-factoring",
        "/accounts-receivable",
        "/ar-financing",
        "/factoring",
    ),
    "startup": (
        "/startup-funding",
        "/startup-loan",
        "/seed-capital",
        "/growth-capital",
    ),
    "personal": (
        "/personal-loan",
        "/personal-loans",
        "/personal-lending",
        "/consumer-loans",
    ),
    "personal_business": (
        "/business-loan",
        "/business-loans",
        "/small-business-financing",
        "/apply",
        "/apply-now",
        "/financing",
        "/get-funded",
        "/get-funding",
        "/funding",
        "/loans",
        "/loan",
        "/pre-qualify",
        "/prequalify",
        "/request-funding",
        "/application",
    ),
    "construction": ("/construction-loan", "/builder-financing", "/contractor-financing"),
    "franchise": ("/franchise-financing", "/franchise-loan"),
}

PRODUCT_PRIMARY_LOAN_TYPES: dict[str, list[str]] = {
    "sba": ["sba", "working_capital", "line_of_credit", "personal_business"],
    "mca": ["mca", "working_capital", "invoice_factoring"],
    "equipment": ["equipment", "construction"],
    "real_estate": ["real_estate", "bridge", "construction"],
    "working_capital": ["working_capital", "line_of_credit", "mca", "invoice_factoring"],
    "line_of_credit": ["line_of_credit", "working_capital", "sba"],
    "bridge": ["bridge", "real_estate", "construction", "startup"],
    "personal": ["personal_business", "line_of_credit", "working_capital"],
}

# Regex bundles per loan type (public marketing copy)
LOAN_KEYWORD_PATTERNS: dict[str, re.Pattern[str]] = {
    "sba": re.compile(
        r"\b(sba(?:\s+7\s*\(\s*a\s*\)|504|express|microloan)?|small business administration|"
        r"government.?backed loan|sba loan)\b",
        re.I,
    ),
    "mca": re.compile(
        r"\b(merchant cash advance|mca\b|revenue.?based financing|daily remittance|"
        r"card receivables|split funding)\b",
        re.I,
    ),
    "equipment": re.compile(
        r"\b(equipment financing|equipment lease|lease application|"
        r"heavy equipment loan|machinery financing)\b",
        re.I,
    ),
    "real_estate": re.compile(
        r"\b(commercial mortgage|commercial real estate|cre loan|"
        r"owner.?occupied|investment property loan|cap rate)\b",
        re.I,
    ),
    "working_capital": re.compile(
        r"\b(working capital|payroll funding|inventory financing|"
        r"cash flow loan|operating capital)\b",
        re.I,
    ),
    "line_of_credit": re.compile(
        r"\b(line of credit|revolving credit|business loc|"
        r"draw on your line|credit facility)\b",
        re.I,
    ),
    "bridge": re.compile(
        r"\b(bridge loan|bridge financing|interim financing|"
        r"short.?term commercial loan)\b",
        re.I,
    ),
    "invoice_factoring": re.compile(
        r"\b(invoice factoring|accounts receivable financing|ar financing|"
        r"factor your invoices|receivables financing)\b",
        re.I,
    ),
    "startup": re.compile(
        r"\b(startup funding|seed capital|venture debt|"
        r"early.?stage financing|growth capital)\b",
        re.I,
    ),
    "personal_business": re.compile(
        r"\b(business loan|small business loan|term loan|"
        r"unsecured business loan|business installment loan)\b",
        re.I,
    ),
    "construction": re.compile(
        r"\b(construction loan|builder financing|contractor line|"
        r"draw schedule|spec construction)\b",
        re.I,
    ),
    "personal": re.compile(
        r"\b(personal loan|consumer loan|debt consolidation|"
        r"home improvement loan|personal line of credit|"
        r"unsecured personal loan|installment loan)\b",
        re.I,
    ),
    "franchise": re.compile(
        r"\b(franchise financing|franchise loan|franchise fee financing)\b",
        re.I,
    ),
}

LOAN_TYPE_LABELS: dict[str, str] = {
    "sba": "SBA",
    "mca": "MCA",
    "equipment": "Equipment",
    "real_estate": "CRE",
    "working_capital": "Working capital",
    "line_of_credit": "Line of credit",
    "bridge": "Bridge",
    "invoice_factoring": "Invoice / AR",
    "startup": "Startup",
    "personal_business": "Business loan",
    "construction": "Construction",
    "personal": "Personal loan",
    "franchise": "Franchise",
}


def paths_for_product(product: str, broad: bool = True) -> tuple[str, ...]:
    """Ordered unique paths to fetch for a lending product search."""
    if product == "all":
        return all_financing_paths()
    types = PRODUCT_PRIMARY_LOAN_TYPES.get(product, PRODUCT_PRIMARY_LOAN_TYPES["sba"])
    seen: set[str] = set()
    out: list[str] = []
    for lt in types:
        for p in LOAN_PATHS_BY_TYPE.get(lt, ()):
            if p not in seen:
                seen.add(p)
                out.append(p)
    if broad:
        for p in COMMON_CONTACT_PATHS:
            if p not in seen:
                seen.add(p)
                out.append(p)
        for p in LOAN_PATHS_BY_TYPE["personal_business"]:
            if p not in seen:
                seen.add(p)
                out.append(p)
    return tuple(out)


def all_financing_paths() -> tuple[str, ...]:
    seen: set[str] = set()
    out: list[str] = []
    for paths in LOAN_PATHS_BY_TYPE.values():
        for p in paths:
            if p not in seen:
                seen.add(p)
                out.append(p)
    for p in COMMON_CONTACT_PATHS:
        if p not in seen:
            seen.add(p)
            out.append(p)
    return tuple(out)


def detect_loan_types(text: str, paths_found: list[str] | None = None) -> list[str]:
    """Classify which loan products the public site mentions."""
    if not text and not paths_found:
        return []
    found: list[str] = []
    path_blob = " ".join(paths_found or []).lower()
    for loan_id, pattern in LOAN_KEYWORD_PATTERNS.items():
        if pattern.search(text or ""):
            found.append(loan_id)
            continue
        for slug in LOAN_PATHS_BY_TYPE.get(loan_id, ()):
            slug_key = slug.strip("/").replace("-", " ")
            if slug_key and slug_key in path_blob:
                found.append(loan_id)
                break
    # preserve order, dedupe
    seen: set[str] = set()
    ordered: list[str] = []
    for x in found:
        if x not in seen:
            seen.add(x)
            ordered.append(x)
    return ordered[:8]


def product_fit_bonus(product: str, loan_types: list[str]) -> tuple[int, str | None]:
    """Extra intercept points when site matches the searched product."""
    if product == "all":
        if loan_types:
            labels = ", ".join(LOAN_TYPE_LABELS.get(lt, lt) for lt in loan_types[:3])
            return 12, f"Site mentions financing types: {labels}"
        return 0, None
    primary = PRODUCT_PRIMARY_LOAN_TYPES.get(product, [])
    if not loan_types:
        return 0, None
    for lt in loan_types:
        if lt in primary:
            return 12, f"Site mentions {LOAN_TYPE_LABELS.get(lt, lt)} (matches your search)"
    return 0, None
