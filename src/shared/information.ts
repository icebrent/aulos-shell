import { z } from "zod";

export const INFORMATION_TOOL = "aulos.getInformation";
export const viewSchema = z.enum([
  "time_home",
  "today_home",
  "calendar_detail",
  "rss_detail",
]);
export type View = z.infer<typeof viewSchema>;
export const informationInputSchema = z.object({
  module: z.enum(["calendar", "news"]),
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
export const calendarEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  start: z.string(),
  end: z.string(),
  allDay: z.boolean(),
});
export type CalendarEvent = z.infer<typeof calendarEventSchema>;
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
  module: z.enum(["calendar", "news"]),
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
  events: z.array(calendarEventSchema),
  news: z.array(newsItemSchema),
});
export type Information = z.infer<typeof informationSchema>;
export type ViewState = {
  view: View;
  title: string;
  summary: Record<string, unknown>;
  data: unknown;
};
export function emptyInformation(
  module: "calendar" | "news",
  status: Information["status"] = "loading",
): Information {
  return {
    module,
    status,
    generatedAt: "",
    query: {},
    range: { from: "", to: "", timeZone: "UTC" },
    summary: { total: 0 },
    events: [],
    news: [],
  };
}
export function dateKey(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((key) => parts.find((part) => part.type === key)!.value)
    .join("-");
}
export function daysAway(event: CalendarEvent, now: Date, timeZone: string) {
  const date = event.allDay
    ? event.start
    : dateKey(new Date(event.start), timeZone);
  return Math.max(
    0,
    Math.round(
      (Date.parse(date) - Date.parse(dateKey(now, timeZone))) / 86400000,
    ),
  );
}
export function urgency(event: CalendarEvent, now: Date, timeZone: string) {
  const days = daysAway(event, now, timeZone);
  if (
    days === 0 ||
    (!event.allDay && Date.parse(event.start) - now.getTime() < 86400000)
  )
    return "urgent";
  return days <= 3 ? "soon" : days <= 7 ? "upcoming" : "normal";
}
export function calendarSummary(
  info: Information,
  now: Date,
  timeZone: string,
) {
  const today = dateKey(now, timeZone);
  const day = new Date(`${today}T00:00:00Z`);
  const weekEnd = new Date(day);
  weekEnd.setUTCDate(day.getUTCDate() + (7 - ((day.getUTCDay() + 6) % 7)));
  const monthEnd = new Date(
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 1),
  );
  const effective = info.events.filter((e) =>
    e.allDay
      ? e.end > today
      : Date.parse(e.end) > now.getTime() ||
        Date.parse(e.start) >= now.getTime(),
  );
  const key = (e: CalendarEvent) =>
    e.allDay ? e.start : dateKey(new Date(e.start), timeZone);
  return {
    thisWeek: effective.filter(
      (e) => key(e) < weekEnd.toISOString().slice(0, 10),
    ).length,
    thisMonth: effective.filter(
      (e) => key(e) < monthEnd.toISOString().slice(0, 10),
    ).length,
    nextDays: effective[0] ? daysAway(effective[0], now, timeZone) : null,
  };
}
export function currentViewState(
  view: View,
  calendar: Information,
  news: Information,
  now: Date,
  timeZone: string,
  weather: unknown = null,
): ViewState {
  const calendarState = {
    status: calendar.status,
    range: calendar.range,
    generatedAt: calendar.generatedAt,
    ...calendarSummary(calendar, now, timeZone),
  };
  const newsState = {
    status: news.status,
    range: news.range,
    generatedAt: news.generatedAt,
    query: news.query,
    ...news.summary,
  };
  const events = calendar.events.filter((e) =>
    e.allDay
      ? e.end > dateKey(now, timeZone)
      : Date.parse(e.end) > now.getTime() ||
        Date.parse(e.start) >= now.getTime(),
  );
  if (view === "calendar_detail")
    return { view, title: "Calendar", summary: calendarState, data: events };
  if (view === "rss_detail")
    return { view, title: "News", summary: newsState, data: news.news };
  if (view === "today_home")
    return {
      view,
      title: "Today",
      summary: { calendar: calendarState, news: newsState },
      data: { events, news: news.news },
    };
  return {
    view,
    title: "Time",
    summary: { timeZone },
    data: {
      localDate: dateKey(now, timeZone),
      now: now.toISOString(),
      weather,
    },
  };
}
