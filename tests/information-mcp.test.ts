import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../src/server/mcp";
import { informationSchema, INFORMATION_TOOL } from "../src/shared/information";
import { publicStatusSchema, TOOL_NAME } from "../src/shared/protocol";

test("MCP tools retain the relevant News collection independently of UI context", async () => {
  const savedFetch = globalThis.fetch;
  const savedNews = process.env.SIGNAL_FEED_URL;
  const now = new Date();
  process.env.SIGNAL_FEED_URL = "https://example.com/api/feed";
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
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
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      "aulos.getInformation",
      "aulos.getShellStatus",
    ]);
    assert.doesNotMatch(JSON.stringify(tools), /calendar|shopping/i);
    const retired = await client.callTool({
      name: INFORMATION_TOOL,
      arguments: { module: "calendar" },
    });
    assert.equal(retired.isError, true);
    assert.equal(retired.structuredContent, undefined);
    const removed = await client.callTool({
      name: "aulos.getShopping",
      arguments: {},
    });
    assert.equal(removed.isError, true);
    assert.equal(removed.structuredContent, undefined);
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
    const shell = publicStatusSchema
      .strict()
      .parse(
        (await client.callTool({ name: TOOL_NAME, arguments: {} }))
          .structuredContent,
      );
    assert.equal(shell.weather, null);
    assert.equal("location" in shell, false);
  } finally {
    globalThis.fetch = savedFetch;
    for (const [key, value] of [["SIGNAL_FEED_URL", savedNews]]) {
      if (value === undefined) delete process.env[key!];
      else process.env[key!] = value;
    }
    await client.close();
    await server.close();
  }
});
