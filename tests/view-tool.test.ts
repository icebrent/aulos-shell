import test from "node:test";
import assert from "node:assert/strict";
import { App } from "@modelcontextprotocol/ext-apps";
import { AppBridge } from "@modelcontextprotocol/ext-apps/app-bridge";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { registerViewTool, VIEW_TOOL } from "../src/host/viewTool";
import {
  modelContext,
  type AulosModelContext,
} from "../src/shared/modelContext";

test("UI page tool reads fresh local state only on host request, without pushing model context", async () => {
  const app = new App(
    { name: "view fixture", version: "1" },
    { tools: {} },
    { autoResize: false },
  );
  const bridge = new AppBridge(
    null,
    { name: "host fixture", version: "1" },
    { updateModelContext: { structuredContent: {} } },
  );
  let context: AulosModelContext | null = null;
  let reads = 0,
    pushes = 0;
  registerViewTool(app, () => {
    reads++;
    return context;
  });
  bridge.onupdatemodelcontext = async () => {
    pushes++;
    return {};
  };
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([app.connect(a), bridge.connect(b)]);
    assert.ok(bridge.getAppCapabilities()?.tools);
    const list = await bridge.listTools({});
    assert.deepEqual(
      list.tools.map((tool) => tool.name),
      [VIEW_TOOL],
    );
    assert.equal(reads, 0);
    assert.equal(pushes, 0);
    assert.equal(
      (await bridge.callTool({ name: VIEW_TOOL, arguments: {} })).isError,
      true,
    );
    const selection = { newsHours: 24, newsSource: "" };
    context = modelContext(
      "calendar_detail",
      "Asia/Tokyo",
      { calendar: "available" },
      selection,
    );
    assert.deepEqual(
      (await bridge.callTool({ name: VIEW_TOOL, arguments: {} }))
        .structuredContent,
      context,
    );
    context = modelContext(
      "rss_detail",
      "Asia/Tokyo",
      { news: "available" },
      { newsHours: 48, newsSource: "eetimes-japan" },
    );
    // A local view/selection change does not invoke the reader or push a context.
    assert.equal(reads, 2);
    assert.equal(pushes, 0);
    assert.deepEqual(
      (await bridge.callTool({ name: VIEW_TOOL, arguments: {} }))
        .structuredContent,
      context,
    );
    await assert.rejects(
      bridge.callTool({ name: VIEW_TOOL, arguments: { events: [] } }),
      /Invalid input/,
    );
    assert.equal(reads, 3);
    assert.equal(pushes, 0);
    context = null; // Unmounted UI never returns its previous snapshot.
    assert.equal(
      (await bridge.callTool({ name: VIEW_TOOL, arguments: {} })).isError,
      true,
    );
  } finally {
    await app.close();
    await bridge.close();
  }
});
