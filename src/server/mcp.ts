import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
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
import { icons } from "../../generated/icons.js";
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
    icons,
  });
  new OpenAIExtensions(server);
  registerAppResource(
    server,
    "aulos-shell-home",
    UI_URI,
    { title: "AULOS Shell", icons },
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
  const tool = registerAppTool(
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
  // SDK 1.32.1's high-level registration omits tool icons from discovery.
  // Use the public protocol handler and the registered tool's normalized metadata.
  server.server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: tool.enabled
      ? [
          {
            name: TOOL_NAME,
            title: tool.title,
            description: tool.description,
            inputSchema: z.toJSONSchema(statusInputSchema),
            outputSchema: z.toJSONSchema(statusSchema),
            annotations: tool.annotations,
            execution: tool.execution,
            _meta: tool._meta,
            icons,
          },
        ]
      : [],
  }));
  return server;
}
