import {
  informationInputSchema,
  emptyInformation,
  type InformationInput,
  type Information,
} from "../shared/information.js";
import { parseCalendar } from "./calendar.js";
import { feedSchema, rankNews } from "./news.js";
export async function readUpstream(
  url: string,
  fetcher: typeof fetch,
  timeout: number,
  redirect: RequestRedirect = "error",
) {
  const parsed = new URL(url);
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  )
    throw new Error("Invalid upstream");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetcher(url, {
      signal: controller.signal,
      redirect,
    });
    if (!response.ok || !response.body) throw new Error("Upstream unavailable");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 5 * 1024 * 1024) {
          await reader.cancel();
          throw new Error("Response too large");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally {
    clearTimeout(timer);
  }
}
export async function getInformation(
  input: InformationInput,
  options: { env?: NodeJS.ProcessEnv; fetcher?: typeof fetch; now?: Date } = {},
): Promise<Information> {
  const query = informationInputSchema.parse(input);
  const env = options.env ?? process.env,
    fetcher = options.fetcher ?? fetch,
    now = options.now ?? new Date();
  const result = emptyInformation(query.module, "not-configured");
  const until = new Date(now.getTime() + 90 * 86400000);
  result.generatedAt = now.toISOString();
  if (query.module === "news")
    result.query = { hours: query.hours, source: query.source };
  result.range = {
    from:
      query.module === "calendar"
        ? now.toISOString()
        : new Date(now.getTime() - query.hours * 3600000).toISOString(),
    to: query.module === "calendar" ? until.toISOString() : now.toISOString(),
    timeZone: query.timeZone,
  };
  const upstream =
    query.module === "calendar"
      ? env.GOOGLE_CALENDAR_ICS_URL
      : env.SIGNAL_FEED_URL;
  if (!upstream) return result;
  try {
    if (query.module === "calendar") {
      const url = new URL(upstream);
      if (
        url.protocol !== "https:" ||
        url.hostname !== "calendar.google.com" ||
        !url.pathname.startsWith("/calendar/ical/")
      )
        throw new Error("Invalid Google ICS URL");
      result.events = parseCalendar(
        await readUpstream(upstream, fetcher, 12000),
        now,
        until,
        query.timeZone,
        upstream,
      );
      result.summary = { total: result.events.length };
    } else {
      const url = new URL(upstream);
      url.pathname = `${url.pathname.replace(/\/$/, "").replace(/\/api\/feed$/, "")}/api/feed`;
      url.search = "";
      url.searchParams.set("hours", String(query.hours));
      if (query.source) url.searchParams.set("source", query.source);
      const feed = feedSchema.parse(
        JSON.parse(await readUpstream(url.href, fetcher, 20000)),
      );
      const ranked = rankNews(feed.items, now, query.hours);
      result.news = ranked.news;
      result.summary = {
        total: ranked.total,
        relevant: result.news.length,
        important: result.news.filter((n) => n.priority === "high").length,
        failedSources: feed.sources.failed,
      };
      if (!feed.sources.success && feed.sources.failed) {
        result.status = "unavailable";
        return result;
      }
    }
    result.status = "available";
  } catch {
    result.status = "unavailable";
    result.events = [];
    result.news = [];
    result.summary = { total: 0 };
  }
  return result;
}
