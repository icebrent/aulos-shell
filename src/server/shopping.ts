import {
  emptyShopping,
  type ShoppingData,
  type ShoppingItem,
} from "../shared/shopping.js";
import { readUpstream } from "./information.js";

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const field = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

export function normalizeShopping(value: unknown): ShoppingData {
  if (!record(value) || value.ok !== true)
    throw new Error("Shopping unavailable");
  const items: ShoppingItem[] = (
    Array.isArray(value.items) ? value.items : []
  ).flatMap((row) => {
    if (!record(row) || !field(row.name)) return [];
    return [
      {
        category: field(row.category),
        name: field(row.name),
        price: field(row.price),
      },
    ];
  });
  const present = new Set(items.map((item) => item.category).filter(Boolean));
  // Preserve API category order, remove stale/invalid entries, then include row categories.
  const categories = [
    ...new Set([
      ...(Array.isArray(value.categories) ? value.categories : [])
        .map(field)
        .filter((category) => present.has(category)),
      ...present,
    ]),
  ];
  return {
    ok: true,
    status: "available",
    count: items.length,
    categories,
    items,
  };
}

export async function getShopping(
  options: { env?: NodeJS.ProcessEnv; fetcher?: typeof fetch } = {},
): Promise<ShoppingData> {
  const upstream = (options.env ?? process.env).SHOPPING_SHEET_URL?.trim();
  if (!upstream) return emptyShopping("not-configured");
  try {
    // Apps Script ContentService redirects GET responses to its content host.
    return normalizeShopping(
      JSON.parse(
        await readUpstream(upstream, options.fetcher ?? fetch, 20000, "follow"),
      ),
    );
  } catch {
    // Never expose endpoint URLs, upstream bodies or exception messages.
    return emptyShopping("unavailable");
  }
}
