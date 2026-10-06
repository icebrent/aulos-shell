import { build } from "esbuild";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
await build({
  entryPoints: ["api/mcp.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: "generated/serverless.mjs",
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});
const { default: handler } = await import(
  pathToFileURL(resolve("generated/serverless.mjs")).href
);
const server = createServer(async (req, res) => {
  // Vercel supplies req.body; emulate that path rather than a raw Node stream.
  if (req.method === "POST") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    try {
      Object.assign(req, {
        body: JSON.parse(Buffer.concat(chunks).toString()),
      });
    } catch {
      res.writeHead(400).end();
      return;
    }
  }
  await handler(req, res);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
if (!address || typeof address === "string")
  throw new Error("Expected local server address");
process.env.MCP_URL = `http://127.0.0.1:${address.port}/api/mcp`;
try {
  await import("./verify-mcp");
  console.log(
    "Serverless emulation passed: bundled API, parsed body, fresh transport per request, no runtime asset files.",
  );
} finally {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}
