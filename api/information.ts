import type { IncomingMessage, ServerResponse } from "node:http";
import { informationInputSchema } from "../src/shared/information.js";
import { getInformation } from "../src/server/information.js";
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.writeHead(405).end();
    return;
  }
  const url = new URL(req.url ?? "/", "http://localhost");
  const parsed = informationInputSchema.safeParse({
    module: url.searchParams.get("module"),
    timeZone: url.searchParams.get("timeZone") ?? "UTC",
    hours: Number(url.searchParams.get("hours") ?? 24),
    source: url.searchParams.get("source") ?? undefined,
  });
  if (!parsed.success) {
    res.writeHead(400).end(JSON.stringify({ error: "Invalid query" }));
    return;
  }
  res.end(JSON.stringify(await getInformation(parsed.data)));
}
