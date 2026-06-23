"""Free RDAP domain lookup — registrant org and contact hints."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlparse

import httpx

from app.core.config import settings


async def lookup_domain_rdap(domain: str, client: httpx.AsyncClient) -> dict[str, Any]:
    if not domain:
        return {}

    host = domain.lower().removeprefix("www.")
    if "." not in host:
        return {}

    try:
        r = await client.get(
            f"https://rdap.org/domain/{host}",
            timeout=10.0,
            headers={"User-Agent": settings.scraper_user_agent, "Accept": "application/rdap+json"},
        )
        if r.status_code >= 400:
            return {}
        data = r.json()
    except Exception:
        return {}

    result: dict[str, Any] = {"domain": host}
    for entity in data.get("entities") or []:
        roles = [r.lower() for r in (entity.get("roles") or [])]
        vcard = entity.get("vcardArray")
        if not vcard or len(vcard) < 2:
            continue
        fields = {row[0]: row[3] if len(row) > 3 else None for row in vcard[1] if isinstance(row, list)}

        if "registrant" in roles or "administrative" in roles:
            org = fields.get("org")
            fn = fields.get("fn")
            email = fields.get("email")
            tel = fields.get("tel")
            if org and not result.get("registrant_org"):
                result["registrant_org"] = str(org)[:200]
            if fn and not result.get("registrant_name"):
                result["registrant_name"] = str(fn)[:120]
            if email and not result.get("registrant_email"):
                result["registrant_email"] = str(email).split("mailto:")[-1][:120]
            if tel and not result.get("registrant_phone"):
                result["registrant_phone"] = str(tel)[:40]

    for ev in data.get("events") or []:
        if ev.get("eventAction") == "registration" and ev.get("eventDate"):
            result["domain_registered"] = ev["eventDate"][:10]
            break

    return result


def domain_from_url(url: str | None) -> str | None:
    if not url:
        return None
    u = url if "://" in url else f"https://{url}"
    try:
        host = urlparse(u).netloc.lower().removeprefix("www.")
        return host if host and "." in host else None
    except Exception:
        return None


def merge_rdap_contacts(enrichment: dict, rdap: dict) -> None:
    if not rdap:
        return
    enrichment["domain_whois"] = {k: v for k, v in rdap.items() if v and k != "domain"}

    contacts = list(enrichment.get("contacts") or [])
    seen = {c.get("name", "").lower() for c in contacts if c.get("name")}

    name = rdap.get("registrant_name")
    if name and name.lower() not in seen and "redacted" not in name.lower():
        contacts.append({"name": name, "title": "Domain registrant", "source": "rdap"})
        seen.add(name.lower())

    if contacts and not enrichment.get("contact_name"):
        enrichment["contact_name"] = contacts[0].get("name")
        if contacts[0].get("title"):
            enrichment["contact_title"] = contacts[0]["title"]
    enrichment["contacts"] = contacts[:10]
