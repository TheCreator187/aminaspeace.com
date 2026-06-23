"""Import loan applications from purecapital.us JSON files on the NYC-Lab host."""

from __future__ import annotations

import json
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.pure_finance_application import PureFinanceApplication
from app.services.spam_detection import clean_submission_text, is_spam_submission, spam_note

SSN_KEYS = {"ssn"}
EMAIL_IN_LINE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")


def _mask_ssn(value: str | None) -> str | None:
    if not value:
        return None
    digits = re.sub(r"\D", "", value)
    return digits[-4:] if len(digits) >= 4 else None


def _parse_submitted_at(raw: dict) -> datetime | None:
    val = raw.get("submitted_at")
    if not val or not isinstance(val, str):
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S %Z", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(val.replace(" EDT", "").replace(" EST", ""), fmt.replace(" %Z", "")).replace(tzinfo=UTC)
        except ValueError:
            continue
    return None


def _clean_field(value: object) -> str:
    return clean_submission_text(value)


def _first_last(raw: dict) -> tuple[str, str]:
    first = _clean_field(raw.get("first_name") or raw.get("owner_first_name"))
    last = _clean_field(raw.get("last_name") or raw.get("owner_last_name"))
    return first, last


REFERRER_REP = re.compile(r"[?&]rep=([a-zA-Z0-9_]+)", re.I)


def _clean_rep(value: str | None) -> str | None:
    if not value or not isinstance(value, str):
        return None
    cleaned = re.sub(r"[^a-zA-Z0-9_]", "", value.strip())[:64]
    return cleaned or None


def _referred_by_from_sources(*sources: dict | None) -> str | None:
    for raw in sources:
        if not raw:
            continue
        for key in ("referred_by", "handed_out_by", "team_rep", "rep"):
            rep = _clean_rep(raw.get(key) if isinstance(raw.get(key), str) else None)
            if rep:
                return rep
        referrer = raw.get("referrer")
        if isinstance(referrer, str):
            match = REFERRER_REP.search(referrer)
            if match:
                rep = _clean_rep(match.group(1))
                if rep:
                    return rep
    return None


def _referred_by(raw: dict) -> str | None:
    return _referred_by_from_sources(raw)


def _payload_to_row(filename: str, raw: dict) -> dict:
    first, last = _first_last(raw)
    contact = f"{first} {last}".strip() or "Unknown"
    ssn_val = raw.get("ssn") if isinstance(raw.get("ssn"), str) else raw.get("owner_ssn")
    safe = {k: v for k, v in raw.items() if k not in SSN_KEYS and k != "owner_ssn"}
    if ssn_val:
        safe["ssn_provided"] = True
    email = (
        raw.get("email")
        or raw.get("contact_email")
        or raw.get("applicant_email")
        or raw.get("business_email")
        or raw.get("owner_email")
        or ""
    )
    return {
        "external_file": filename,
        "contact_name": contact,
        "business_name": _clean_field(raw.get("business_name") or raw.get("business_legal_name") or "Unknown business") or "Unknown business",
        "email": str(email).strip().lower(),
        "phone": _clean_field(raw.get("phone") or raw.get("business_phone") or raw.get("owner_mobile")) or None,
        "city": _clean_field(raw.get("city") or raw.get("company_city") or raw.get("owner_city")) or None,
        "state": raw.get("state") or raw.get("company_state") or raw.get("owner_state"),
        "zip_code": raw.get("zip") or raw.get("company_zip") or raw.get("owner_zip"),
        "funding_amount": raw.get("funding_amount"),
        "loan_type": raw.get("loan_type") or raw.get("form_type"),
        "funds_purpose": raw.get("funds_purpose"),
        "business_type": raw.get("business_type") or raw.get("industry"),
        "years_in_business": raw.get("years_in_business"),
        "monthly_revenue": raw.get("monthly_revenue"),
        "ein": raw.get("ein"),
        "source_page": raw.get("source_page"),
        "referred_by": _referred_by(raw),
        "message": _clean_field(raw.get("message")) or None,
        "ssn_last4": _mask_ssn(ssn_val if isinstance(ssn_val, str) else None),
        "raw_payload": safe,
        "submitted_at": _parse_submitted_at(raw),
    }


