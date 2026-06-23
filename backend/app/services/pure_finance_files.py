"""Serve prequalification inbox uploads for CRM review."""

from __future__ import annotations

import mimetypes
import re
from pathlib import Path

from app.core.config import settings

PREQUAL_PREFIX = "prequalification/"
SUBMISSION_RE = re.compile(r"^prequalification/([^/]+)/crm\.json$")

FILE_LABELS: dict[str, str] = {
    "bank_statement_1": "Bank statement (month 1)",
    "bank_statement_2": "Bank statement (month 2)",
    "bank_statement_3": "Bank statement (month 3)",
    "bank_statement_4": "Bank statement (month 4)",
    "voided_check": "Voided check",
    "owner_id": "Owner ID",
    "co_owner_id": "Co-owner ID",
    "owner_signature": "Owner signature",
    "co_owner_signature": "Co-owner signature",
}


def submission_id_from_external_file(external_file: str) -> str | None:
    m = SUBMISSION_RE.match(external_file.strip())
    return m.group(1) if m else None


def is_prequal_application(external_file: str) -> bool:
    return external_file.startswith(PREQUAL_PREFIX)


def _label_for_relative(relative: str) -> str:
    base = Path(relative).name
    stem = Path(base).stem
    for key, label in FILE_LABELS.items():
        if stem == key or stem.startswith(f"{key}_"):
            return label
    return stem.replace("_", " ").title()


def _file_kind(relative: str) -> str:
    ext = Path(relative).suffix.lower()
    if ext in {".jpg", ".jpeg", ".png", ".gif", ".webp"}:
        return "image"
    if ext == ".pdf":
        return "pdf"
    return "other"


def attachments_from_payload(external_file: str, raw_payload: dict | None) -> list[dict]:
    if not is_prequal_application(external_file) or not raw_payload:
        return []
    seen: set[str] = set()
    out: list[dict] = []

    def add(relative: str) -> None:
        rel = relative.strip().lstrip("/")
        if not rel.startswith("files/") or ".." in rel or rel in seen:
            return
        seen.add(rel)
        out.append({
            "name": _label_for_relative(rel),
            "relative": rel,
            "kind": _file_kind(rel),
        })

    for item in raw_payload.get("files") or []:
        if isinstance(item, dict):
            add(str(item.get("relative") or ""))
        elif isinstance(item, str):
            add(item)

    lead = raw_payload.get("lead_json")
    if isinstance(lead, dict):
        uploads = lead.get("uploads")
        if isinstance(uploads, dict):
            for rel in uploads.values():
                if isinstance(rel, str):
                    add(rel)

    signatures = raw_payload.get("signatures")
    if isinstance(signatures, dict):
        for rel in signatures.values():
            if isinstance(rel, str) and rel.startswith("files/"):
                add(rel)

    uploads = raw_payload.get("uploads")
    if isinstance(uploads, dict):
        for rel in uploads.values():
            if isinstance(rel, str):
                add(rel)

    return out


def resolve_attachment_path(external_file: str, relative: str) -> Path | None:
    submission_id = submission_id_from_external_file(external_file)
    if not submission_id:
        return None
    rel = relative.strip().lstrip("/")
    if not rel.startswith("files/") or ".." in rel.split("/"):
        return None
    inbox = Path(settings.pure_finance_prequal_inbox_dir)
    path = (inbox / "leads" / submission_id / rel).resolve()
    lead_root = (inbox / "leads" / submission_id).resolve()
    if not str(path).startswith(str(lead_root)) or not path.is_file():
        return None
    return path


def guess_media_type(path: Path) -> str:
    mime, _ = mimetypes.guess_type(str(path))
    return mime or "application/octet-stream"
