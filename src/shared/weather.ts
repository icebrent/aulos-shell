import { z } from "zod";

export const locationSchema = z.object({
  name: z.string().min(1).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  city: z.string().optional(),
  region: z.string().optional(),
  country: z.string().optional(),
  countryCode: z.string().optional(),
  timezone: z.string().optional(),
});
export type WeatherLocation = z.infer<typeof locationSchema>;
export function weatherCoordinates(latitude: number, longitude: number) {
  return {
    latitude: Math.round(latitude * 100) / 100,
    longitude: Math.round(longitude * 100) / 100,
  };
}
export const resolvedLocationSchema = locationSchema.extend({
  source: z.enum(["manual", "host", "browser"]),
  city: z.string().optional(),
  region: z.string().optional(),
  country: z.string().optional(),
  timezone: z.string().optional(),
});
export type ResolvedLocation = z.infer<typeof resolvedLocationSchema>;
export const weatherSchema = z.object({
  temperature: z.number(),
  condition: z.string(),
  weatherCode: z.number().optional(),
  high: z.number(),
  low: z.number(),
  rain: z.number().nullable(),
  precipitation: z.number(),
});
export type Weather = z.infer<typeof weatherSchema>;
export const weatherSnapshotSchema = z.object({
  location: resolvedLocationSchema,
  current: weatherSchema,
  updatedAt: z.string().datetime(),
});
export type WeatherSnapshot = z.infer<typeof weatherSnapshotSchema>;
export interface WeatherProvider {
  getWeather(location: WeatherLocation, signal?: AbortSignal): Promise<Weather>;
  searchCities(query: string, signal?: AbortSignal): Promise<WeatherLocation[]>;
}
