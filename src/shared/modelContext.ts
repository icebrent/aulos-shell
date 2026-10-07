import { z } from "zod";
import { viewSchema, type View } from "./information";

const availability = z.enum(["available", "unavailable", "not-configured"]);
export const modelContextSchema = z.strictObject({
  view: viewSchema,
  title: z.string(),
  timeZone: z.string().optional(),
  selection: z
    .strictObject({
      newsHours: z.number().optional(),
      newsSource: z.string().optional(),
      shoppingCategory: z.string().optional(),
    })
    .optional(),
  dataStatus: z.strictObject({
    calendar: availability.optional(),
    news: availability.optional(),
    shopping: availability.optional(),
    weather: z.enum(["available", "unavailable", "no-location"]).optional(),
  }),
});
export type AulosModelContext = z.infer<typeof modelContextSchema>;
export type DataStatus = AulosModelContext["dataStatus"];
export type NewsSelection = { newsHours: number; newsSource: string };

// Only settled availability and applied queries enter this boundary. Loading is UI state.
export function modelContext(
  view: View,
  timeZone: string,
  status: DataStatus,
  selection: NewsSelection,
  shoppingCategory = "",
): AulosModelContext {
  if (view === "time_home")
    return {
      view,
      title: "Time",
      timeZone,
      dataStatus: status.weather ? { weather: status.weather } : {},
    };
  if (view === "calendar_detail")
    return {
      view,
      title: "Calendar",
      timeZone,
      dataStatus: status.calendar ? { calendar: status.calendar } : {},
    };
  if (view === "rss_detail")
    return {
      view,
      title: "News",
      selection,
      dataStatus: status.news ? { news: status.news } : {},
    };
  if (view === "shopping_detail")
    return {
      view,
      title: "Shopping",
      selection: { shoppingCategory },
      dataStatus: status.shopping ? { shopping: status.shopping } : {},
    };
  return {
    view,
    title: "Today",
    timeZone,
    selection,
    dataStatus: {
      ...(status.calendar ? { calendar: status.calendar } : {}),
      ...(status.news ? { news: status.news } : {}),
      ...(status.shopping ? { shopping: status.shopping } : {}),
    },
  };
}
