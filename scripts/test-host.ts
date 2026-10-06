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
const bridge = new AppBridge(
  null,
  { name: "AULOS local test host", version: "0.1.0" },
  { serverTools: {} },
  { hostContext: { theme: "light", displayMode: "fullscreen" } },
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
  aulosTestTheme: (theme: "light" | "dark") =>
    bridge.setHostContext({
      theme,
      displayMode: "fullscreen",
      safeAreaInsets: { top: 0, right: 0, bottom: 24, left: 0 },
    }),
});
