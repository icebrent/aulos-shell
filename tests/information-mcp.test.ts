import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../src/server/mcp";
import { informationSchema, INFORMATION_TOOL } from "../src/shared/information";
import { statusSchema, TOOL_NAME } from "../src/shared/protocol";

test("MCP tools retain complete Calendar and relevant News collections independently of UI context", async () => {
  const savedFetch = globalThis.fetch;
  const savedCalendar = process.env.GOOGLE_CALENDAR_ICS_URL;
  const savedNews = process.env.SIGNAL_FEED_URL;
  const now = new Date();
  const date = new Date(now.getTime() + 86400000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");
  const events = Array.from(
    { length: 20 },
    (_, i) =>
      `BEGIN:VEVENT\r\nUID:${i}\r\nDTSTART:${date}T040000Z\r\nDTEND:${date}T050000Z\r\nSUMMARY:Event ${i}\r\nEND:VEVENT`,
  ).join("\r\n");
  process.env.GOOGLE_CALENDAR_ICS_URL =
    "https://calendar.google.com/calendar/ical/fixture/basic.ics";
  process.env.SIGNAL_FEED_URL = "https://example.com/api/feed";
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.hostname === "calendar.google.com")
      return new Response(
        `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:fixture\r\n${events}\r\nEND:VCALENDAR`,
      );
    assert.equal(url.searchParams.get("hours"), "48");
    assert.equal(url.searchParams.get("source"), "eetimes-japan,nikkei-xtech");
    return new Response(
      JSON.stringify({
        generated_at: now.toISOString(),
        sources: { success: 2, failed: 0 },
        items: Array.from({ length: 18 }, (_, i) => ({
          id: String(i),
          source_id: "eetimes-japan",
          source_name: "EE Times",
          title: `MCP SDK ${i}`,
          url: `https://example.com/${i}`,
          published_at: now.toISOString(),
          summary: null,
        })),
      }),
    );
  };
  const server = createMcpServer();
  const client = new Client({ name: "information fixture", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(a), client.connect(b)]);
    const tools = await client.listTools();
    assert.equal(tools.tools.length, 2);
    const calendar = informationSchema.parse(
      (
        await client.callTool({
          name: INFORMATION_TOOL,
          arguments: { module: "calendar", timeZone: "Asia/Tokyo" },
        })
      ).structuredContent,
    );
    assert.equal(calendar.status, "available");
    assert.equal(calendar.events.length, 20);
    assert.equal(
      Date.parse(calendar.range.to) - Date.parse(calendar.range.from),
      90 * 86400000,
    );
    const news = informationSchema.parse(
      (
        await client.callTool({
          name: INFORMATION_TOOL,
          arguments: {
            module: "news",
            hours: 48,
            source: "eetimes-japan,nikkei-xtech",
          },
        })
      ).structuredContent,
    );
    assert.equal(news.status, "available");
    assert.equal(news.news.length, 18);
    assert.deepEqual(news.query, {
      hours: 48,
      source: "eetimes-japan,nikkei-xtech",
    });
    const shell = statusSchema.parse(
      (await client.callTool({ name: TOOL_NAME, arguments: {} }))
        .structuredContent,
    );
    assert.equal(shell.weather, null);
    assert.equal(shell.location, null);
  } finally {
    globalThis.fetch = savedFetch;
    for (const [key, value] of [
      ["GOOGLE_CALENDAR_ICS_URL", savedCalendar],
      ["SIGNAL_FEED_URL", savedNews],
    ]) {
      if (value === undefined) delete process.env[key!];
      else process.env[key!] = value;
    }
    await client.close();
    await server.close();
  }
});
