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
import {
  statusSchema,
  statusInputSchema,
  TOOL_NAME,
  UI_URI,
} from "../shared/protocol.js";
import { shellStatus } from "./weather.js";
import type { WeatherProvider } from "../shared/weather.js";
export function createMcpServer(provider?: WeatherProvider) {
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
                connectDomains: [],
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
        "Open the quiet AULOS home screen with optional weather from coarse host location or a user-selected place. Can check the MCP connection or search weather cities. No ChatGPT reasoning state.",
      inputSchema: statusInputSchema.shape,
      outputSchema: statusSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
      _meta: {
        ui: { resourceUri: UI_URI, visibility: ["app", "model"] },
        "openai/ui": {
          entrypoints: [{ type: "global" }],
        } satisfies OpenAIUiToolMetadata,
      },
    },
    async (input, { _meta, signal }) => {
      const data = await shellStatus(input, _meta, provider, signal);
      return {
        content: [{ type: "text", text: "AULOS Shell is ready." }],
        structuredContent: data,
      };
    },
  );
  return server;
}
