import { mcpHost } from "./mcpHost";
import { standaloneHost } from "./standaloneHost";
// Build-time selection: arbitrary iframes never imply an MCP host.
export const host = __MCP_MODE__ ? mcpHost() : standaloneHost();
