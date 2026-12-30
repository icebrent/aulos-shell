import test from "node:test";
import assert from "node:assert/strict";
import { getInformation } from "../src/server/information";
import { rankNews, type NewsRules } from "../src/server/news";
import rules from "../src/server/news-rules.json";
const now = new Date("2026-10-07T03:00:00Z");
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
test("news handles missing configuration and empty results", async () => {
  const input = {
    module: "news" as const,
    timeZone: "Asia/Tokyo",
    hours: 24,
  };
  assert.equal(
    (await getInformation(input, { env: {}, now })).status,
    "not-configured",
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
