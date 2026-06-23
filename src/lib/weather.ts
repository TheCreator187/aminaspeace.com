/** Weather via CRM API (Open-Meteo + geocoding proxied server-side). */

import { getAuthToken } from "./auth";

export type WeatherSnapshot = {
  locationLabel: string;
  temperatureF: number;
  apparentF: number;
  humidity: number;
  windMph: number;
  condition: string;
  icon: string;
};

type WeatherApiOut = {
  location_label: string;
  temperature_f: number;
  apparent_f: number;
  humidity: number;
  wind_mph: number;
  condition: string;
  icon: string;
};

type GeoCoords = { lat: number; lon: number; label: string };

const GEO_CACHE_KEY = "amina_weather_geo";

function readGeoCache(): GeoCoords | null {
  try {
    const raw = sessionStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GeoCoords;
    if (typeof parsed.lat === "number" && typeof parsed.lon === "number") return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

function writeGeoCache(coords: GeoCoords) {
  sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(coords));
}

function geolocate(): Promise<GeoCoords> {
  const cached = readGeoCache();
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: GeoCoords = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: "Your location",
        };
        writeGeoCache(coords);
        resolve(coords);
      },
      (err) => reject(err),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 900_000 },
    );
  });
}

async function fetchWeatherApi(params: URLSearchParams): Promise<WeatherSnapshot> {
  const token = getAuthToken();
  const headers: HeadersInit = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`/api/v1/weather?${params.toString()}`, { headers });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  const raw = await r.text();
  if (!r.ok) {
    try {
      const parsed = JSON.parse(raw) as { detail?: string };
      throw new Error(typeof parsed.detail === "string" ? parsed.detail : "Weather unavailable");
    } catch (e) {
      if (e instanceof Error && e.message !== "Weather unavailable") throw e;
      throw new Error("Weather unavailable right now");
    }
  }
  const data = JSON.parse(raw) as WeatherApiOut;
  return {
    locationLabel: data.location_label,
    temperatureF: data.temperature_f,
    apparentF: data.apparent_f,
    humidity: data.humidity,
    windMph: data.wind_mph,
    condition: data.condition,
    icon: data.icon,
  };
}

export async function fetchWeather(profileAddress?: string | null): Promise<WeatherSnapshot> {
  try {
    const coords = await geolocate();
    const params = new URLSearchParams({
      latitude: String(coords.lat),
      longitude: String(coords.lon),
    });
    const result = await fetchWeatherApi(params);
    writeGeoCache({ lat: coords.lat, lon: coords.lon, label: result.locationLabel });
    return result;
  } catch {
    /* fall through to profile address */
  }

  if (profileAddress?.trim()) {
    const params = new URLSearchParams({ address: profileAddress.trim() });
    return fetchWeatherApi(params);
  }

  throw new Error("Enable location access or add your address in My profile.");
}

export function clearWeatherGeoCache() {
  sessionStorage.removeItem(GEO_CACHE_KEY);
}