def _crm_to_row(submission_id: str, crm: dict, lead: dict | None) -> dict:
    external_file = f"prequalification/{submission_id}/crm.json"
    contact = (crm.get("owner_name") or "").strip()
    if not contact and lead:
        contact = f"{(lead.get('owner_first_name') or '').strip()} {(lead.get('owner_last_name') or '').strip()}".strip()
    contact = contact or "Unknown"
    business = (crm.get("business_legal_name") or "Unknown business").strip()
    email = str(crm.get("owner_email") or crm.get("business_email") or "").strip().lower()
    ssn_last4 = crm.get("owner_ssn_last4")
    if isinstance(ssn_last4, str):
        ssn_last4 = _mask_ssn(ssn_last4) or (ssn_last4[-4:] if len(ssn_last4) >= 4 else None)
    else:
        ssn_last4 = None

    safe = {k: v for k, v in crm.items() if k not in SSN_KEYS}
    if lead:
        safe["lead_json"] = lead
    if crm.get("owner_fico") is not None:
        safe["owner_fico"] = crm.get("owner_fico")
    if crm.get("files"):
        safe["files"] = crm.get("files")
    if crm.get("signatures"):
        safe["signatures"] = crm.get("signatures")
    if lead and lead.get("uploads") and not safe.get("files"):
        uploads = lead.get("uploads")
        if isinstance(uploads, dict):
            safe["files"] = [
                {"relative": rel, "field": field}
                for field, rel in uploads.items()
                if isinstance(rel, str) and rel.startswith("files/")
            ]

    return {
        "external_file": external_file,
        "contact_name": contact,
        "business_name": business,
        "email": email,
        "phone": crm.get("owner_mobile") or crm.get("business_phone"),
        "city": crm.get("owner_city") or (lead or {}).get("owner_city"),
        "state": crm.get("owner_state") or (lead or {}).get("owner_state"),
        "zip_code": crm.get("owner_zip") or (lead or {}).get("owner_zip"),
        "funding_amount": (lead or {}).get("funding_amount") or crm.get("funding_amount"),
        "loan_type": crm.get("type") or (lead or {}).get("loan_type"),
        "funds_purpose": (lead or {}).get("funds_purpose"),
        "business_type": crm.get("industry") or (lead or {}).get("industry"),
        "years_in_business": (lead or {}).get("years_in_business"),
        "monthly_revenue": (lead or {}).get("monthly_revenue"),
        "ein": crm.get("ein"),
        "source_page": "prequalify.html",
        "referred_by": _referred_by_from_sources(crm, lead),
        "message": (lead or {}).get("message"),
        "ssn_last4": ssn_last4,
        "raw_payload": safe,
        "submitted_at": _parse_submitted_at(crm),
    }


def _parse_log_line(line: str) -> dict | None:
    """Fallback when JSON file was removed but _applications.log remains."""
    parts = [p.strip() for p in line.split("|")]
    if len(parts) < 6:
        return None
    filename = parts[-1].strip()
    if not filename.endswith(".json"):
        return None
    return {
        "external_file": filename,
        "contact_name": parts[1],
        "business_name": parts[2],
        "email": (EMAIL_IN_LINE.search(line).group(0).lower() if EMAIL_IN_LINE.search(line) else ""),
        "funding_amount": parts[3],
        "loan_type": parts[4],
        "raw_payload": {"from_log": True, "log_line": line.strip()},
        "submitted_at": None,
    }


def _empty_stats(directory: str | None = None, error: str | None = None) -> dict[str, Any]:
    return {
        "imported": 0,
        "updated": 0,
        "skipped": 0,
        "marked_processed": 0,
        "directory": directory,
        "error": error,
    }


