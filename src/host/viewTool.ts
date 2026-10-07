import type { App } from "@modelcontextprotocol/ext-apps";
import { z } from "zod";
import {
  modelContextSchema,
  type AulosModelContext,
} from "../shared/modelContext";

export const VIEW_TOOL = "aulos.getCurrentView";
// This tool lives in the mounted UI, not the stateless data server.
export function registerViewTool(
  app: App,
  read: () => AulosModelContext | null,
) {
  app.registerTool(
    VIEW_TOOL,
    {
      title: "Read current AULOS view",
      description:
        "Read the currently open AULOS page only when needed for a user question referring to this page. Returns view, timezone, applied newsHours/newsSource or shoppingCategory selection and settled availability; never datasets, product names/prices, Calendar events, article titles/URLs, weather values or clock time. Use aulos.getInformation, aulos.getShopping or aulos.getShellStatus separately for authoritative data. Available only while this UI is open and the host supports UI-provided tools.",
      inputSchema: z.strictObject({}),
      outputSchema: modelContextSchema,
      _meta: { ui: { visibility: ["model", "app"] } },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true,
      },
    },
    async () => {
      const current = read();
      if (!current)
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Current AULOS view is not available. Do not infer it from an earlier response.",
            },
          ],
        };
      const context = modelContextSchema.parse(current);
      return {
        content: [{ type: "text", text: JSON.stringify(context) }],
        structuredContent: context,
      };
    },
  );
}
