import type { App } from "@modelcontextprotocol/ext-apps";
import {
  modelContextSchema,
  type AulosModelContext,
} from "../shared/modelContext";

// Explicit user action only: one removable text attachment, no message or data fetch.
export async function shareView(app: App, state: AulosModelContext) {
  const context = modelContextSchema.parse(state);
  await app.updateModelContext(
    {
      content: [
        {
          type: "text",
          text: JSON.stringify(context),
          _meta: { "openai/title": `AULOS · ${context.title}` },
        },
      ],
    },
    { timeout: 10000 },
  );
}
