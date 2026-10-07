import { VIEW_TOOL } from "../src/host/viewTool";
import {
  AppBridge,
  PostMessageTransport,
} from "@modelcontextprotocol/ext-apps/app-bridge";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { TOOL_NAME, statusSchema } from "../src/shared/protocol";
import { INFORMATION_TOOL, emptyInformation } from "../src/shared/information";
import { SHOPPING_TOOL, emptyShopping } from "../src/shared/shopping";
const client = new Client({ name: "AULOS local test host", version: "0.1.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL("/api/mcp", location.href)),
);
const iframe = document.querySelector<HTMLIFrameElement>("#app")!;
const options = new URLSearchParams(location.search);
const mobile = options.get("mobile") === "1";
let weatherCalls = 0;
let toolCalls = 0;
const fixtureWeather = (args: Record<string, unknown> = {}) => {
  const location = args.location ?? {
    name: "Host City",
    city: "Host City",
    source: "host",
    latitude: 3,
    longitude: 4,
  };
  return {
    content: [],
    structuredContent: statusSchema.parse({
      name: "AULOS Shell",
      version: "0.1.0",
      status: "ready",
      location,
      weatherStatus: "available",
      weather: {
        location,
        updatedAt: new Date().toISOString(),
        current: {
          temperature: 18 + weatherCalls,
          condition: "Overcast",
          high: 22,
          low: 14,
          rain: 25,
          precipitation: 0,
        },
      },
    }),
  };
};
const top = options.get("inset") === "partial" ? 47 : 96;
if (mobile) {
  // Synthetic chrome lives outside the app iframe, in this dev-only host.
  document.body.insertAdjacentHTML(
    "beforeend",
    `<style>
    body { font: 14px system-ui; background: #f2f0e9; }
    .test-chrome { position: fixed; z-index: 10; left: 0; right: 0; background: #f8f7f2; color: #343a34; box-sizing: border-box; }
    #test-header { top: 0; height: 88px; padding: 14px 24px; }
    #test-header nav { display: flex; justify-content: space-between; padding-top: 18px; }
    #test-composer { bottom: 0; height: 100px; padding: 20px 24px; border-top: 1px solid #d8dcd0; }
    #test-overlay { top: 47dvh; bottom: 100px; max-height: 42dvh; border-radius: 24px 24px 0 0; padding: 24px; box-shadow: 0 -8px 40px #0001; overflow: auto; }
    body[data-theme="dark"] .test-chrome { background: #26302a; color: #e3e7de; }
    </style><div id="test-header" class="test-chrome">9:41<nav><span>☰</span><span>AULOS Shell</span><span>···</span></nav></div>
    <div id="test-overlay" class="test-chrome" hidden>ChatGPT conversation<br><p>This synthetic reply floats on the ambient stage.</p></div>
    <div id="test-composer" class="test-chrome">Message ChatGPT ＋ ↑</div>`,
  );
}
const bridge = new AppBridge(
  null,
  { name: "AULOS local test host", version: "0.1.0" },
  { serverTools: {}, updateModelContext: { text: {}, structuredContent: {} } },
  {
    hostContext: {
      theme: "light",
      displayMode: "fullscreen",
      ...(mobile
        ? {
            platform: "mobile" as const,
            containerDimensions: { width: innerWidth, height: innerHeight },
            ...(options.get("inset") === "missing"
              ? {}
              : {
                  safeAreaInsets: { top, bottom: 34, left: 0, right: 0 },
                }),
          }
        : {}),
    },
  },
);
bridge.oncalltool = async (params) => {
  toolCalls++;
  if (params.name === SHOPPING_TOOL) {
    if (options.get("information") === "1") {
      const status =
        options.get("shoppingError") === "1" ? "unavailable" : "available";
      const data = emptyShopping(status);
      data.ok = status === "available";
      if (data.ok && options.get("shoppingEmpty") !== "1") {
        data.categories = [
          "创客",
          "数码",
          "骑行",
          "电脑",
          "工具",
          "Long category ".repeat(20),
        ];
        data.items = data.categories.map((category, index) => ({
          category,
          name:
            index === 1
              ? "Apple Watch SE"
              : index === 2
                ? "CYCLAMI AM6 Pro 充气泵"
                : "Long product name ".repeat(20),
          price: index === 2 ? "约 ¥174" : "",
        }));
        if (options.get("shoppingMany") === "1") {
          const sample = data.items;
          data.items = Array.from({ length: 36 }, (_, index) => ({
            ...sample[index % sample.length],
            name: `Item ${index}: ${sample[index % sample.length].name}`,
          }));
        }
        data.count = data.items.length;
      }
      return { content: [], structuredContent: data };
    }
    return (await client.callTool({
      name: SHOPPING_TOOL,
      arguments: {},
    })) as CallToolResult;
  }
  if (params.name === INFORMATION_TOOL) {
    if (options.get("information") === "1") {
      const module =
        params.arguments?.module === "calendar" ? "calendar" : "news";
      const data = emptyInformation(
        module,
        options.get("calendarError") === "1" && module === "calendar"
          ? "unavailable"
          : "available",
      );
      const now = new Date();
      const future = new Date(now.getTime() + 86400000)
        .toISOString()
        .slice(0, 10);
      data.generatedAt = now.toISOString();
      data.range = {
        from: now.toISOString(),
        to: new Date(now.getTime() + 90 * 86400000).toISOString(),
        timeZone: "Asia/Tokyo",
      };
      if (module === "calendar" && data.status === "available")
        data.events = Array.from({ length: 20 }, (_, i) => ({
          id: String(i),
          title: `Fixture event ${i} ${"Long event title ".repeat(12)}`,
          start: future,
          end: new Date(now.getTime() + 2 * 86400000)
            .toISOString()
            .slice(0, 10),
          allDay: true,
        }));
      if (module === "news")
        data.news = Array.from({ length: 18 }, (_, i) => ({
          id: String(i),
          title: `MCP SDK fixture ${i} ${"Long technical article ".repeat(12)}`,
          source: "EE Times",
          sourceId: "eetimes-japan",
          publishedAt: now.toISOString(),
          url: "https://example.com/article",
          topics: ["MCP", "Developer tools"],
          score: 6,
          priority: "high" as const,
        }));
      data.summary =
        module === "calendar"
          ? { total: data.events.length }
          : { total: 80, relevant: 18, important: 18, failedSources: 1 };
      return { content: [], structuredContent: data };
    }
    return (await client.callTool({
      name: params.name,
      arguments: params.arguments ?? {},
    })) as CallToolResult;
  }
  if (params.name !== TOOL_NAME) throw new Error("Unknown tool");
  // Explicit synthetic failure for regression tests, confined to the local host.
  if (new URLSearchParams(location.search).get("error") === "1")
    return {
      isError: true,
      content: [{ type: "text", text: "Synthetic test failure" }],
    };
  await new Promise((resolve) => setTimeout(resolve, 400));
  if (options.get("weather") === "1" && !params.arguments?.connectionOnly) {
    weatherCalls++;
    if (params.arguments?.cityQuery)
      return {
        content: [],
        structuredContent: statusSchema.parse({
          name: "AULOS Shell",
          version: "0.1.0",
          status: "ready",
          cities: [{ name: "Test City, Fixture", latitude: 1, longitude: 2 }],
        }),
      };
    return fixtureWeather(params.arguments);
  }
  return (await client.callTool({
    name: TOOL_NAME,
    arguments: params.arguments ?? {},
  })) as CallToolResult;
};
let viewReads = 0;
let contextUpdates = 0;
let sharedContext: unknown = null;
let userMessages = 0;
bridge.onmessage = async () => {
  userMessages++;
  return {};
};
bridge.onupdatemodelcontext = async (params) => {
  contextUpdates++;
  if (options.get("contextError") === "1")
    throw new Error("Synthetic context rejection");
  sharedContext = params;
  return {};
};
bridge.oninitialized = async () => {
  await bridge.sendToolInput({ arguments: {} });
  const initial = (await client.callTool({
    name: TOOL_NAME,
    arguments: {},
  })) as CallToolResult;
  await bridge.sendToolResult(
    options.get("weather") === "1" ? fixtureWeather() : initial,
  );
};
await bridge.connect(
  new PostMessageTransport(iframe.contentWindow!, iframe.contentWindow!),
);
iframe.src = "/__mcp-app";
// Test-only host control for checking official host-context updates.
Object.assign(window, {
  aulosAppTools: () => bridge.listTools({}),
  aulosPageReads: () => viewReads,
  aulosCurrentView: async () => {
    const result = await bridge.callTool({ name: VIEW_TOOL, arguments: {} });
    if (result.isError) throw new Error("View read failed");
    viewReads++;
    return result.structuredContent;
  },
  aulosContextUpdates: () => contextUpdates,
  aulosSharedContext: () => sharedContext,
  aulosUserMessages: () => userMessages,
  aulosDebugState: () =>
    (
      iframe.contentWindow as
        (Window & { aulosDebugState?: () => unknown }) | null
    )?.aulosDebugState?.(),
  aulosWeatherCalls: () => ({ weatherCalls, toolCalls }),
  aulosTestInset: () =>
    bridge.setHostContext({
      safeAreaInsets: { top: 0, right: 0, bottom: 36, left: 0 },
    }),
  aulosTestTheme: (theme: "light" | "dark") => {
    document.body.dataset.theme = theme;
    bridge.setHostContext({
      theme,
      displayMode: "fullscreen",
      ...(mobile
        ? {}
        : { safeAreaInsets: { top: 0, right: 0, bottom: 24, left: 0 } }),
    });
  },
  aulosTestOverlay: (visible: boolean) => {
    document.getElementById("test-overlay")!.hidden = !visible;
  },
  aulosTestContext: (context: Parameters<typeof bridge.setHostContext>[0]) =>
    bridge.setHostContext(context),
});
