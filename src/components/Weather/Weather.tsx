import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getWeather,
  locate,
  locationSchema,
  searchCities,
  type Weather as WeatherData,
  type WeatherLocation,
} from "../../services/weather";
import { readSetting, writeSetting } from "../../services/storage";
import { host } from "../../host";
import {
  weatherSnapshotSchema,
  type ResolvedLocation,
} from "../../shared/weather";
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
export function Weather({
  onAvailability,
}: {
  onAvailability?: (
    status: "available" | "unavailable" | "no-location" | undefined,
  ) => void;
} = {}) {
  const context = useSyncExternalStore(host.subscribe, host.getSnapshot);
  const [selected, setSelected] = useState<ResolvedLocation | null>(() => {
    const saved = savedLocation();
    return saved ? { ...saved, source: "manual" } : null;
  });
  const [runtime, setRuntime] = useState(context.shellStatus);
  const hostResult = useRef(context.shellStatus);
  const location =
    selected?.source === "manual" ? selected : (runtime?.location ?? selected);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [savedForecast, setSavedForecast] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const requestVersion = useRef(0);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<WeatherLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [geoBusy, setGeoBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const searchAbort = useRef<AbortController | null>(null);
  const version = useRef(0);
  const availability =
    loading || (host.mode === "mcp" && !runtime && !savedForecast)
      ? undefined
      : error
        ? "unavailable"
        : weather
          ? "available"
          : location
            ? "unavailable"
            : "no-location";
  useEffect(() => {
    onAvailability?.(availability);
  }, [onAvailability, availability]);
  useEffect(() => {
    if (
      !context.shellStatus ||
      context.shellStatus.cities ||
      context.shellStatus.location?.source === "manual" ||
      context.shellStatus.location?.source === "browser"
    )
      return;
    hostResult.current = context.shellStatus;
    if (selected?.source !== "manual") {
      setRuntime(context.shellStatus);
      setWeather(context.shellStatus.weather?.current ?? null);
      setSavedForecast(false);
      setError(
        context.shellStatus.weatherStatus === "unavailable"
          ? "Weather unavailable for now."
          : "",
      );
    }
  }, [context.shellStatus]);
  async function refresh(target = selected) {
    const run = ++requestVersion.current;
    setLoading(true);
    try {
      if (host.mode === "mcp") {
        const data = await host.weatherRequest!({
          location: target ?? undefined,
        });
        if (run !== requestVersion.current) return;
        setRuntime(data);
        setWeather(data.weather?.current ?? null);
        setSavedForecast(false);
        setError(
          data.weatherStatus === "unavailable"
            ? "Weather unavailable for now."
            : "",
        );
        if (data.location?.source === "host" || !target)
          hostResult.current = data;
        if (target?.source === "manual" && data.weather)
          writeSetting("manualWeather", JSON.stringify(data.weather));
      } else if (target) {
        const data = await getWeather(target);
        if (run !== requestVersion.current) return;
        setWeather(data);
        setSavedForecast(false);
        setError("");
      }
    } catch {
      if (run === requestVersion.current)
        setError("Weather unavailable for now.");
    } finally {
      if (run === requestVersion.current) setLoading(false);
    }
  }
  useEffect(() => {
    if (host.mode === "mcp") {
      // Initial result is pushed by the host. Never repeat its tool call on mount.
      // A server cannot read iframe localStorage: keep manual precedence using only
      // a previously saved manual forecast, then let the user explicitly refresh.
      if (selected?.source === "manual") {
        try {
          const cached = weatherSnapshotSchema.safeParse(
            JSON.parse(readSetting("manualWeather") ?? "null"),
          );
          setWeather(
            cached.success &&
              cached.data.location.source === "manual" &&
              cached.data.location.latitude === selected.latitude &&
              cached.data.location.longitude === selected.longitude
              ? cached.data.current
              : null,
          );
          setSavedForecast(true);
        } catch {
          setWeather(null);
        }
      }
      return;
    }
    if (!selected) {
      setWeather(null);
      setError("");
      return;
    }
    void refresh(selected);
    return () => {
      requestVersion.current++;
    };
    // Requests follow standalone location changes only; MCP refresh is explicit.
  }, [selected]);
  useEffect(() => {
    if (editing) dialog.current?.showModal();
    else dialog.current?.close();
  }, [editing]);
  useEffect(
    () => () => {
      version.current++;
      requestVersion.current++;
      searchAbort.current?.abort();
    },
    [],
  );
  function choose(
    city: WeatherLocation | null,
    source: "manual" | "browser" = "manual",
  ) {
    version.current++;
    searchAbort.current?.abort();
    requestVersion.current++;
    const target = city ? { ...city, source } : null;
    setSelected(target);
    if (host.mode === "mcp") {
      if (target) void refresh(target);
      else {
        setRuntime(hostResult.current);
        setWeather(hostResult.current?.weather?.current ?? null);
        setSavedForecast(false);
        setError(
          hostResult.current?.weatherStatus === "unavailable"
            ? "Weather unavailable for now."
            : "",
        );
        setLoading(false);
      }
    }
    if (city) {
      setWeather(null);
      setError("");
    }
    if (!city) writeSetting("manualWeather", null);
    writeSetting(
      "location",
      city && source === "manual" ? JSON.stringify(city) : null,
    );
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
      let results: WeatherLocation[];
      if (host.mode === "mcp") {
        const data = await host.weatherRequest!({ cityQuery: query.trim() });
        if (data.weatherStatus === "unavailable")
          throw new Error("City search unavailable");
        results = data.cities ?? [];
      } else results = await searchCities(query.trim(), abort.signal);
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
      if (run === version.current) choose(city, "browser");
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
      <div className="weather-actions">
        <button
          className="text-button location-button"
          aria-label={location?.name ?? "Set location"}
          title={location?.name ?? "Set location"}
          onClick={() => {
            setSearching(false);
            setSearchError("");
            setEditing(true);
          }}
        >
          <span className="location-name">
            {location?.name ?? "Set location"}
          </span>{" "}
          <span className="location-arrow" aria-hidden="true">
            ↗
          </span>
        </button>
        <button
          className="text-button refresh-button"
          aria-label="Refresh"
          title="Refresh weather"
          disabled={loading || (host.mode === "mcp" && !context.ready)}
          onClick={() => void refresh()}
        >
          <span className="desktop-copy">Refresh</span>
          <span className="mobile-copy" aria-hidden="true">
            ↻
          </span>
        </button>
      </div>
      {error && (
        <p className="weather-error" role="status">
          {weather ? "Last available forecast · " : ""}
          {error}{" "}
          <button className="text-button" onClick={() => void refresh()}>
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
          {savedForecast
            ? "Last forecast · Open-Meteo"
            : "Weather by Open-Meteo"}
        </a>
      )}
      <dialog
        ref={dialog}
        className="location-dialog"
        onCancel={() => {
          version.current++;
          requestVersion.current++;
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
