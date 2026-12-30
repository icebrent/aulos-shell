import ts from "typescript";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
// Preserve module boundaries like Vercel's TypeScript output. A bundled-only
// check hides extensionless ESM imports that fail in deployed Node functions.
const program = ts.createProgram(["api/mcp.ts", "api/information.ts"], {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  rootDir: resolve("."),
  outDir: resolve("generated/serverless"),
  strict: true,
  skipLibCheck: true,
  noEmitOnError: true,
  types: ["node"],
  resolveJsonModule: true,
});
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) {
  throw new Error(
    ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (file) => file,
      getCurrentDirectory: () => process.cwd(),
      getNewLine: () => "\n",
    }),
  );
}
if (program.emit().emitSkipped)
  throw new Error("Serverless TypeScript emit failed");
const { default: handler } = await import(
  pathToFileURL(resolve("generated/serverless/api/mcp.js")).href
);
const { default: informationHandler } = await import(
  pathToFileURL(resolve("generated/serverless/api/information.js")).href
);
const server = createServer(async (req, res) => {
  if (req.url?.startsWith("/api/information")) {
    await informationHandler(req, res);
    return;
  }
  // Vercel supplies req.body; emulate that path rather than a raw Node stream.
  if (req.method === "POST") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    // Exercise the handler itself when reading a malformed body throws.
    Object.defineProperty(req, "body", { get: () => JSON.parse(raw) });
  }
  await handler(req, res);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
if (!address || typeof address === "string")
  throw new Error("Expected local server address");
process.env.MCP_URL = `http://127.0.0.1:${address.port}/api/mcp`;
try {
  const data = await fetch(
    `http://127.0.0.1:${address.port}/api/information?module=calendar`,
  );
  if (data.status !== 400) throw new Error("Retired module was accepted");
  const news = await fetch(
    `http://127.0.0.1:${address.port}/api/information?module=news`,
  );
  if (!news.ok || (await news.json()).module !== "news")
    throw new Error("News route failed");
  const invalid = await fetch(process.env.MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: "{invalid",
  });
  const failure = await invalid.json();
  if (
    invalid.status !== 400 ||
    failure.error?.code !== -32700 ||
    failure.id !== null
  )
    throw new Error("Expected a JSON-RPC parse error for invalid JSON");
  await import("./verify-mcp");
  console.log(
    "Serverless emulation passed: unbundled Node ESM, explicit .js imports, parsed body, fresh transport per request, no runtime asset files.",
  );
} finally {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}
