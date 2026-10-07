import test from "node:test";
import assert from "node:assert/strict";
import { App } from "@modelcontextprotocol/ext-apps";
import { AppBridge } from "@modelcontextprotocol/ext-apps/app-bridge";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { DiagnosticTransport } from "../src/host/bridgeDiagnostics";
import { registerViewTool, VIEW_TOOL } from "../src/host/viewTool";
import { modelContext } from "../src/shared/modelContext";

test("diagnostics trace actual handshake, discovery and call without retaining page data", async () => {
  const app = new App(
    { name: "audit", version: "1" },
    { tools: {} },
    { autoResize: false },
  );
  const bridge = new AppBridge(null, { name: "host", version: "1" }, {});
  const [a, b] = InMemoryTransport.createLinkedPair();
  const trace = new DiagnosticTransport(a);
  registerViewTool(app, () =>
    modelContext(
      "rss_detail",
      "Asia/Tokyo",
      { news: "available" },
      { newsHours: 48, newsSource: "private-source" },
    ),
  );
  try {
    await Promise.all([app.connect(trace), bridge.connect(b)]);
    assert.ok(
      !trace.snapshot().entries.some((entry) => entry.method === "tools/list"),
    );
    const list = await bridge.listTools({});
    assert.deepEqual(list.tools[0]._meta, {
      ui: { visibility: ["model", "app"] },
    });
    const result = await bridge.callTool({ name: VIEW_TOOL, arguments: {} });
    assert.equal(result.structuredContent?.view, "rss_detail");
    const { entries } = trace.snapshot();
    assert.equal(
      entries.find((e) => e.method === "ui/initialize" && e.phase === "request")
        ?.providesTools,
      true,
    );
    assert.ok(
      entries.some(
        (e) => e.method === "tools/list" && e.direction === "host-to-app",
      ),
    );
    assert.deepEqual(
      entries.find((e) => e.method === "tools/list" && e.phase === "response")
        ?.tools,
      [{ name: VIEW_TOOL, visibility: ["model", "app"] }],
    );
    assert.equal(
      entries.find((e) => e.method === "tools/call" && e.phase === "response")
        ?.failed,
      false,
    );
    assert.ok(!JSON.stringify(entries).includes("private-source"));
    assert.ok(!JSON.stringify(entries).includes("rss_detail"));
    entries.length = 0;
    assert.ok(trace.snapshot().entries.length > 0);
  } finally {
    await app.close();
    await bridge.close();
  }
});

test("diagnostics omit business notifications, arguments and errors, and bound history", async () => {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const trace = new DiagnosticTransport(a, () => {
    throw new Error("logger failed");
  });
  await Promise.all([trace.start(), b.start()]);
  try {
    await b.send({
      jsonrpc: "2.0",
      method: "ui/notifications/tool-result",
      params: { secret: "event title" },
    });
    assert.equal(trace.snapshot().entries.length, 0);
    await b.send({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: VIEW_TOOL, arguments: { secret: "coordinates" } },
    });
    await trace.send({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -1, message: "private URL" },
    });
    assert.equal(trace.snapshot().entries.at(-1)?.failed, true);
    for (let id = 2; id < 130; id++)
      await b.send({ jsonrpc: "2.0", id, method: "tools/list" });
    assert.equal(trace.snapshot().entries.length, 100);
    const text = JSON.stringify(trace.snapshot());
    for (const secret of ["event title", "coordinates", "private URL"])
      assert.ok(!text.includes(secret));
  } finally {
    await trace.close();
    await b.close();
  }
});
