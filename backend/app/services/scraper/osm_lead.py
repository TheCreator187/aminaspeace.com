"""Shared OSM element → RawLead parsing with owner contact extraction."""

from __future__ import annotations

from app.core.compliance import sanitize_record
from app.services.scraper.base import RawLead
from app.services.scraper.commercial_tags import NON_BUSINESS_AMENITIES, NON_BUSINESS_BUILDING, NON_BUSINESS_OFFICE
from app.services.scraper.state_grid import normalize_state_code

# Skip only unmistakable national chains (brand tag present)
MEGA_CHAIN_BRANDS = frozenset({
    "mcdonald's", "mcdonalds", "starbucks", "walmart", "subway", "7-eleven",
    "cvs", "walgreens", "dunkin'", "dunkin", "target", "costco", "home depot",
    "lowe's", "lowes", "best buy", "apple", "chase", "bank of america",
})


def _owner_from_osm(tags: dict) -> tuple[str | None, str | None]:
    name = tags.get("operator") or tags.get("contact:name") or tags.get("owner")
    title = tags.get("contact:title") or ("Owner" if tags.get("operator") else None)
    return name, title


def _is_non_business(tags: dict) -> bool:
    amenity = (tags.get("amenity") or "").lower()
    if amenity in NON_BUSINESS_AMENITIES:
        return True
    office = (tags.get("office") or "").lower()
    if office in NON_BUSINESS_OFFICE:
        return True
    building = (tags.get("building") or "").lower()
    if building in NON_BUSINESS_BUILDING:
        return True
    if tags.get("shop") == "vacant" or tags.get("disused:shop"):
        return True
    name = (tags.get("name") or "").lower()
    if any(x in name for x in (" elementary school", " middle school", " high school", " school district")):
        return True
    return False


def element_to_lead(
    el: dict,
    *,
    city: str,
    state_code: str,
    source: str,
    source_prefix: str,
    extra_base: dict | None = None,
) -> RawLead | None:
    tags_map = el.get("tags") or {}
    if _is_non_business(tags_map):
        return None

    name = tags_map.get("name") or tags_map.get("brand") or tags_map.get("operator")
    if not name or len(name) < 2 or name.strip().isdigit():
        return None

    brand = (tags_map.get("brand") or "").lower().strip()
    if brand and brand in MEGA_CHAIN_BRANDS:
        return None

    search_state = normalize_state_code(state_code) or state_code
    addr_state = tags_map.get("addr:state")
    if addr_state:
        norm = normalize_state_code(addr_state)
        # Only reject when OSM explicitly tags a different US state
        if norm and search_state and norm != search_state:
            return None

    center = el.get("center") or {}
    website = tags_map.get("website") or tags_map.get("contact:website")
    if website and ".example" in website:
        website = None

    owner_name, owner_title = _owner_from_osm(tags_map)
    cat = (
        tags_map.get("shop")
        or tags_map.get("office")
        or tags_map.get("craft")
        or tags_map.get("amenity")
        or tags_map.get("tourism")
        or tags_map.get("healthcare")
        or "commercial"
    )

    raw = sanitize_record({
        "name": name,
        "website": website,
        "phone": tags_map.get("phone") or tags_map.get("contact:phone") or tags_map.get("contact:mobile"),
        "email": tags_map.get("email") or tags_map.get("contact:email"),
        "city": tags_map.get("addr:city") or city,
        "state": search_state,
    })

    extra: dict = {
        "lat": center.get("lat") or el.get("lat"),
        "lon": center.get("lon") or el.get("lon"),
        "category": cat,
        "brand": tags_map.get("brand"),
        "street": tags_map.get("addr:street"),
        "postcode": tags_map.get("addr:postcode"),
        **(extra_base or {}),
    }
    if owner_name:
        extra["contact_name"] = owner_name
        extra["contact_title"] = owner_title
        extra["owner_first"] = True
        extra["contacts"] = [{"name": owner_name, "title": owner_title or "Owner", "source": "osm"}]

    return RawLead(
        name=raw["name"],
        website=raw.get("website"),
        phone=raw.get("phone"),
        email=raw.get("email"),
        city=raw.get("city"),
        state=search_state,
        industry=cat,
        source=source,
        source_id=f"{source_prefix}/{el.get('type')}/{el.get('id')}",
        extra=extra,
    )
