import {
  AppBridge,
  PostMessageTransport,
} from "@modelcontextprotocol/ext-apps/app-bridge";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { TOOL_NAME } from "../src/shared/protocol";
const client = new Client({ name: "AULOS local test host", version: "0.1.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL("/api/mcp", location.href)),
);
const iframe = document.querySelector<HTMLIFrameElement>("#app")!;
const options = new URLSearchParams(location.search);
const mobile = options.get("mobile") === "1";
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
  { serverTools: {} },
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
  if (params.name !== TOOL_NAME) throw new Error("Unknown tool");
  // Explicit synthetic failure for regression tests, confined to the local host.
  if (new URLSearchParams(location.search).get("error") === "1")
    return {
      isError: true,
      content: [{ type: "text", text: "Synthetic test failure" }],
    };
  await new Promise((resolve) => setTimeout(resolve, 400));
  return (await client.callTool({
    name: TOOL_NAME,
    arguments: {},
  })) as CallToolResult;
};
bridge.oninitialized = async () => {
  await bridge.sendToolInput({ arguments: {} });
  await bridge.sendToolResult(
    (await client.callTool({
      name: TOOL_NAME,
      arguments: {},
    })) as CallToolResult,
  );
};
await bridge.connect(
  new PostMessageTransport(iframe.contentWindow!, iframe.contentWindow!),
);
iframe.src = "/__mcp-app";
// Test-only host control for checking official host-context updates.
Object.assign(window, {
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
