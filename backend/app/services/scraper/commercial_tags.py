"""Shared OSM tag filters for commercial business discovery."""

# Commercial amenity types (excludes schools, parking, benches, etc.)
BUSINESS_AMENITIES = (
    "restaurant", "cafe", "fast_food", "bar", "pub", "food_court", "ice_cream",
    "bank", "pharmacy", "clinic", "doctors", "dentist", "veterinary",
    "gym", "fitness_centre", "spa", "beauty_salon", "hairdresser",
    "car_rental", "car_wash", "fuel", "marketplace", "nightclub",
    "cinema", "theatre", "arts_centre", "biergarten", "bbq", "biergarten",
    "hotel", "motel", "hostel", "guest_house", "chalet",
    "bureau_de_change", "money_transfer", "insurance", "travel_agency",
    "lawyer", "accountant", "estate_agent", "employment_agency",
    "studio", "music_school",  # music_school is borderline — drop it
)

def _commercial_selectors(lat: float, lon: float, radius_m: int) -> list[str]:
    parts: list[str] = []
    r, la, lo = radius_m, lat, lon
    for kind in ("shop", "office", "craft", "tourism", "healthcare", "industrial"):
        parts.append(f'node(around:{r},{la},{lo})["{kind}"];')
        parts.append(f'way(around:{r},{la},{lo})["{kind}"];')
    for amenity in BUSINESS_AMENITIES:
        if amenity == "music_school":
            continue
        parts.append(f'node(around:{r},{la},{lo})["amenity"="{amenity}"];')
        parts.append(f'way(around:{r},{la},{lo})["amenity"="{amenity}"];')
    parts.append(f'node(around:{r},{la},{lo})["landuse"="commercial"];')
    parts.append(f'way(around:{r},{la},{lo})["landuse"="commercial"];')
    parts.append(f'node(around:{r},{la},{lo})["building"="commercial"];')
    parts.append(f'way(around:{r},{la},{lo})["building"="commercial"];')
    parts.append(f'node(around:{r},{la},{lo})["building"="retail"];')
    parts.append(f'way(around:{r},{la},{lo})["building"="retail"];')
    return parts

COMMERCIAL_AREA_SELECTORS = []  # built dynamically via build_commercial_selectors

def build_commercial_selectors(lat: float, lon: float, radius_m: int) -> list[str]:
    return _commercial_selectors(lat, lon, radius_m)

# Legacy
BROAD_COMMERCIAL_TAGS = ['["shop"]', '["office"]', '["craft"]', '["amenity"="restaurant"]']

NON_BUSINESS_AMENITIES = frozenset({
    "bench", "waste_basket", "drinking_water", "fountain", "toilets", "recycling",
    "bicycle_parking", "parking", "parking_space", "motorcycle_parking",
    "charging_station", "clock", "shelter", "post_box", "telephone", "vending_machine",
    "school", "kindergarten", "college", "university", "library",
    "fire_station", "police", "townhall", "courthouse", "place_of_worship",
})

NON_BUSINESS_OFFICE = frozenset({
    "government", "government_agency", "diplomatic", "ngo", "association", "religion",
})

NON_BUSINESS_BUILDING = frozenset({"school", "church", "cathedral", "chapel", "public"})
