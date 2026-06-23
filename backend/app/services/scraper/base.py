from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass
class RawLead:
    name: str
    website: str | None = None
    phone: str | None = None
    email: str | None = None
    city: str | None = None
    lat: float | None = None
    lon: float | None = None
    state: str | None = None
    industry: str | None = None
    employee_band: str | None = None
    revenue_band: str | None = None
    source: str = "unknown"
    source_id: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass
class SearchFilters:
    state: str
    city: str | None = None
    lat: float | None = None
    lon: float | None = None
    industry: str | None = None
    revenue_min: int | None = None
    revenue_max: int | None = None
    limit: int = 100
    radius_km: int = 20
    broad_discovery: bool = True
    deep_web_scan: bool = True
    statewide: bool = True
    owner_focus: bool = True
    small_business_only: bool = True
    statewide_cities: int = 12


class BaseAdapter(ABC):
    name: str = "base"

    @abstractmethod
    async def search(self, filters: SearchFilters) -> list[RawLead]:
        ...
