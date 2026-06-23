"""Per-state Secretary of State data source catalog."""

from __future__ import annotations

from dataclasses import dataclass, replace
from enum import Enum


class IngestMethod(str, Enum):
    BULK_CSV = "bulk_csv"
    OPEN_DATA = "open_data"
    API = "api"
    SCRAPE = "scrape"
    AGGREGATOR = "aggregator"


@dataclass(frozen=True)
class StateRegistrySource:
    state_code: str
    sos_name: str
    primary_method: IngestMethod
    fallback_methods: tuple[IngestMethod, ...]
    bulk_available: bool
    notes: str
    sos_url: str | None = None


STATE_REGISTRY_CATALOG: dict[str, StateRegistrySource] = {
    "TX": StateRegistrySource("TX", "Texas Secretary of State", IngestMethod.BULK_CSV, (IngestMethod.API,), True, "SOSDirect bulk; nightly batch.", "https://www.sos.state.tx.us/corp/sosda/index.shtml"),
    "CA": StateRegistrySource("CA", "California Secretary of State", IngestMethod.BULK_CSV, (IngestMethod.SCRAPE,), True, "data.ca.gov bulk entities.", "https://bizfileonline.sos.ca.gov/"),
    "CO": StateRegistrySource("CO", "Colorado Secretary of State", IngestMethod.OPEN_DATA, (IngestMethod.API,), True, "Free bulk downloads.", "https://www.coloradosos.gov/"),
    "FL": StateRegistrySource("FL", "Florida Sunbiz", IngestMethod.BULK_CSV, (IngestMethod.SCRAPE,), True, "Quarterly data files.", "https://dos.fl.gov/sunbiz/"),
    "NY": StateRegistrySource("NY", "NY Department of State", IngestMethod.SCRAPE, (IngestMethod.OPEN_DATA,), False, "No free bulk; OSM + RDAP + website scan.", "https://apps.dos.ny.gov/publicInquiry/"),
    "DE": StateRegistrySource("DE", "Delaware Corp", IngestMethod.SCRAPE, (IngestMethod.OPEN_DATA,), False, "Agent-only filings common.", "https://icis.corp.delaware.gov/"),
    "WY": StateRegistrySource("WY", "Wyoming SOS", IngestMethod.SCRAPE, (IngestMethod.OPEN_DATA,), False, "Privacy state.", "https://wyobiz.wyo.gov/"),
}

_DEFAULT = StateRegistrySource("XX", "State SOS", IngestMethod.OPEN_DATA, (IngestMethod.SCRAPE,), False, "OSM + RDAP + website scan until bulk wired.")


def source_for_state(state_code: str) -> StateRegistrySource:
    return STATE_REGISTRY_CATALOG.get(state_code.upper()) or replace(_DEFAULT, state_code=state_code.upper())


def states_with_bulk_download() -> list[str]:
    return [c for c, s in STATE_REGISTRY_CATALOG.items() if s.bulk_available]
