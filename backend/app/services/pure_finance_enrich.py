"""Load prequalification lead data from disk and build CRM API payloads."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from app.core.config import settings
from app.models.pure_finance_application import PureFinanceApplication
from app.services.pure_finance_files import attachments_from_payload, submission_id_from_external_file
from app.services.pure_finance_sync import _read_json_file, _referred_by_from_sources

# Keys stored elsewhere or not for display
_HIDDEN_KEYS = frozenset({
    "owner_ssn", "co_owner_ssn", "owner_signature_data", "co_owner_signature_data",
    "uploads", "signatures", "lead_dir", "crm_inbox", "lead_json", "server_path",
    "lead_json_path", "type",
})

_FIELD_LABELS: dict[str, str] = {
    "submission_id": "Submission ID",
    "submitted_at": "Submitted at",
    "source_page": "Source page",
    "referrer": "Referrer URL",
    "referred_by": "Link from (rep)",
    "handed_out_by": "Handed out by",
    "business_legal_name": "Legal business name",
    "dba": "DBA",
    "industry": "Industry",
    "industry_other": "Industry (other)",
    "legal_entity": "Legal entity",
    "legal_entity_other": "Legal entity (other)",
    "business_start_date": "Business start date",
    "ein": "EIN",
    "website": "Website",
    "company_street": "Company street",
    "company_city": "Company city",
    "company_state": "Company state",
    "company_zip": "Company ZIP",
    "contact_method": "Preferred contact method",
    "business_email": "Business email",
    "business_phone": "Business phone",
    "owner_first_name": "Owner first name",
    "owner_last_name": "Owner last name",
    "ownership_pct": "Ownership %",
    "owner_dob": "Owner date of birth",
    "owner_ssn_last4": "Owner SSN last 4",
    "owner_street": "Owner street",
    "owner_city": "Owner city",
    "owner_state": "Owner state",
    "owner_zip": "Owner ZIP",
    "owner_email": "Owner email",
    "owner_mobile": "Owner mobile",
    "owner_fico": "Owner FICO",
    "owner_signature_name": "Owner signature (typed)",
    "co_owner_first_name": "Co-owner first name",
    "co_owner_last_name": "Co-owner last name",
    "co_ownership_pct": "Co-owner ownership %",
    "co_owner_dob": "Co-owner date of birth",
    "co_owner_ssn_last4": "Co-owner SSN last 4",
    "co_owner_street": "Co-owner street",
    "co_owner_city": "Co-owner city",
    "co_owner_state": "Co-owner state",
    "co_owner_zip": "Co-owner ZIP",
    "co_owner_email": "Co-owner email",
    "co_owner_mobile": "Co-owner mobile",
    "co_owner_fico": "Co-owner FICO",
    "co_owner_signature_name": "Co-owner signature (typed)",
    "owner_name": "Owner name",
    "owner_fico": "Owner FICO",
    "business_legal_name_crm": "Business name",
    "terms_accepted": "Terms accepted",
    "ip_address": "IP address",
    "user_agent": "Browser",
}


def _format_value(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if isinstance(value, (list, dict)):
        return None
    text = str(value).strip()
    return text or None


def _label_for_key(key: str) -> str:
    if key in _FIELD_LABELS:
        return _FIELD_LABELS[key]
    return key.replace("_", " ").strip().title()


def load_prequal_disk(external_file: str) -> tuple[dict, dict | None]:
    submission_id = submission_id_from_external_file(external_file)
    if not submission_id:
        return {}, None
    inbox = Path(settings.pure_finance_prequal_inbox_dir)
    lead_dir = inbox / "leads" / submission_id
    crm = _read_json_file(lead_dir / "crm.json") or {}
    lead = _read_json_file(lead_dir / "lead.json")
    return crm, lead


def merge_prequal_payload(existing: dict | None, crm: dict, lead: dict | None) -> dict:
    merged: dict[str, Any] = dict(existing or {})
    for src in (crm, lead):
        if not src:
            continue
        for key, value in src.items():
            if key in _HIDDEN_KEYS:
                continue
            merged[key] = value
    if lead:
        merged["lead_json"] = lead
    if crm.get("files"):
        merged["files"] = crm["files"]
    elif lead and isinstance(lead.get("uploads"), dict):
        merged["files"] = [
            {"relative": rel, "field": field}
            for field, rel in lead["uploads"].items()
            if isinstance(rel, str) and rel.startswith("files/")
        ]
    if crm.get("signatures"):
        merged["signatures"] = crm["signatures"]
    elif lead and isinstance(lead.get("signatures"), dict):
        merged["signatures"] = lead["signatures"]
    return merged


def build_prequal_fields(crm: dict, lead: dict | None, existing: dict | None = None) -> dict[str, str]:
    payload = merge_prequal_payload(existing, crm, lead)
    out: dict[str, str] = {}
    priority = [
        "submission_id", "submitted_at", "referred_by", "handed_out_by", "referrer",
        "business_legal_name", "dba", "industry", "industry_other", "legal_entity", "legal_entity_other",
        "business_start_date", "ein", "website",
        "company_street", "company_city", "company_state", "company_zip",
        "contact_method", "business_email", "business_phone",
        "owner_first_name", "owner_last_name", "ownership_pct", "owner_dob", "owner_ssn_last4",
        "owner_street", "owner_city", "owner_state", "owner_zip",
        "owner_email", "owner_mobile", "owner_fico", "owner_signature_name",
        "co_owner_first_name", "co_owner_last_name", "co_ownership_pct", "co_owner_dob", "co_owner_ssn_last4",
        "co_owner_street", "co_owner_city", "co_owner_state", "co_owner_zip",
        "co_owner_email", "co_owner_mobile", "co_owner_fico", "co_owner_signature_name",
        "terms_accepted", "source_page", "ip_address", "user_agent",
    ]
    seen: set[str] = set()
    for key in priority:
        if key in payload and key not in _HIDDEN_KEYS:
            val = _format_value(payload.get(key))
            if val is not None:
                out[_label_for_key(key)] = val
                seen.add(key)
    for key in sorted(payload.keys()):
        if key in seen or key in _HIDDEN_KEYS or key in ("lead_json", "files", "mca_positions", "real_estate"):
            continue
        val = _format_value(payload.get(key))
        if val is not None:
            out[_label_for_key(key)] = val
    if lead and isinstance(lead.get("mca_positions"), list):
        for i, row in enumerate(lead["mca_positions"], start=1):
            if not isinstance(row, dict):
                continue
            for sub, label in [
                ("lender", "Lender"), ("original", "Original"), ("balance", "Balance"),
                ("payment", "Payment"), ("status", "Status"),
            ]:
                val = _format_value(row.get(sub))
                if val:
                    out[f"MCA #{i} {label}"] = val
    if lead and isinstance(lead.get("real_estate"), list):
        for i, row in enumerate(lead["real_estate"], start=1):
            if not isinstance(row, dict):
                continue
            for sub, label in [
                ("address", "Address"), ("type", "Type"), ("value", "Value"),
                ("mortgage", "Mortgage"), ("payment", "Payment"),
            ]:
                val = _format_value(row.get(sub))
                if val:
                    out[f"Real estate #{i} {label}"] = val
    return out


def enrich_prequal_row(row: PureFinanceApplication) -> dict[str, Any]:
    if not row.external_file.startswith("prequalification/"):
        payload = row.raw_payload if isinstance(row.raw_payload, dict) else {}
        return {
            "link_from": row.referred_by,
            "prequal_fields": {},
            "raw_payload": payload,
            "referred_by": row.referred_by,
            "attachments": attachments_from_payload(row.external_file, payload),
        }

    crm, lead = load_prequal_disk(row.external_file)
    existing = row.raw_payload if isinstance(row.raw_payload, dict) else {}
    payload = merge_prequal_payload(existing, crm, lead)
    link_from = _referred_by_from_sources(crm, lead, existing, payload)
    prequal_fields = build_prequal_fields(crm, lead, existing)
    if link_from:
        prequal_fields["Link from"] = link_from
        ref_url = _format_value((lead or {}).get("referrer") or payload.get("referrer"))
        if ref_url:
            prequal_fields["Referrer URL"] = ref_url

    return {
        "link_from": link_from,
        "prequal_fields": prequal_fields,
        "raw_payload": payload,
        "referred_by": link_from or row.referred_by,
        "attachments": attachments_from_payload(row.external_file, payload),
    }
