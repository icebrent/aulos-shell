import { z } from "zod";
import { weatherCoordinates } from "../shared/weather.js";
import type {
  Weather,
  WeatherLocation,
  WeatherProvider,
} from "../shared/weather.js";
export { locationSchema } from "../shared/weather.js";
export type { Weather, WeatherLocation } from "../shared/weather.js";
const forecastSchema = z.object({
  current: z.object({
    temperature_2m: z.number(),
    weather_code: z.number(),
    precipitation: z.number(),
  }),
  daily: z.object({
    temperature_2m_max: z.array(z.number()).min(1),
    temperature_2m_min: z.array(z.number()).min(1),
    precipitation_probability_max: z.array(z.number().nullable()).min(1),
  }),
});
export function condition(code: number) {
  if (code === 0) return "Clear sky";
  if (code <= 3)
    return ["Clear sky", "Mostly clear", "Partly cloudy", "Overcast"][code];
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "Rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "Snow";
  if (code >= 95 && code <= 99) return "Thunderstorms";
  return "Weather unavailable";
}
export async function getWeather(
  location: WeatherLocation,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Weather> {
  const { latitude, longitude } = weatherCoordinates(
    location.latitude,
    location.longitude,
  );
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,weather_code,precipitation",
    daily:
      "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "1",
  });
  const response = await fetcher(
    `https://api.open-meteo.com/v1/forecast?${params}`,
    {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
        : AbortSignal.timeout(12000),
    },
  );
  if (!response.ok)
    throw new Error("Weather is taking a moment. Try again later.");
  const data = forecastSchema.parse(await response.json());
  return {
    temperature: data.current.temperature_2m,
    condition: condition(data.current.weather_code),
    weatherCode: data.current.weather_code,
    high: data.daily.temperature_2m_max[0],
    low: data.daily.temperature_2m_min[0],
    rain: data.daily.precipitation_probability_max[0],
    precipitation: data.current.precipitation,
  };
}
export async function searchCities(
  query: string,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<WeatherLocation[]> {
  const response = await fetcher(
    `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: query, count: "6", language: "en", format: "json" })}`,
    {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
        : AbortSignal.timeout(12000),
    },
  );
  if (!response.ok)
    throw new Error("City search unavailable. Please try again.");
  const data = z
    .object({
      results: z
        .array(
          z.object({
            name: z.string(),
            latitude: z.number(),
            longitude: z.number(),
            country: z.string().optional(),
            admin1: z.string().optional(),
            country_code: z.string().optional(),
            timezone: z.string().optional(),
          }),
        )
        .optional(),
    })
    .parse(await response.json());
  return (data.results ?? []).map((city) => ({
    name: [city.name, city.admin1, city.country].filter(Boolean).join(", "),
    latitude: city.latitude,
    longitude: city.longitude,
    city: city.name,
    region: city.admin1,
    country: city.country,
    countryCode: city.country_code,
    timezone: city.timezone,
  }));
}
export function locate(): Promise<WeatherLocation> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(
        new Error("Location unavailable here. Search for a city instead."),
      );
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          name: "Current location",
          ...weatherCoordinates(
            position.coords.latitude,
            position.coords.longitude,
          ),
        }),
      () =>
        reject(
          new Error("Location access unavailable. Search for a city instead."),
        ),
      { timeout: 10000, maximumAge: 300000, enableHighAccuracy: false },
    );
  });
}

// Shared Open-Meteo implementation; the server injects its fetch boundary in tests.
export function createWeatherProvider(
  fetcher: typeof fetch = fetch,
): WeatherProvider {
  return {
    getWeather: (location, signal) => getWeather(location, signal, fetcher),
    searchCities: (query, signal) => searchCities(query, signal, fetcher),
  };
}