def _merge_stats(*results: dict[str, Any]) -> dict[str, Any]:
    merged = _empty_stats()
    dirs: list[str] = []
    errors: list[str] = []
    for result in results:
        merged["imported"] += result.get("imported", 0)
        merged["updated"] += result.get("updated", 0)
        merged["skipped"] += result.get("skipped", 0)
        merged["marked_processed"] += result.get("marked_processed", 0)
        if result.get("directory"):
            dirs.append(str(result["directory"]))
        if result.get("error"):
            errors.append(str(result["error"]))
    merged["directory"] = "; ".join(dirs) if dirs else None
    merged["error"] = "; ".join(errors) if errors else None
    return merged


async def _load_existing(session: AsyncSession) -> dict[str, PureFinanceApplication]:
    return {
        r.external_file: r
        for r in (await session.execute(select(PureFinanceApplication))).scalars().all()
    }


def _read_json_file(path: Path) -> dict | None:
    if not path.is_file():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None
    return raw if isinstance(raw, dict) else None


def _load_index_feed(index_path: Path) -> list[tuple[dict, str]]:
    if not index_path.is_file():
        return []
    entries: list[tuple[dict, str]] = []
    for line in index_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        original = line
        line = line.strip()
        if not line:
            entries.append(({}, original))
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            entries.append(({}, original))
            continue
        if isinstance(row, dict):
            entries.append((row, original))
        else:
            entries.append(({}, original))
    return entries


def _write_index_feed(index_path: Path, entries: list[tuple[dict, str]]) -> None:
    lines: list[str] = []
    for row, original in entries:
        if row:
            lines.append(json.dumps(row, ensure_ascii=False))
        elif original.strip():
            lines.append(original.strip())
    index_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")


async def sync_legacy_submissions(session: AsyncSession) -> dict[str, Any]:
    """Import website lead JSON files from the submissions root (*.json)."""
    root = Path(settings.pure_finance_submissions_dir)
    if not root.is_dir():
        return _empty_stats(directory=str(root), error=f"Directory not found: {root}")

    existing = await _load_existing(session)
    imported = updated = skipped = 0

    for path in sorted(root.glob("*.json")):
        filename = path.name
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            skipped += 1
            continue
        if not isinstance(raw, dict):
            skipped += 1
            continue
        data = _payload_to_row(filename, raw)
        if not data["email"]:
            skipped += 1
            continue
        spam, reasons = is_spam_submission(raw, data)
        if spam:
            payload = dict(data.get("raw_payload") or {})
            payload["spam_flagged"] = True
            payload["spam_reasons"] = reasons
            data["raw_payload"] = payload
        row = existing.get(filename)
        if row:
            for k, v in data.items():
                if k != "external_file":
                    setattr(row, k, v)
            if spam and row.status == "new":
                row.status = "lost"
                note = spam_note(reasons)
                row.notes = note if not row.notes else row.notes
            row.synced_at = datetime.now(UTC)
            updated += 1
        else:
            status = "lost" if spam else "new"
            notes = spam_note(reasons) if spam else None
            session.add(PureFinanceApplication(**data, status=status, notes=notes))
            imported += 1

    log_path = root / "_applications.log"
    if log_path.is_file():
        for line in log_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line:
                continue
            stub = _parse_log_line(line)
            if not stub or stub["external_file"] in existing:
                continue
            if (root / stub["external_file"]).is_file():
                continue
            slug = stub["external_file"].replace(".json", "")
            stub["email"] = f"import+{slug[:48]}@applications.purecapital.local"
            session.add(PureFinanceApplication(**stub, status="new"))
            existing[stub["external_file"]] = True  # type: ignore[assignment]
            imported += 1

    return {**_empty_stats(directory=str(root)), "imported": imported, "updated": updated, "skipped": skipped}



def _apply_prequal_row(existing: dict[str, PureFinanceApplication], data: dict) -> tuple[str, PureFinanceApplication | None]:
    row_obj = existing.get(data["external_file"])
    if row_obj:
        for k, v in data.items():
            if k != "external_file":
                setattr(row_obj, k, v)
        row_obj.synced_at = datetime.now(UTC)
        return "updated", row_obj
    app = PureFinanceApplication(**data, status="new")
    existing[data["external_file"]] = app
    return "imported", app


