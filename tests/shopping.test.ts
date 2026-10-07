import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { getShopping, normalizeShopping } from "../src/server/shopping";
import { modelContext } from "../src/shared/modelContext";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../src/server/mcp";
import { SHOPPING_TOOL, shoppingSchema } from "../src/shared/shopping";

test("normalization reconciles counts and categories, drops invalid rows and cleans fields", () => {
  assert.deepEqual(
    normalizeShopping({
      ok: true,
      count: 99,
      categories: ["工具", "骑行", "工具", 2, "stale"],
      items: [
        null,
        [],
        4,
        {},
        { name: 5 },
        { name: "  " },
        { name: " Pump ", category: " 骑行 ", price: " 约 ¥174 " },
        { name: "Tool", category: "工具", price: null },
        { name: "Watch", category: "数码", price: { value: 2 } },
        { name: "Other", category: 2, price: 3 },
      ],
    }),
    {
      ok: true,
      status: "available",
      count: 4,
      categories: ["工具", "骑行", "数码"],
      items: [
        { name: "Pump", category: "骑行", price: "约 ¥174" },
        { name: "Tool", category: "工具", price: "" },
        { name: "Watch", category: "数码", price: "" },
        { name: "Other", category: "", price: "" },
      ],
    },
  );
  assert.deepEqual(
    normalizeShopping({ ok: true, items: {}, categories: {} }).items,
    [],
  );
  assert.deepEqual(
    normalizeShopping({
      ok: true,
      items: [{ name: "Tool", category: "工具" }],
      categories: {},
    }).categories,
    ["工具"],
  );
  assert.deepEqual(
    normalizeShopping({ ok: true, items: [], categories: ["stale"] })
      .categories,
    [],
  );
});

test("missing configuration does not fetch; failures remain local and hide endpoint details", async () => {
  assert.equal(
    (
      await getShopping({
        env: {},
        fetcher: async () => {
          throw new Error("Must not fetch");
        },
      })
    ).status,
    "not-configured",
  );
  const env = { SHOPPING_SHEET_URL: "https://example.com/private-token" };
  for (const fetcher of [
    async () => {
      throw new Error(env.SHOPPING_SHEET_URL);
    },
    async () => new Response("bad json"),
    async () => new Response('{"ok":false}'),
    async () => new Response("[]"),
    async () => new Response("null"),
    async () => new Response("error", { status: 503 }),
    async () => new Response("x".repeat(5 * 1024 * 1024 + 1)),
  ]) {
    const result = await getShopping({ env, fetcher });
    assert.equal(result.status, "unavailable");
    assert.equal(result.count, 0);
    assert.ok(!JSON.stringify(result).includes("private-token"));
  }
  assert.equal(
    (
      await getShopping({
        env,
        fetcher: async () => new Response('{"ok":true,"items":[]}'),
      })
    ).status,
    "available",
  );
});

test("GET follows content redirects on the server", async () => {
  const server = createServer((req, res) => {
    if (req.url === "/exec") res.writeHead(302, { Location: "/content" }).end();
    else
      res.end(
        JSON.stringify({
          ok: true,
          items: [{ category: "骑行", name: "Pump", price: "" }],
        }),
      );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    const result = await getShopping({
      env: { SHOPPING_SHEET_URL: `http://127.0.0.1:${address.port}/exec` },
    });
    assert.equal(result.status, "available");
    assert.equal(result.count, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("Shopping context preserves explicit share semantics and deterministic category selection", () => {
  assert.deepEqual(
    modelContext(
      "shopping_detail",
      "Asia/Tokyo",
      { shopping: "available" },
      { newsHours: 24, newsSource: "" },
      "骑行",
    ),
    {
      view: "shopping_detail",
      title: "Shopping",
      selection: { shoppingCategory: "骑行" },
      dataStatus: { shopping: "available" },
    },
  );
});

test("MCP Shopping uses independent server data and keeps existing information input schema", async () => {
  const savedFetch = globalThis.fetch,
    savedUrl = process.env.SHOPPING_SHEET_URL;
  process.env.SHOPPING_SHEET_URL = "https://example.com/private-shopping";
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        ok: true,
        count: 99,
        categories: ["数码"],
        items: [{ category: "数码", name: "Watch", price: "" }],
      }),
    );
  const server = createMcpServer(),
    client = new Client({ name: "Shopping test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(a), client.connect(b)]);
    const tools = await client.listTools();
    assert.deepEqual(
      (
        tools.tools.find((tool) => tool.name === "aulos.getInformation")!
          .inputSchema.properties!.module as { enum: string[] }
      ).enum,
      ["calendar", "news"],
    );
    const result = await client.callTool({
      name: SHOPPING_TOOL,
      arguments: {},
    });
    assert.equal(shoppingSchema.parse(result.structuredContent).count, 1);
    assert.ok(!JSON.stringify(result).includes("private-shopping"));
  } finally {
    globalThis.fetch = savedFetch;
    if (savedUrl === undefined) delete process.env.SHOPPING_SHEET_URL;
    else process.env.SHOPPING_SHEET_URL = savedUrl;
    await client.close();
    await server.close();
  }
});
