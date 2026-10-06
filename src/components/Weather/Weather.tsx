import { useEffect, useRef, useState } from "react";
import {
  getWeather,
  locate,
  locationSchema,
  searchCities,
  type Weather as WeatherData,
  type WeatherLocation,
} from "../../services/weather";
import { readSetting, writeSetting } from "../../services/storage";
function savedLocation(): WeatherLocation | null {
  try {
    const data = locationSchema.safeParse(
      JSON.parse(readSetting("location") ?? "null"),
    );
    return data.success ? data.data : null;
  } catch {
    return null;
  }
}
export function Weather() {
  const [location, setLocation] = useState(savedLocation);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<WeatherLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [geoBusy, setGeoBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const searchAbort = useRef<AbortController | null>(null);
  const version = useRef(0);
  useEffect(() => {
    if (!location) {
      setWeather(null);
      setError("");
      return;
    }
    const abort = new AbortController();
    const refresh = async () => {
      setLoading(true);
      try {
        const data = await getWeather(location, abort.signal);
        if (!abort.signal.aborted) {
          setWeather(data);
          setError("");
        }
      } catch {
        if (!abort.signal.aborted) setError("Weather unavailable for now.");
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    };
    void refresh();
    const interval = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 900000);
    return () => {
      abort.abort();
      clearInterval(interval);
    };
  }, [location, revision]);
  useEffect(() => {
    if (editing) dialog.current?.showModal();
    else dialog.current?.close();
  }, [editing]);
  useEffect(
    () => () => {
      version.current++;
      searchAbort.current?.abort();
    },
    [],
  );
  function choose(city: WeatherLocation | null) {
    version.current++;
    searchAbort.current?.abort();
    setLocation(city);
    setWeather(null);
    writeSetting("location", city ? JSON.stringify(city) : null);
    setEditing(false);
    setCities([]);
    setSearchError("");
  }
  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    searchAbort.current?.abort();
    const abort = new AbortController();
    searchAbort.current = abort;
    const run = ++version.current;
    setSearching(true);
    setSearchError("");
    setCities([]);
    try {
      const results = await searchCities(query.trim(), abort.signal);
      if (run === version.current) {
        setCities(results);
        if (!results.length)
          setSearchError("No city found. Try a longer name.");
      }
    } catch {
      if (run === version.current && !abort.signal.aborted)
        setSearchError("City search unavailable. Please try again.");
    } finally {
      if (run === version.current) setSearching(false);
    }
  }
  async function geolocation() {
    const run = ++version.current;
    searchAbort.current?.abort();
    setGeoBusy(true);
    setSearchError("");
    try {
      const city = await locate();
      if (run === version.current) choose(city);
    } catch (error) {
      if (run === version.current)
        setSearchError(
          error instanceof Error ? error.message : "Search for a city instead.",
        );
    } finally {
      setGeoBusy(false);
    }
  }
  return (
    <section className="weather" aria-label="Weather" aria-busy={loading}>
      <div className="weather-symbol" aria-hidden="true">
        {weather?.condition === "Clear sky" ? "☼" : "☁"}
      </div>
      {weather ? (
        <>
          <p className="temperature">
            {Math.round(weather.temperature)}
            <span>°C</span>
          </p>
          <p className="condition">{weather.condition}</p>
          <p className="weather-details">
            H {Math.round(weather.high)}° <span> / </span> L{" "}
            {Math.round(weather.low)}°
            {weather.rain !== null && (
              <>
                <span> · </span>
                {weather.rain}% rain
              </>
            )}
          </p>
          {weather.precipitation > 0 && (
            <p className="weather-details">{weather.precipitation} mm now</p>
          )}
        </>
      ) : (
        <>
          <p className="weather-title">
            <span className="mobile-copy">Weather</span>
            <span className="desktop-copy">
              {location
                ? loading
                  ? "Looking outside…"
                  : "A pause in the forecast"
                : "A window to your weather"}
            </span>
          </p>
          <p className="weather-details">
            <span className="mobile-copy">
              {location
                ? loading
                  ? "Updating…"
                  : "Forecast unavailable"
                : "Choose a place"}
            </span>
            <span className="desktop-copy">
              {location
                ? "Your time keeps moving."
                : "Choose a place to begin."}
            </span>
          </p>
        </>
      )}
      <button
        className="text-button location-button"
        onClick={() => {
          setSearching(false);
          setSearchError("");
          setEditing(true);
        }}
      >
        {location?.name ?? "Set location"} <span aria-hidden="true">↗</span>
      </button>
      {error && (
        <p className="weather-error" role="status">
          {weather ? "Last available forecast · " : ""}
          {error}{" "}
          <button
            className="text-button"
            onClick={() => setRevision((value) => value + 1)}
          >
            Retry
          </button>
        </p>
      )}
      {weather && (
        <a
          className="weather-credit"
          href="https://open-meteo.com/"
          target="_blank"
          rel="noreferrer"
        >
          Weather by Open-Meteo
        </a>
      )}
      <dialog
        ref={dialog}
        className="location-dialog"
        onCancel={() => {
          version.current++;
          searchAbort.current?.abort();
          setEditing(false);
        }}
        onClose={() => setEditing(false)}
      >
        <div className="dialog-heading">
          <h2>Your weather, somewhere.</h2>
          <button
            aria-label="Close location settings"
            onClick={() => {
              version.current++;
              searchAbort.current?.abort();
              setEditing(false);
            }}
          >
            ×
          </button>
        </div>
        <p>
          Choose a city, or share your location once. Saved only in this
          browser. Coordinates go directly to Open-Meteo.
        </p>
        <form onSubmit={(event) => void search(event)}>
          <label htmlFor="city">City</label>
          <div className="search-row">
            <input
              id="city"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a city"
              minLength={2}
              maxLength={100}
              required
              autoComplete="off"
            />
            <button className="solid-button" disabled={searching || geoBusy}>
              {searching ? "Searching…" : "Search"}
            </button>
          </div>
        </form>
        <ul className="city-results">
          {cities.map((city) => (
            <li key={`${city.latitude},${city.longitude}`}>
              <button onClick={() => choose(city)}>
                {city.name}
                <span>↗</span>
              </button>
            </li>
          ))}
        </ul>
        {searchError && (
          <p role="status" className="search-error">
            {searchError}
          </p>
        )}
        <div className="dialog-actions">
          <button
            className="text-button"
            disabled={geoBusy || searching}
            onClick={() => void geolocation()}
          >
            {geoBusy ? "Locating…" : "Use my location"}
          </button>
          {location && (
            <button className="text-button" onClick={() => choose(null)}>
              Forget location
            </button>
          )}
        </div>
      </dialog>
    </section>
  );
}
