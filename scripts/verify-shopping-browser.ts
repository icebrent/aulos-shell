import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const base = process.env.APP_URL ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors: string[] = [];
await mkdir("test-results", { recursive: true });
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on("pageerror", (error) => errors.push(error.message));
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.goto(
      `${base}/__host?information=1${width < 600 ? "&mobile=1" : ""}`,
    );
    const frame = page.frameLocator("#app");
    await expect(frame.locator(".mobile-bridge")).toHaveAttribute(
      "data-status",
      "connected",
    );
    await frame.getByRole("button", { name: "Open Today" }).click();
    await expect(frame.locator(".shopping-card")).toContainText("6 items");
    await expect(frame.locator(".shopping-card")).not.toContainText(
      "Apple Watch",
    );
    await expect(frame.locator(".shopping-card")).not.toContainText("充气泵");
    await page.screenshot({
      path: `test-results/shopping-today-${width}.png`,
      fullPage: true,
    });
    await frame.getByRole("button", { name: /Shopping/ }).click();
    await expect(frame.locator(".shopping-list li")).toHaveCount(6);
    await expect(frame.getByRole("combobox", { name: "Category" })).toHaveValue(
      "",
    );
    const calls = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              aulosWeatherCalls: () => { toolCalls: number };
            }
          ).aulosWeatherCalls().toolCalls,
      );
    const updates = () =>
      page.evaluate(() =>
        (
          window as unknown as { aulosContextUpdates: () => number }
        ).aulosContextUpdates(),
      );
    const before = await calls();
    await frame
      .getByRole("combobox", { name: "Category" })
      .selectOption("数码");
    await expect(frame.locator(".shopping-list li")).toHaveCount(1);
    await expect(frame.locator(".shopping-list li")).toContainText(
      "Apple Watch SE",
    );
    await expect(frame.locator('[aria-label="Price"]')).toHaveText("—");
    await frame
      .getByRole("combobox", { name: "Category" })
      .selectOption("骑行");
    await expect(frame.locator(".shopping-list li")).toContainText("约 ¥174");
    expect(await calls()).toBe(before);
    expect(await updates()).toBe(0);
    await expect
      .poll(() =>
        page.evaluate(async () =>
          (
            window as unknown as { aulosCurrentView: () => Promise<unknown> }
          ).aulosCurrentView(),
        ),
      )
      .toEqual({
        view: "shopping_detail",
        title: "Shopping",
        selection: { shoppingCategory: "骑行" },
        dataStatus: { shopping: "available" },
      });
    await frame.getByRole("button", { name: "Ask about this page" }).click();
    await expect(frame.locator(".share-view-feedback")).toHaveText(
      "Page context added",
    );
    expect(await updates()).toBe(1);
    const shared = await page.evaluate(() =>
      (
        window as unknown as {
          aulosSharedContext: () => {
            content: { text: string; _meta: Record<string, string> }[];
          };
        }
      ).aulosSharedContext(),
    );
    expect(shared.content[0]._meta["openai/title"]).toBe("AULOS · Shopping");
    expect(JSON.parse(shared.content[0].text).selection.shoppingCategory).toBe(
      "骑行",
    );
    await frame.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(frame.locator(".shopping-list li")).toHaveCount(1);
    expect(await updates()).toBe(1);
    await frame.getByRole("combobox", { name: "Category" }).selectOption("");
    await expect(frame.locator(".shopping-list li")).toHaveCount(6);
    expect(
      await frame
        .locator("html")
        .evaluate(() => document.documentElement.scrollWidth > innerWidth),
    ).toBe(false);
    await page.screenshot({
      path: `test-results/shopping-detail-${width}.png`,
      fullPage: true,
    });
    expect(
      requests.some((url) => /script\.google|googleusercontent/.test(url)),
    ).toBe(false);
    await frame.getByRole("button", { name: "Back to Today" }).click();
    await frame.getByRole("button", { name: /Shopping/ }).click();
    await expect(frame.getByRole("combobox", { name: "Category" })).toHaveValue(
      "",
    );
    await frame.getByRole("button", { name: "Open Time" }).click();
    await expect(frame.locator(".clock")).toBeVisible();
    for (const [option, text] of [
      ["shoppingError", "Unavailable"],
      ["shoppingEmpty", "No items"],
    ]) {
      await page.goto(
        `${base}/__host?information=1&${option}=1${width < 600 ? "&mobile=1" : ""}`,
      );
      await expect(frame.locator(".mobile-bridge")).toHaveAttribute(
        "data-status",
        "connected",
      );
      await frame.getByRole("button", { name: "Open Today" }).click();
      await expect(frame.locator(".shopping-card")).toContainText(text);
      await expect(frame.locator(".summary-card").nth(0)).toContainText("20");
      await expect(frame.locator(".summary-card").nth(1)).toContainText("18");
      await frame.getByRole("button", { name: /Shopping/ }).click();
      await expect(frame.locator(".information")).toContainText(text);
      await expect(frame.locator(".shopping-list li")).toHaveCount(0);
    }
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  page.on("pageerror", (error) => errors.push(error.message));
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/shopping", async (route) => {
    await gate;
    await route.fulfill({
      json: {
        ok: false,
        status: "not-configured",
        count: 0,
        categories: [],
        items: [],
      },
    });
  });
  await page.goto(base);
  await page.getByRole("button", { name: "Open Today" }).click();
  await expect(page.locator(".shopping-card")).toContainText("Loading…");
  release();
  await expect(page.locator(".shopping-card")).toContainText("Not configured");
  await page.getByRole("button", { name: /Shopping/ }).click();
  await expect(page.locator(".information")).toContainText("Not configured");
  await page.unroute("**/api/shopping");
  await page.route("**/api/shopping", (route) =>
    route.fulfill({ body: "invalid json" }),
  );
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.locator(".information")).toContainText("Unavailable");
  await page.getByRole("button", { name: "Open Time" }).click();
  await expect(page.locator(".clock")).toBeVisible();
  await page.close();
  expect(errors).toEqual([]);
  console.log(
    "Shopping browser checks passed: 320/390/1440px, local filtering, blank price, loading/empty/errors, independent modules, explicit Share, no upstream browser requests.",
  );
} finally {
  await browser.close();
}
