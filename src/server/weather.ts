import { z } from "zod";
import { statusSchema, type StatusInput } from "../shared/protocol.js";
import {
  weatherCoordinates,
  type ResolvedLocation,
  type WeatherProvider,
} from "../shared/weather.js";
import { createWeatherProvider } from "../services/weather.js";

// The installed OpenAI Extensions 0.1.0 exports no userLocation type.
// MCP SDK request metadata is an unknown-valued map: validate this optional hint.
export const hostLocationSchema = z.object({
  city: z.string().trim().min(1).max(200).optional(),
  region: z.string().trim().min(1).max(200).optional(),
  country: z.string().trim().min(1).max(200).optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export async function shellStatus(
  input: StatusInput,
  metadata?: Record<string, unknown>,
  provider: WeatherProvider = createWeatherProvider(),
  signal?: AbortSignal,
) {
  signal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
    : AbortSignal.timeout(8000);
  let location: ResolvedLocation | null =
    input.location?.source === "manual" ? input.location : null;
  const base = { name: "AULOS Shell", version: "0.1.0", status: "ready" };
  if (input.connectionOnly) return statusSchema.parse(base);
  if (input.cityQuery) {
    // Search failure is isolated from shell/connection readiness too.
    try {
      return statusSchema.parse({
        ...base,
        cities: await provider.searchCities(input.cityQuery, signal),
      });
    } catch {
      return statusSchema.parse({
        ...base,
        weatherStatus: "unavailable",
        cities: [],
      });
    }
  }
  const parsed = hostLocationSchema.safeParse(
    metadata?.["openai/userLocation"],
  );
  const hint = parsed.success ? parsed.data : null;
  try {
    if (
      !location &&
      hint &&
      (hint.city ||
        (hint.latitude !== undefined && hint.longitude !== undefined))
    ) {
      let latitude = hint.latitude;
      let longitude = hint.longitude;
      if (latitude === undefined || longitude === undefined) {
        if (!hint.city) return statusSchema.parse(base);
        const cities = await provider.searchCities(hint.city, signal);
        const matches = cities.filter(
          (city) =>
            (city.city ?? city.name.split(",")[0]).toLowerCase() ===
              hint.city!.toLowerCase() &&
            (!hint.country ||
              [city.country, city.countryCode].some(
                (value) => value?.toLowerCase() === hint.country!.toLowerCase(),
              )) &&
            (!hint.region ||
              city.region?.toLowerCase() === hint.region.toLowerCase()),
        );
        if (!matches.length && input.location)
          return shellStatus(input, undefined, provider, signal);
        if (!matches.length)
          return statusSchema.parse({ ...base, weatherStatus: "unavailable" });
        // City-centre weather coordinates, not inferred precise user coordinates.
        latitude = matches[0].latitude;
        longitude = matches[0].longitude;
      }
      location = {
        ...hint,
        latitude,
        longitude,
        source: "host",
        name:
          [hint.city, hint.region, hint.country].filter(Boolean).join(", ") ||
          "Nearby weather",
      };
    }
    location ??= input.location ?? null;
    if (!location) return statusSchema.parse(base);
    if (location.source !== "manual") {
      location = {
        ...location,
        ...weatherCoordinates(location.latitude, location.longitude),
      };
    }
    const current = await provider.getWeather(location, signal);
    return statusSchema.parse({
      ...base,
      location,
      weatherStatus: "available",
      weather: { location, current, updatedAt: new Date().toISOString() },
    });
  } catch {
    // No location logging, persistence, analytics, or shared cache.
    return statusSchema.parse({
      ...base,
      location,
      weatherStatus: "unavailable",
    });
  }
}
