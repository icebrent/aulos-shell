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
import {
  INFORMATION_TOOL,
  informationInputSchema,
  informationSchema,
} from "../shared/information.js";
import { getInformation } from "./information.js";
import { SHOPPING_TOOL, shoppingSchema } from "../shared/shopping.js";
import { getShopping } from "./shopping.js";
const shoppingInputSchema = z.object({});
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
        "Open the quiet AULOS home screen with optional weather from coarse host location or a user-selected place. Can check the MCP connection or search weather cities. Use as needed for Time, Weather or Location questions. The user can explicitly attach page context with the UI chat icon; that snapshot contains navigation and availability, not live weather values. Do not assume a previously attached page is still open. No ChatGPT reasoning state.",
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
  const informationTool = registerAppTool(
    server,
    INFORMATION_TOOL,
    {
      title: "AULOS information",
      description:
        "Retrieve authoritative data as needed for user questions: module=calendar for Calendar, events or schedule, especially when attached page context says calendar_detail or today_home; module=news for News or Signal Feed, especially for rss_detail or today_home. Prefer newsHours/newsSource selection from the user's explicitly attached AULOS page context as hours/source, and its timeZone when provided. The attachment is a snapshot from the user's click, not a live page feed. Without attached context, use the explicit question or ask the user; never guess the current page. Returns the complete effective 90-day Calendar collection or complete relevant news collection in a rolling 1–168 hour window. UI context contains navigation, selection and availability, not full data. Calendar private URL is never returned.",
      inputSchema: informationInputSchema.shape,
      outputSchema: informationSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
      _meta: { ui: { visibility: ["app", "model"] } },
    },
    async (input) => ({
      content: [],
      structuredContent: await getInformation(input),
    }),
  );
  const shoppingTool = registerAppTool(
    server,
    SHOPPING_TOOL,
    {
      title: "AULOS Shopping",
      description:
        "Read the current Shopping list maintained in Google Sheet: normalized category, name and price. Use for Shopping questions or shopping_detail page context. No writes. The upstream URL is never returned.",
      inputSchema: shoppingInputSchema.shape,
      outputSchema: shoppingSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
      _meta: { ui: { visibility: ["app", "model"] } },
    },
    async () => ({ content: [], structuredContent: await getShopping() }),
  );
  // SDK 1.32.1's high-level registration omits tool icons from discovery.
  // Use the public protocol handler and the registered tool's normalized metadata.
  server.server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: [
      ...(shoppingTool.enabled
        ? [
            {
              name: SHOPPING_TOOL,
              title: shoppingTool.title,
              description: shoppingTool.description,
              inputSchema: z.toJSONSchema(shoppingInputSchema),
              outputSchema: z.toJSONSchema(shoppingSchema),
              annotations: shoppingTool.annotations,
              _meta: shoppingTool._meta,
              icons,
            },
          ]
        : []),
      ...(informationTool.enabled
        ? [
            {
              name: INFORMATION_TOOL,
              title: informationTool.title,
              description: informationTool.description,
              inputSchema: z.toJSONSchema(informationInputSchema),
              outputSchema: z.toJSONSchema(informationSchema),
              annotations: informationTool.annotations,
              _meta: informationTool._meta,
              icons,
            },
          ]
        : []),
      ...(tool.enabled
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
        : []),
    ],
  }));
  return server;
}
