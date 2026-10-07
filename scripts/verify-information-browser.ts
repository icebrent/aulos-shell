import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const base = process.env.APP_URL ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "msedge", headless: true });
await mkdir("test-results", { recursive: true });
const errors: string[] = [];
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      timezoneId: "Asia/Tokyo",
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      `${base}/__host?information=1${width < 600 ? "&mobile=1" : ""}`,
    );
    const frame = page.frameLocator("#app");
    const current = () =>
      page.evaluate(() =>
        (
          window as unknown as {
            aulosCurrentView?: () => { view: string; data: unknown[] };
          }
        ).aulosCurrentView?.(),
      );
    await expect.poll(async () => (await current())?.view).toBe("time_home");
    await frame.getByRole("button", { name: "Open Today" }).click();
    await expect(frame.locator(".summary-card").first()).toContainText("20");
    await expect.poll(async () => (await current())?.view).toBe("today_home");
    await frame.getByRole("button", { name: /Calendar/ }).click();
    await expect(frame.locator(".information-list li")).toHaveCount(8);
    const calendarRow = await frame
      .locator(".event")
      .first()
      .evaluate((row) => {
        const centers = [".event-date", "h2", ".event-time", ".countdown"].map(
          (selector) => {
            const rect = row.querySelector(selector)!.getBoundingClientRect();
            return rect.top + rect.height / 2;
          },
        );
        const title = row.querySelector("h2")!;
        return {
          centerDifference: Math.max(...centers) - Math.min(...centers),
          height: row.getBoundingClientRect().height,
          ellipsis: getComputedStyle(title).textOverflow,
          truncated: title.scrollWidth > title.clientWidth,
        };
      });
    expect(calendarRow.centerDifference).toBeLessThan(2);
    expect(calendarRow.height).toBeLessThan(45);
    expect(calendarRow.ellipsis).toBe("ellipsis");
    expect(calendarRow.truncated).toBe(true);
    await expect.poll(async () => (await current())?.data?.length).toBe(20);
    await frame.getByRole("button", { name: /More/ }).click();
    await expect(frame.locator(".information-list li")).toHaveCount(16);
    expect((await current())!.data.length).toBe(20);
    await page.screenshot({
      path: `test-results/calendar-${width}.png`,
      fullPage: true,
    });
    await frame.getByRole("button", { name: "Back to Today" }).click();
    await frame.getByRole("button", { name: /News/ }).click();
    await expect(frame.locator(".information-list li")).toHaveCount(6);
    await expect(
      frame.locator(".information select, .information input, .feed-filters"),
    ).toHaveCount(0);
    await expect(frame.locator(".detail-controls")).toContainText("Last 24h");
    await expect(frame.locator(".news-item .priority-high")).toHaveCount(0);
    const newsRow = await frame
      .locator(".news-item")
      .first()
      .evaluate((row) => ({
        height: row.getBoundingClientRect().height,
        ellipsis: getComputedStyle(row.querySelector("h2 a")!).textOverflow,
      }));
    expect(newsRow.height).toBeLessThan(65);
    expect(newsRow.ellipsis).toBe("ellipsis");
    await expect.poll(async () => (await current())?.view).toBe("rss_detail");
    expect((await current())!.data.length).toBe(18);
    expect((await current())!.data[0]).toHaveProperty("priority", "high");
    await frame.getByRole("button", { name: /More/ }).click();
    await expect(frame.locator(".information-list li")).toHaveCount(12);
    expect((await current())!.data.length).toBe(18);
    expect(
      await frame
        .locator("html")
        .evaluate(() => document.documentElement.scrollWidth > innerWidth),
    ).toBe(false);
    await page.screenshot({
      path: `test-results/news-${width}.png`,
      fullPage: true,
    });
    await frame.getByRole("button", { name: "Open Time" }).click();
    await expect(frame.locator(".clock")).toBeVisible();
    await expect.poll(async () => (await current())?.view).toBe("time_home");
    await page.goto(
      `${base}/__host?information=1&calendarError=1${width < 600 ? "&mobile=1" : ""}`,
    );
    await expect(frame.locator(".mobile-bridge")).toHaveAttribute(
      "data-status",
      "connected",
    );
    await frame.getByRole("button", { name: "Open Today" }).click();
    await expect(frame.locator(".summary-card").first()).toContainText(
      "Unavailable",
    );
    await expect(frame.locator(".summary-card").last()).toContainText("18");
    await page.close();
  }
  const rejected = await browser.newPage({
    viewport: { width: 390, height: 900 },
  });
  await rejected.goto(`${base}/__host?information=1&mobile=1&contextError=1`);
  const rejectedFrame = rejected.frameLocator("#app");
  await expect(rejectedFrame.locator(".mobile-bridge")).toHaveAttribute(
    "data-status",
    "connected",
  );
  await rejectedFrame.getByRole("button", { name: "Open Today" }).click();
  await expect(rejectedFrame.locator(".context-status")).toContainText(
    "AI context unavailable",
  );
  await expect(rejectedFrame.locator(".summary-card").last()).toContainText(
    "18",
  );
  await rejected.close();
  const standalone = await browser.newPage({
    viewport: { width: 320, height: 900 },
  });
  await standalone.route("**/api/information?**", (route) =>
    route.fulfill({
      json: {
        module: new URL(route.request().url()).searchParams.get("module"),
        status: "not-configured",
        generatedAt: "",
        query: {},
        range: { from: "", to: "", timeZone: "Asia/Tokyo" },
        summary: { total: 0 },
        events: [],
        news: [],
      },
    }),
  );
  await standalone.goto(base);
  await standalone.getByRole("button", { name: "Open Today" }).click();
  await expect(standalone.locator(".summary-card").first()).toContainText(
    "Not configured",
  );
  await expect(standalone.locator(".summary-card").last()).toContainText(
    "Not configured",
  );
  await standalone.getByRole("button", { name: /Calendar/ }).click();
  await expect(
    standalone.getByRole("heading", { name: "Calendar", exact: true }),
  ).toBeVisible();
  await standalone.emulateMedia({ colorScheme: "dark" });
  await expect(standalone.locator("html")).toHaveAttribute(
    "data-theme",
    "dark",
  );
  expect(
    await standalone.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  await standalone.getByRole("button", { name: "Open Time" }).click();
  await expect(standalone.locator(".clock")).toBeVisible();
  await standalone.close();
  expect(errors).toEqual([]);
  console.log(
    "Information browser checks passed: 320/390/1440px, four explicit views, full model context, UI-only More, long titles, independent source failure.",
  );
} finally {
  await browser.close();
}
