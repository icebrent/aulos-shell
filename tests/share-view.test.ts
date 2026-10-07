import test from "node:test";
import assert from "node:assert/strict";
import { App } from "@modelcontextprotocol/ext-apps";
import { AppBridge } from "@modelcontextprotocol/ext-apps/app-bridge";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { shareView } from "../src/host/shareView";
import { modelContext } from "../src/shared/modelContext";

test("explicit page sharing adds one titled lightweight attachment and never sends a message", async () => {
  const app = new App(
    { name: "share fixture", version: "1" },
    {},
    { autoResize: false },
  );
  const bridge = new AppBridge(
    null,
    { name: "host fixture", version: "1" },
    { updateModelContext: { text: {} }, message: { text: {} } },
  );
  const updates: unknown[] = [];
  let messages = 0;
  bridge.onupdatemodelcontext = async (params) => {
    updates.push(params);
    return {};
  };
  bridge.onmessage = async () => {
    messages++;
    return {};
  };
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([app.connect(a), bridge.connect(b)]);
    assert.equal(updates.length, 0);
    for (const view of [
      "time_home",
      "today_home",
      "calendar_detail",
      "rss_detail",
    ] as const) {
      const context = modelContext(
        view,
        "Asia/Tokyo",
        { calendar: "available", news: "available", weather: "available" },
        { newsHours: 24, newsSource: "" },
      );
      await shareView(app, context);
      assert.deepEqual(updates.at(-1), {
        content: [
          {
            type: "text",
            text: JSON.stringify(context),
            _meta: { "openai/title": `AULOS · ${context.title}` },
          },
        ],
      });
    }
    assert.equal(updates.length, 4);
    // Explicitly reattaching an identical page after removal must remain possible.
    await shareView(
      app,
      modelContext(
        "rss_detail",
        "Asia/Tokyo",
        { news: "available" },
        { newsHours: 24, newsSource: "" },
      ),
    );
    assert.equal(updates.length, 5);
    const before = updates.length;
    await assert.rejects(
      shareView(app, {
        ...modelContext(
          "time_home",
          "Asia/Tokyo",
          {},
          { newsHours: 24, newsSource: "" },
        ),
        events: [],
      } as never),
    );
    assert.equal(updates.length, before);
    assert.equal(messages, 0);
  } finally {
    await app.close();
    await bridge.close();
  }
});

test("host context rejection propagates so UI can offer retry without claiming success", async () => {
  const app = new App(
    { name: "share fixture", version: "1" },
    {},
    { autoResize: false },
  );
  const bridge = new AppBridge(
    null,
    { name: "host fixture", version: "1" },
    { updateModelContext: { text: {} } },
  );
  bridge.onupdatemodelcontext = async () => {
    throw new Error("context rejected");
  };
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([app.connect(a), bridge.connect(b)]);
    await assert.rejects(
      shareView(
        app,
        modelContext(
          "calendar_detail",
          "Asia/Tokyo",
          {},
          { newsHours: 24, newsSource: "" },
        ),
      ),
      /context rejected/,
    );
  } finally {
    await app.close();
    await bridge.close();
  }
});
