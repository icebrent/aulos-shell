import test from "node:test";
import assert from "node:assert/strict";
import { parseCalendar } from "../src/server/calendar";
import { getInformation } from "../src/server/information";
import { rankNews, type NewsRules } from "../src/server/news";
import rules from "../src/server/news-rules.json";
import {
  calendarSummary,
  currentViewState,
  daysAway,
  emptyInformation,
  urgency,
} from "../src/shared/information";
const now = new Date("2026-10-07T03:00:00Z"),
  until = new Date("2027-01-05T03:00:00Z");
const wrap = (events: string) =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:fixture\r\n${events}\r\nEND:VCALENDAR`;
test("ICS expands recurrence, excludes deleted instances, applies moved exceptions and unfolds titles", () => {
  const text = wrap(
    `BEGIN:VEVENT\r\nUID:r\r\nDTSTART:20261007T040000Z\r\nDTEND:20261007T050000Z\r\nRRULE:FREQ=DAILY;COUNT=12\r\nEXDATE:20261008T040000Z\r\nSUMMARY:Long\\, title\r\n continued\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:r\r\nRECURRENCE-ID:20261009T040000Z\r\nDTSTART:20261009T060000Z\r\nDTEND:20261009T070000Z\r\nSUMMARY:Moved\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:r\r\nRECURRENCE-ID:20261010T040000Z\r\nDTSTART:20261010T040000Z\r\nSTATUS:CANCELLED\r\nEND:VEVENT`,
  );
  const events = parseCalendar(text, now, until, "Asia/Tokyo");
  assert.equal(events.length, 10);
  assert.equal(events[0].title, "Long, titlecontinued");
  assert.equal(
    events.find((e) => e.title === "Moved")?.start,
    "2026-10-09T06:00:00.000Z",
  );
  assert.equal(
    events.some(
      (e) =>
        e.start.startsWith("2026-10-08") || e.start.startsWith("2026-10-10"),
    ),
    false,
  );
});
test("all-day and floating dates retain date semantics and viewer timezone; summary handles empty weeks", () => {
  const events = parseCalendar(
    wrap(
      `BEGIN:VEVENT\r\nUID:a\r\nDTSTART;VALUE=DATE:20261007\r\nDTEND;VALUE=DATE:20261008\r\nSUMMARY:Today\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:f\r\nDTSTART:20261008T090000\r\nDTEND:20261008T100000\r\nSUMMARY:Floating\r\nEND:VEVENT`,
    ),
    now,
    until,
    "Asia/Tokyo",
  );
  assert.equal(events[0].allDay, true);
  assert.equal(events[0].start, "2026-10-07");
  assert.equal(events[1].start, "2026-10-08T00:00:00.000Z");
  const info = { ...emptyInformation("calendar", "available"), events };
  assert.deepEqual(calendarSummary(info, now, "Asia/Tokyo"), {
    thisWeek: 2,
    thisMonth: 2,
    nextDays: 0,
  });
  assert.deepEqual(
    calendarSummary(emptyInformation("calendar"), now, "Asia/Tokyo"),
    { thisWeek: 0, thisMonth: 0, nextDays: null },
  );
  assert.equal(daysAway(events[1], now, "Asia/Tokyo"), 1);
  assert.equal(urgency(events[1], now, "Asia/Tokyo"), "urgent");
});
test("VTIMEZONE is used without relying on server timezone", () => {
  const text = wrap(
    `BEGIN:VTIMEZONE\r\nTZID:Asia/Tokyo\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:+0900\r\nTZOFFSETTO:+0900\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\nBEGIN:VEVENT\r\nUID:z\r\nDTSTART;TZID=Asia/Tokyo:20261008T090000\r\nDTEND;TZID=Asia/Tokyo:20261008T100000\r\nSUMMARY:Zoned\r\nEND:VEVENT`,
  );
  assert.equal(
    parseCalendar(text, now, until, "America/New_York")[0].start,
    "2026-10-08T00:00:00.000Z",
  );
});
test("weekly zoned recurrence crosses DST with a stable local start time", () => {
  const text = wrap(
    `BEGIN:VTIMEZONE\r\nTZID:America/New_York\r\nBEGIN:STANDARD\r\nDTSTART:19701101T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0500\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:19700308T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\nTZOFFSETFROM:-0500\r\nTZOFFSETTO:-0400\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE\r\nBEGIN:VEVENT\r\nUID:dst\r\nDTSTART;TZID=America/New_York:20261030T090000\r\nDTEND;TZID=America/New_York:20261030T100000\r\nRRULE:FREQ=WEEKLY;COUNT=2\r\nSUMMARY:DST fixture\r\nEND:VEVENT`,
  );
  assert.deepEqual(
    parseCalendar(text, now, until, "Asia/Tokyo").map((event) => event.start),
    ["2026-10-30T13:00:00.000Z", "2026-11-06T14:00:00.000Z"],
  );
});
test("RSS configuration changes are applied without changing ranking code", () => {
  const config: NewsRules = structuredClone(rules);
  config.excludeKeywords = ["mcp"];
  assert.equal(
    rankNews([item("m", "MCP SDK")], now, 24, config).news.length,
    0,
  );
  config.excludeKeywords = [];
  config.minimumScore = 99;
  assert.equal(
    rankNews([item("m", "MCP SDK")], now, 24, config).news.length,
    0,
  );
});
const item = (id: string, title: string) => ({
  id,
  title,
  source_id: "eetimes-japan",
  source_name: "EE Times",
  published_at: now.toISOString(),
  url: `https://example.com/${id}`,
  summary: null,
});
test("RSS window, dedupe, ignore rules, token boundaries and sorting are deterministic", () => {
  const result = rankNews(
    [
      item("a", "MCP SDK for AI Agent"),
      item("b", "AI Agent webinar funding"),
      item("c", "Organic marketing campaign"),
      { ...item("old", "MCP"), published_at: "2026-09-01T00:00:00Z" },
      {
        ...item("dup", "MCP SDK"),
        url: "https://example.com/a?utm_source=rss",
      },
    ],
    now,
    24,
  );
  assert.equal(result.total, 3);
  assert.equal(result.news.length, 1);
  assert.equal(result.news[0].priority, "high");
  assert.deepEqual(result.news[0].topics, [
    "AI Agent",
    "MCP",
    "Developer tools",
  ]);
  assert.equal(
    rankNews(
      [
        item("gan", "GAN power electronics"),
        item("sic", "basic product announcement"),
      ],
      now,
      24,
    ).news.length,
    1,
  );
});
test("independent unavailable/configuration/empty handling never returns ICS secret or exception text", async () => {
  const input = {
    module: "calendar" as const,
    timeZone: "Asia/Tokyo",
    hours: 24,
  };
  assert.equal(
    (await getInformation(input, { env: {}, now })).status,
    "not-configured",
  );
  const secret =
    "https://calendar.google.com/calendar/ical/private/secret/basic.ics";
  const env = { GOOGLE_CALENDAR_ICS_URL: secret };
  const data = await getInformation(input, {
    env,
    now,
    fetcher: async () =>
      new Response(
        wrap(
          `BEGIN:VEVENT\r\nUID:${secret}\r\nDTSTART:20261008T040000Z\r\nSUMMARY:${secret}\r\nEND:VEVENT`,
        ),
      ),
  });
  assert.equal(data.status, "available");
  assert.equal(JSON.stringify(data).includes(secret), false);
  assert.equal(
    (
      await getInformation(input, {
        env,
        now,
        fetcher: async () => {
          throw new Error(secret);
        },
      })
    ).status,
    "unavailable",
  );
  assert.equal(
    (
      await getInformation(input, {
        env,
        now,
        fetcher: async () => new Response(wrap("")),
      })
    ).events.length,
    0,
  );
  const news = await getInformation(
    { ...input, module: "news", hours: 48, source: "eetimes-japan" },
    {
      env: { SIGNAL_FEED_URL: "https://example.com/api/feed" },
      now,
      fetcher: async (url) => {
        assert.equal(new URL(String(url)).searchParams.get("hours"), "48");
        assert.equal(
          new URL(String(url)).searchParams.get("source"),
          "eetimes-japan",
        );
        return new Response(
          JSON.stringify({
            generated_at: now.toISOString(),
            sources: { success: 1, failed: 1 },
            items: [item("x", "ordinary launch")],
          }),
        );
      },
    },
  );
  assert.equal(news.status, "available");
  assert.equal(news.summary.relevant, 0);
  assert.equal(news.summary.failedSources, 1);
});
test("all views have explicit context and Calendar/News context is independent of UI More limits", () => {
  const calendar = {
    ...emptyInformation("calendar", "available"),
    events: Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      title: "Event",
      allDay: true,
      start: "2026-10-08",
      end: "2026-10-09",
    })),
  };
  const news = {
    ...emptyInformation("news", "available"),
    news: rankNews(
      Array.from({ length: 18 }, (_, i) => item(String(i), "MCP SDK")),
      now,
      24,
    ).news,
  };
  for (const view of [
    "time_home",
    "today_home",
    "calendar_detail",
    "rss_detail",
  ] as const)
    assert.equal(
      currentViewState(view, calendar, news, now, "Asia/Tokyo").view,
      view,
    );
  assert.equal(
    (
      currentViewState("calendar_detail", calendar, news, now, "Asia/Tokyo")
        .data as unknown[]
    ).length,
    20,
  );
  assert.equal(
    (
      currentViewState("rss_detail", calendar, news, now, "Asia/Tokyo")
        .data as unknown[]
    ).length,
    18,
  );
});
