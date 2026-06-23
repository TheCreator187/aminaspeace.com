import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchMyProfile } from "../lib/api";
import { clearWeatherGeoCache, fetchWeather, type WeatherSnapshot } from "../lib/weather";

export function WeatherWidget({ compact = false }: { compact?: boolean }) {
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      let address: string | null = null;
      try {
        const profile = await fetchMyProfile();
        address = profile.address;
      } catch {
        /* profile optional for geolocation-only */
      }
      const data = await fetchWeather(address);
      setWeather(data);
    } catch (err) {
      setWeather(null);
      setError(err instanceof Error ? err.message : "Could not load weather");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function refreshLocation() {
    clearWeatherGeoCache();
    void load();
  }

  if (compact) {
    return (
      <div className="weather-widget weather-widget-compact" aria-live="polite">
        <div className="weather-widget-head">
          <span className="weather-widget-title">Local weather</span>
          <button type="button" className="weather-widget-refresh" onClick={refreshLocation} title="Refresh location">
            ↻
          </button>
        </div>
        {loading && <p className="weather-widget-muted">Loading…</p>}
        {!loading && weather && (
          <>
            <p className="weather-widget-temp">
              <span aria-hidden>{weather.icon}</span> {weather.temperatureF}°F
            </p>
            <p className="weather-widget-muted">{weather.condition}</p>
            <p className="weather-widget-location">{weather.locationLabel}</p>
          </>
        )}
        {!loading && error && (
          <div className="weather-widget-error">
            <p>{error}</p>
            <Link to="/profile" className="weather-widget-link">
              Update profile
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="weather-widget" aria-live="polite">
      <div className="weather-widget-head">
        <div>
          <p className="weather-widget-kicker">Local weather</p>
          <h2 className="weather-widget-heading">Conditions near you</h2>
        </div>
        <button type="button" className="weather-widget-refresh" onClick={refreshLocation} title="Refresh location">
          Refresh
        </button>
      </div>
      {loading && <p className="weather-widget-muted">Checking forecast…</p>}
      {!loading && weather && (
        <div className="weather-widget-body">
          <div className="weather-widget-main">
            <span className="weather-widget-icon" aria-hidden>
              {weather.icon}
            </span>
            <div>
              <p className="weather-widget-temp-lg">{weather.temperatureF}°F</p>
              <p className="weather-widget-condition">{weather.condition}</p>
              <p className="weather-widget-location">{weather.locationLabel}</p>
            </div>
          </div>
          <dl className="weather-widget-stats">
            <div>
              <dt>Feels like</dt>
              <dd>{weather.apparentF}°F</dd>
            </div>
            <div>
              <dt>Humidity</dt>
              <dd>{weather.humidity}%</dd>
            </div>
            <div>
              <dt>Wind</dt>
              <dd>{weather.windMph} mph</dd>
            </div>
          </dl>
        </div>
      )}
      {!loading && error && (
        <div className="weather-widget-error">
          <p>{error}</p>
          <Link to="/profile" className="weather-widget-link">
            Add address in My profile →
          </Link>
        </div>
      )}
      <p className="weather-widget-credit">Powered by Open-Meteo</p>
    </section>
  );
}