async def _refresh_prequal_leads_from_disk(
    session: AsyncSession,
    inbox: Path,
    existing: dict[str, PureFinanceApplication],
) -> int:
    leads_dir = inbox / "leads"
    if not leads_dir.is_dir():
        return 0
    refreshed = 0
    for lead_folder in sorted(leads_dir.iterdir()):
        if not lead_folder.is_dir():
            continue
        submission_id = lead_folder.name
        crm = _read_json_file(lead_folder / "crm.json") or {}
        lead = _read_json_file(lead_folder / "lead.json")
        if not crm and not lead:
            continue
        data = _crm_to_row(submission_id, crm, lead)
        if not data["email"]:
            data["email"] = f"prequal+{submission_id[:48]}@applications.purecapital.local"
        action, row_obj = _apply_prequal_row(existing, data)
        if action == "imported" and row_obj:
            session.add(row_obj)
        refreshed += 1
    return refreshed

async def sync_prequalification_inbox(session: AsyncSession) -> dict[str, Any]:
    """Import prequalification submissions from index.jsonl + leads/{id}/crm.json."""
    inbox = Path(settings.pure_finance_prequal_inbox_dir)
    if not inbox.is_dir():
        return _empty_stats(directory=str(inbox), error=f"Directory not found: {inbox}")

    index_path = inbox / "index.jsonl"
    feed = _load_index_feed(index_path)
    if not feed and not index_path.is_file():
        return _empty_stats(directory=str(inbox), error=f"Index feed not found: {index_path}")

    existing = await _load_existing(session)
    imported = updated = skipped = marked_processed = 0
    processed_ids: set[str] = set()

    for row, _original in feed:
        if not row or row.get("processed") is True:
            continue
        submission_id = row.get("submission_id")
        if not submission_id or not isinstance(submission_id, str):
            skipped += 1
            continue

        crm_path = inbox / "leads" / submission_id / "crm.json"
        crm = _read_json_file(crm_path)
        if not crm:
            skipped += 1
            continue

        lead_path = inbox / "leads" / submission_id / "lead.json"
        lead = _read_json_file(lead_path)

        data = _crm_to_row(submission_id, crm, lead)
        if not data["email"]:
            data["email"] = f"prequal+{submission_id[:48]}@applications.purecapital.local"

        action, row_obj = _apply_prequal_row(existing, data)
        if action == "imported" and row_obj:
            session.add(row_obj)
            imported += 1
        else:
            updated += 1

        processed_ids.add(submission_id)

    refreshed = await _refresh_prequal_leads_from_disk(session, inbox, existing)
    updated += refreshed

    await session.commit()

    if processed_ids and index_path.is_file():
        updated_feed: list[tuple[dict, str]] = []
        for row, original in feed:
            if row and row.get("submission_id") in processed_ids:
                row = {**row, "processed": True}
                marked_processed += 1
            updated_feed.append((row, original))
        try:
            _write_index_feed(index_path, updated_feed)
        except OSError as exc:
            return {
                **_empty_stats(directory=str(inbox)),
                "imported": imported,
                "updated": updated,
                "skipped": skipped,
                "marked_processed": marked_processed,
                "error": f"Imported but failed to update index.jsonl: {exc}",
            }

    return {
        **_empty_stats(directory=str(inbox)),
        "imported": imported,
        "updated": updated,
        "skipped": skipped,
        "marked_processed": marked_processed,
    }


async def sync_pure_finance_submissions(session: AsyncSession, *, mode: str = "all") -> dict[str, Any]:
    """Run legacy and/or prequal inbox sync and merge stats."""
    if mode == "legacy":
        legacy = await sync_legacy_submissions(session)
        await session.commit()
        return legacy
    if mode == "prequal":
        return await sync_prequalification_inbox(session)

    legacy = await sync_legacy_submissions(session)
    await session.commit()
    prequal = await sync_prequalification_inbox(session)
    return _merge_stats(legacy, prequal)
