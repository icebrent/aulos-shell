import { z } from "zod";

export const SHOPPING_TOOL = "aulos.getShopping";
export const shoppingItemSchema = z.object({
  category: z.string(),
  name: z.string(),
  price: z.string(),
});
export type ShoppingItem = z.infer<typeof shoppingItemSchema>;
export const shoppingSchema = z.object({
  ok: z.boolean(),
  status: z.enum(["available", "unavailable", "not-configured", "loading"]),
  count: z.number().int().nonnegative(),
  categories: z.array(z.string()),
  items: z.array(shoppingItemSchema),
});
export type ShoppingData = z.infer<typeof shoppingSchema>;
export function emptyShopping(
  status: ShoppingData["status"] = "loading",
): ShoppingData {
  return { ok: false, status, count: 0, categories: [], items: [] };
}
