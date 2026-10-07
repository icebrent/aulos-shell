import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { TOOL_NAME, UI_URI, statusSchema } from "../src/shared/protocol";
import { INFORMATION_TOOL, informationSchema } from "../src/shared/information";
import { SHOPPING_TOOL, shoppingSchema } from "../src/shared/shopping";
function verifyIcons(icons: { src: string; theme?: string }[] | undefined) {
  assert.ok(icons);
  assert.deepEqual(
    icons.map((icon) => icon.theme),
    ["light", "dark"],
  );
  assert.notEqual(icons[0].src, icons[1].src);
  for (const icon of icons) {
    assert.ok(icon.src.startsWith("data:image/svg+xml;base64,"));
    const svg = Buffer.from(icon.src.split(",")[1], "base64").toString();
    assert.ok(svg.includes('viewBox="0 0 64 64"'));
    assert.ok(svg.includes("</svg>"));
    assert.ok(
      !svg.includes("<rect"),
      "MCP icons must not mask the A with a background",
    );
  }
}
const url = new URL(process.env.MCP_URL ?? "http://127.0.0.1:5173/api/mcp");
const client = new Client({ name: "aulos-verifier", version: "0.1.0" });
try {
  await client.connect(new StreamableHTTPClientTransport(url));
  verifyIcons(client.getServerVersion()?.icons);
  const discovery = await client.listTools();
  assert.equal(discovery.tools.length, 3);
  assert.ok(discovery.tools.some((tool) => tool.name === SHOPPING_TOOL));
  shoppingSchema.parse(
    (await client.callTool({ name: SHOPPING_TOOL, arguments: {} }))
      .structuredContent,
  );
  const tools = discovery.tools.filter((tool) => tool.name === TOOL_NAME);
  assert.ok(discovery.tools.some((tool) => tool.name === INFORMATION_TOOL));
  for (const module of ["calendar", "news"]) {
    const result = await client.callTool({
      name: INFORMATION_TOOL,
      arguments: { module, timeZone: "Asia/Tokyo", hours: 24 },
    });
    assert.ok(!result.isError);
    informationSchema.parse(result.structuredContent);
  }
  assert.equal(tools[0].name, TOOL_NAME);
  verifyIcons(tools[0].icons);
  assert.deepEqual(
    (tools[0]._meta?.["openai/ui"] as { entrypoints: unknown }).entrypoints,
    [{ type: "global" }],
  );
  assert.equal(
    (tools[0]._meta?.ui as { resourceUri: string }).resourceUri,
    UI_URI,
  );
  const { resources } = await client.listResources();
  assert.equal(resources[0].uri, UI_URI);
  verifyIcons(resources[0].icons);
  const { contents } = await client.readResource({ uri: UI_URI });
  assert.equal(contents[0].mimeType, RESOURCE_MIME_TYPE);
  assert.deepEqual(
    (contents[0]._meta?.ui as { csp: { connectDomains: string[] } }).csp
      .connectDomains,
    [],
  );
  assert.ok("text" in contents[0]);
  const html = contents[0].text;
  assert.ok(html.includes("data:image/png;base64,"));
  assert.ok(!/<(?:script|link)\b[^>]+(?:src|href)=/.test(html));
  assert.ok(Buffer.byteLength(html) < 4_000_000);
  for (let index = 0; index < 2; index++) {
    const result = await client.callTool({ name: TOOL_NAME, arguments: {} });
    assert.ok(!result.isError);
    const data = statusSchema.parse(result.structuredContent);
    assert.equal(data.weather, null);
    assert.equal(data.location, null);
  }
  const invalid = await client.callTool({ name: "unknown", arguments: {} });
  assert.equal(invalid.isError, true);
  assert.equal((await fetch(url, { method: "GET" })).status, 405);
  assert.equal((await fetch(url, { method: "OPTIONS" })).status, 204);
  const malformed = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: "{invalid",
  });
  assert.equal(malformed.status, 400);
  console.log(
    "MCP passed: initialize, themed server/tool/resource icons, global entrypoint, embedded UI, repeated calls, errors, OPTIONS/GET.",
  );
} finally {
  await client.close();
}
