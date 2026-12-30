import { z } from "zod";

export const INFORMATION_TOOL = "aulos.getInformation";
export const viewSchema = z.enum(["time_home", "today_home", "rss_detail"]);
export type View = z.infer<typeof viewSchema>;
export const informationInputSchema = z.object({
  module: z.literal("news"),
  timeZone: z
    .string()
    .max(100)
    .default("UTC")
    .refine((value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }),
  hours: z.number().int().min(1).max(168).default(24),
  source: z
    .string()
    .max(500)
    .regex(/^[a-z0-9,-]*$/)
    .optional(),
});
export type InformationInput = z.infer<typeof informationInputSchema>;
export const newsItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  source: z.string(),
  sourceId: z.string(),
  publishedAt: z.string(),
  url: z.string().nullable(),
  topics: z.array(z.string()),
  score: z.number(),
  priority: z.enum(["high", "normal"]),
});
export type NewsItem = z.infer<typeof newsItemSchema>;
export const informationSchema = z.object({
  module: z.literal("news"),
  status: z.enum(["available", "unavailable", "not-configured", "loading"]),
  generatedAt: z.string(),
  query: z
    .object({ hours: z.number().optional(), source: z.string().optional() })
    .default({}),
  range: z.object({ from: z.string(), to: z.string(), timeZone: z.string() }),
  summary: z.object({
    total: z.number(),
    relevant: z.number().optional(),
    important: z.number().optional(),
    failedSources: z.number().optional(),
  }),
  news: z.array(newsItemSchema),
});
export type Information = z.infer<typeof informationSchema>;
export function emptyInformation(
  module: "news",
  status: Information["status"] = "loading",
): Information {
  return {
    module,
    status,
    generatedAt: "",
    query: {},
    range: { from: "", to: "", timeZone: "UTC" },
    summary: { total: 0 },
    news: [],
  };
}
