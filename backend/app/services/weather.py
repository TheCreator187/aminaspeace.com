"""Open-Meteo weather + geocoding (server-side to avoid browser CORS)."""

from __future__ import annotations

import httpx

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
REVERSE_URL = "https://api.bigdatacloud.net/data/reverse-geocode-client"


def wmo_label(code: int) -> tuple[str, str]:
    if code == 0:
        return "Clear", "☀️"
    if code <= 3:
        labels = {1: "Mostly clear", 2: "Partly cloudy", 3: "Cloudy"}
        icons = {1: "⛅", 2: "⛅", 3: "☁️"}
        return labels.get(code, "Cloudy"), icons.get(code, "⛅")
    if code <= 48:
        return "Fog", "🌫️"
    if code <= 57:
        return "Drizzle", "🌦️"
    if code <= 67:
        return "Rain", "🌧️"
    if code <= 77:
        return "Snow", "❄️"
    if code <= 82:
        return "Showers", "🌦️"
    if code <= 86:
        return "Snow showers", "🌨️"
    if code >= 95:
        return "Thunderstorm", "⛈️"
    return "Weather", "🌡️"


def address_query(address: str) -> str:
    parts = [p.strip() for p in address.replace("\n", ",").split(",") if p.strip()]
    if not parts:
        return address.strip()
    return parts[-1] if parts else address.strip()


async def geocode_search(query: str) -> tuple[float, float, str] | None:
    q = query.strip()
    if len(q) < 2:
        return None
    async with httpx.AsyncClient(timeout=12.0) as client:
        r = await client.get(
            GEOCODING_URL,
            params={"name": q, "count": 1, "language": "en", "format": "json"},
        )
        if r.status_code != 200:
            return None
        data = r.json()
    hit = (data.get("results") or [None])[0]
    if not hit:
        return None
    label = ", ".join(x for x in [hit.get("name"), hit.get("admin1"), hit.get("country_code")] if x)
    return float(hit["latitude"]), float(hit["longitude"]), label or q


async def reverse_label(lat: float, lon: float) -> str:
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            r = await client.get(
                REVERSE_URL,
                params={"latitude": lat, "longitude": lon, "localityLanguage": "en"},
            )
            if r.status_code != 200:
                return "Your location"
            data = r.json()
        city = data.get("city") or data.get("locality")
        region = data.get("principalSubdivision")
        label = ", ".join(x for x in [city, region] if x)
        return label or "Your location"
    except Exception:
        return "Your location"


async def fetch_weather(
    *,
    latitude: float | None = None,
    longitude: float | None = None,
    address: str | None = None,
) -> dict:
    label = "Your location"
    lat = latitude
    lon = longitude

    if lat is None or lon is None:
        if address and address.strip():
            hit = await geocode_search(address_query(address))
            if not hit:
                raise ValueError("Could not find that address — check My profile or enable location.")
            lat, lon, label = hit
        else:
            raise ValueError("Enable location access or add your address in My profile.")

    if label == "Your location":
        label = await reverse_label(lat, lon)

    async with httpx.AsyncClient(timeout=12.0) as client:
        r = await client.get(
            FORECAST_URL,
            params={
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
                "temperature_unit": "fahrenheit",
                "wind_speed_unit": "mph",
                "timezone": "auto",
            },
        )
        if r.status_code != 200:
            raise ValueError("Weather unavailable right now")
        data = r.json()

    cur = data.get("current") or {}
    temp = cur.get("temperature_2m")
    if temp is None:
        raise ValueError("Weather data incomplete")

    condition, icon = wmo_label(int(cur.get("weather_code") or 0))
    return {
        "location_label": label,
        "temperature_f": round(float(temp)),
        "apparent_f": round(float(cur.get("apparent_temperature") or temp)),
        "humidity": round(float(cur.get("relative_humidity_2m") or 0)),
        "wind_mph": round(float(cur.get("wind_speed_10m") or 0)),
        "condition": condition,
        "icon": icon,
    }
