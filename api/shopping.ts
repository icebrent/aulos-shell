import type { IncomingMessage, ServerResponse } from "node:http";
import { getShopping } from "../src/server/shopping.js";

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
  res.end(JSON.stringify(await getShopping()));
}
