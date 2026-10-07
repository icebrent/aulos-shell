import ts from "typescript";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
// Preserve module boundaries like Vercel's TypeScript output. A bundled-only
// check hides extensionless ESM imports that fail in deployed Node functions.
const program = ts.createProgram(
  ["api/mcp.ts", "api/information.ts", "api/shopping.ts"],
  {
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
  },
);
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
  if (req.url?.startsWith("/api/shopping")) {
    const { default: shoppingHandler } = await import(
      pathToFileURL(resolve("generated/serverless/api/shopping.js")).href
    );
    await shoppingHandler(req, res);
    return;
  }
  if (req.url?.startsWith("/api/information")) {
    await informationHandler(req, res);
    return;
  }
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
  const shopping = await fetch(`http://127.0.0.1:${address.port}/api/shopping`);
  if (
    !shopping.ok ||
    shopping.headers.get("cache-control") !== "no-store" ||
    !(await shopping.json()).status
  )
    throw new Error("Shopping route failed");
  const data = await fetch(
    `http://127.0.0.1:${address.port}/api/information?module=calendar`,
  );
  if (!data.ok || (await data.json()).module !== "calendar")
    throw new Error("Information route failed");
  await import("./verify-mcp");
  console.log(
    "Serverless emulation passed: unbundled Node ESM, explicit .js imports, parsed body, fresh transport per request, no runtime asset files.",
  );
} finally {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}
