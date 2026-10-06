import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import {
  OpenAIExtensions,
  type OpenAIUiResourceMetadata,
  type OpenAIUiToolMetadata,
} from "@openai/mcp-extensions/server";
import { html } from "../../generated/mcp-ui.js";
import { statusSchema, TOOL_NAME, UI_URI } from "../shared/protocol.js";
export function createMcpServer() {
  const server = new McpServer({
    name: "aulos-shell",
    title: "AULOS Shell",
    version: "0.1.0",
  });
  new OpenAIExtensions(server);
  registerAppResource(
    server,
    "aulos-shell-home",
    UI_URI,
    { title: "AULOS Shell" },
    async () => ({
      contents: [
        {
          uri: UI_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: html,
          _meta: {
            ui: {
              csp: {
                connectDomains: [
                  "https://api.open-meteo.com",
                  "https://geocoding-api.open-meteo.com",
                ],
                resourceDomains: [],
              },
              prefersBorder: false,
            },
            "openai/ui": {
              preferredDisplayMode: "fullscreen",
              availableDisplayModes: ["inline", "fullscreen"],
            } satisfies OpenAIUiResourceMetadata,
          },
        },
      ],
    }),
  );
  registerAppTool(
    server,
    TOOL_NAME,
    {
      title: "AULOS Shell",
      description:
        "Open the quiet AULOS home screen or check its MCP connection. Returns app readiness only; no user data or ChatGPT reasoning state.",
      inputSchema: {},
      outputSchema: statusSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
      _meta: {
        ui: { resourceUri: UI_URI, visibility: ["app", "model"] },
        "openai/ui": {
          entrypoints: [{ type: "global" }],
        } satisfies OpenAIUiToolMetadata,
      },
    },
    async () => {
      const data = statusSchema.parse({
        name: "AULOS Shell",
        version: "0.1.0",
        status: "ready",
      });
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: data,
      };
    },
  );
  return server;
}
