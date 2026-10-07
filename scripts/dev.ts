import { createServer as createHttpServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createServer as createViteServer } from "vite";
import mcp from "../api/mcp";
import information from "../api/information";
import shopping from "../api/shopping";
import { loadEnv } from "vite";
Object.assign(
  process.env,
  loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), ""),
);
const port = Number(process.env.PORT ?? 5173);
const vite = await createViteServer({
  server: { middlewareMode: true, ws: { port: port + 19505 } },
});
const server = createHttpServer(async (req, res) => {
  if (req.url?.split("?")[0] === "/api/shopping") {
    await shopping(req, res);
    return;
  }
  if (req.url?.split("?")[0] === "/api/information") {
    await information(req, res);
    return;
  }
  if (req.url?.split("?")[0] === "/api/mcp") {
    await mcp(req, res);
    return;
  }
  // Development-only protocol host; never included in the Vercel deployment.
  if (req.url?.split("?")[0] === "/__host") {
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><iframe id="app" title="MCP app" style="border:0;width:100%;height:100vh"></iframe><script type="module" src="/scripts/test-host.ts"></script></body></html>',
    );
    return;
  }
  if (req.url === "/__mcp-app") {
    res.setHeader("Content-Type", "text/html");
    res.end(await readFile("generated/app.html", "utf8"));
    return;
  }
  vite.middlewares(req, res);
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    `AULOS Shell: http://127.0.0.1:${port}\nMCP: http://127.0.0.1:${port}/api/mcp\nTest host: http://127.0.0.1:${port}/__host`,
  ),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    server.close();
    void vite.close().then(() => process.exit(0));
  });
