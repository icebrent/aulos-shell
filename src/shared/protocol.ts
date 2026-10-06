import { z } from "zod";
import {
  locationSchema,
  resolvedLocationSchema,
  weatherSnapshotSchema,
} from "./weather.js";
export const TOOL_NAME = "aulos.getShellStatus";
export const UI_URI = "ui://aulos-shell/v0.1.6/home.html";
export const statusInputSchema = z.object({
  location: resolvedLocationSchema
    .refine((value) => value.source !== "host")
    .optional(),
  cityQuery: z.string().trim().min(2).max(100).optional(),
  connectionOnly: z.boolean().optional(),
});
export type StatusInput = z.infer<typeof statusInputSchema>;
export const statusSchema = z.object({
  name: z.literal("AULOS Shell"),
  version: z.literal("0.1.0"),
  status: z.literal("ready"),
  weather: weatherSnapshotSchema.nullable().default(null),
  location: resolvedLocationSchema.nullable().default(null),
  weatherStatus: z
    .enum(["available", "unavailable", "no-location"])
    .default("no-location"),
  cities: z.array(locationSchema).optional(),
});
export type ShellStatus = z.infer<typeof statusSchema>;
