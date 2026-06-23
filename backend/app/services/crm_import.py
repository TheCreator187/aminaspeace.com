"""Parse user-uploaded CSV files into pipeline leads."""

from __future__ import annotations

import csv
import io
import re
import uuid
from dataclasses import dataclass, field

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog
from app.models.business import CRM_STATUSES, Business

MAX_CSV_ROWS = 1000
MAX_FILE_BYTES = 5 * 1024 * 1024

FIELD_ALIASES: dict[str, set[str]] = {
    "name": {
        "name",
        "company",
        "company_name",
        "business",
        "business_name",
        "organization",
        "org",
        "account",
    },
    "website": {"website", "url", "web", "site", "domain", "web_site"},
    "phone": {"phone", "telephone", "tel", "phone_number", "mobile", "cell"},
    "email": {"email", "e_mail", "email_address", "mail", "contact_email"},
    "city": {"city", "town", "locality"},
    "state": {"state", "st", "province", "region"},
    "industry": {"industry", "sector", "category", "business_type", "vertical"},
    "address": {"address", "street", "street_address", "full_address", "location"},
    "lead_score": {"lead_score", "score", "rating", "priority"},
    "crm_status": {"crm_status", "status", "stage", "pipeline_stage"},
    "crm_notes": {"crm_notes", "notes", "note", "comments", "comment", "description"},
    "assigned_to": {"assigned_to", "assignee", "owner", "rep", "sales_rep", "account_owner"},
    "tags": {"tags", "tag", "labels", "label"},
}


def _normalize_header(raw: str) -> str:
    key = raw.strip().lower()
    key = re.sub(r"[\s\-]+", "_", key)
    return re.sub(r"[^\w]", "", key)


def _build_column_map(headers: list[str]) -> dict[str, int]:
    normalized = [_normalize_header(h) for h in headers]
    mapping: dict[str, int] = {}
    for field_name, aliases in FIELD_ALIASES.items():
        for idx, header in enumerate(normalized):
            if header in aliases or header == field_name:
                mapping[field_name] = idx
                break
    return mapping


def _cell(row: list[str], col_map: dict[str, int], field_name: str) -> str:
    idx = col_map.get(field_name)
    if idx is None or idx >= len(row):
        return ""
    return (row[idx] or "").strip()


def _parse_tags(raw: str) -> list[str]:
    if not raw:
        return ["csv"]
    parts = re.split(r"[|,;]", raw)
    tags = [p.strip() for p in parts if p.strip()]
    if "csv" not in tags:
        tags.append("csv")
    return tags[:20]


def _parse_lead_score(raw: str) -> float:
    if not raw:
        return 50.0
    try:
        value = float(raw)
    except ValueError:
        return 50.0
    return max(0.0, min(100.0, value))


def _parse_crm_status(raw: str) -> str:
    status = raw.strip().lower()
    if status in CRM_STATUSES:
        return status
    return "new"


@dataclass
class CrmCsvImportOutcome:
    imported: int = 0
    skipped: int = 0
    errors: list[str] = field(default_factory=list)


async def import_pipeline_csv(
    db: AsyncSession,
    *,
    owner_username: str,
    content: bytes,
    filename: str = "upload.csv",
    imported_by: str | None = None,
) -> CrmCsvImportOutcome:
    outcome = CrmCsvImportOutcome()
    if len(content) > MAX_FILE_BYTES:
        outcome.errors.append(f"File exceeds {MAX_FILE_BYTES // (1024 * 1024)} MB limit")
        return outcome

    text = content.decode("utf-8-sig", errors="replace")
    reader = csv.reader(io.StringIO(text))
    try:
        headers = next(reader)
    except StopIteration:
        outcome.errors.append("CSV file is empty")
        return outcome

    col_map = _build_column_map(headers)
    if "name" not in col_map:
        outcome.errors.append(
            "Missing required column: name (or company / business name). "
            "Tip: export from this pipeline and use that format, or include a Name column."
        )
        return outcome

    batch_id = uuid.uuid4().hex[:12]
    row_num = 1
    pending: list[Business] = []

    for row in reader:
        row_num += 1
        if row_num - 1 > MAX_CSV_ROWS:
            outcome.errors.append(f"Stopped at row {MAX_CSV_ROWS + 1}: maximum {MAX_CSV_ROWS} rows per import")
            break

        if not row or not any((cell or "").strip() for cell in row):
            outcome.skipped += 1
            continue

        name = _cell(row, col_map, "name")
        if not name:
            outcome.skipped += 1
            outcome.errors.append(f"Row {row_num}: skipped — name is empty")
            continue

        email = _cell(row, col_map, "email").lower() or None
        website = _cell(row, col_map, "website") or None
        phone = _cell(row, col_map, "phone") or None
        city = _cell(row, col_map, "city") or None
        state = _cell(row, col_map, "state") or None
        industry = _cell(row, col_map, "industry") or None
        address = _cell(row, col_map, "address")
        crm_notes = _cell(row, col_map, "crm_notes") or None
        if address and not city and not state:
            address_note = f"Address: {address}"
            crm_notes = f"{address_note}\n{crm_notes}".strip() if crm_notes else address_note

        assigned_to = _cell(row, col_map, "assigned_to") or owner_username
        lead_score = _parse_lead_score(_cell(row, col_map, "lead_score"))
        crm_status = _parse_crm_status(_cell(row, col_map, "crm_status"))
        tags = _parse_tags(_cell(row, col_map, "tags"))

        enrichment: dict = {
            "csv_import": True,
            "import_filename": filename[:256],
            "import_batch": batch_id,
        }
        actor = imported_by or owner_username
        if actor != owner_username:
            enrichment["imported_by"] = actor
        if address:
            enrichment["imported_address"] = address[:512]

        pending.append(
            Business(
                name=name[:512],
                website=website[:512] if website else None,
                phone=phone[:64] if phone else None,
                email=email[:320] if email else None,
                city=city[:128] if city else None,
                state=state[:64] if state else None,
                industry=industry[:128] if industry else None,
                lead_score=lead_score,
                enrichment=enrichment,
                source="csv_import",
                source_id=f"csv/{owner_username}/{batch_id}/{row_num}",
                crm_status=crm_status,
                crm_notes=crm_notes,
                assigned_to=assigned_to[:128],
                owner_username=owner_username,
                tags=tags,
            )
        )

    if not pending:
        if outcome.imported == 0 and outcome.skipped == 0 and not outcome.errors:
            outcome.errors.append("No data rows found in CSV")
        return outcome

    for row in pending:
        db.add(row)
    await db.flush()

    db.add(
        AuditLog(
            action="csv_import",
            entity_type="business",
            details={
                "filename": filename[:256],
                "batch_id": batch_id,
                "imported": len(pending),
                "skipped": outcome.skipped,
                "owner_username": owner_username,
                "imported_by": imported_by or owner_username,
            },
        )
    )
    await db.commit()
    outcome.imported = len(pending)
    return outcome
