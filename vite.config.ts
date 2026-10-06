import { defineConfig } from "vite";
export default defineConfig({
  define: { __MCP_MODE__: "false", __PET_ASSETS__: "{}" },
  server: { host: "127.0.0.1" },
  build: { target: "es2022" },
});
