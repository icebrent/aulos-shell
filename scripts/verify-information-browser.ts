import type { AulosModelContext } from "../src/shared/modelContext";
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
    await page.clock.install();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      `${base}/__host?information=1${width < 600 ? "&mobile=1" : ""}`,
    );
    const frame = page.frameLocator("#app");
    const current = () =>
      page.evaluate(() =>
        (
          window as unknown as {
            aulosCurrentView?: () => Promise<AulosModelContext>;
          }
        ).aulosCurrentView?.(),
      );
    const updates = () =>
      page.evaluate(() =>
        (
          window as unknown as { aulosContextUpdates: () => number }
        ).aulosContextUpdates(),
      );
    const debug = () =>
      page.evaluate(() =>
        (
          window as unknown as {
            aulosDebugState: () => {
              calendar: { events: unknown[] };
              news: { news: unknown[] };
            };
          }
        ).aulosDebugState(),
      );
    await expect(frame.locator(".mobile-bridge")).toHaveAttribute(
      "data-status",
      "connected",
    );
    expect(await updates()).toBe(0);
    expect(
      await page.evaluate(() =>
        (
          window as unknown as { aulosPageReads: () => number }
        ).aulosPageReads(),
      ),
    ).toBe(0);
    const appTools = await page.evaluate(() =>
      (
        window as unknown as {
          aulosAppTools: () => Promise<{ tools: { name: string }[] }>;
        }
      ).aulosAppTools(),
    );
    expect(appTools.tools.map((tool) => tool.name)).toEqual([
      "aulos.getCurrentView",
    ]);
    await expect.poll(async () => (await current())?.view).toBe("time_home");
    const diagnostics = await frame.locator("body").evaluate(() =>
      (
        window as unknown as Window & {
          aulosBridgeDiagnostics: () => {
            entries: {
              method: string;
              phase: string;
              providesTools?: boolean;
              tools?: { name: string; visibility?: string[] }[];
              failed?: boolean;
            }[];
          };
        }
      ).aulosBridgeDiagnostics(),
    );
    expect(
      diagnostics.entries.find(
        (entry) =>
          entry.method === "ui/initialize" && entry.phase === "request",
      )?.providesTools,
    ).toBe(true);
    expect(
      diagnostics.entries.find(
        (entry) => entry.method === "tools/list" && entry.phase === "response",
      )?.tools,
    ).toEqual([{ name: "aulos.getCurrentView", visibility: ["model", "app"] }]);
    expect(
      diagnostics.entries.some(
        (entry) =>
          entry.method === "tools/call" &&
          entry.phase === "response" &&
          entry.failed === false,
      ),
    ).toBe(true);
    expect(JSON.stringify(diagnostics)).not.toContain("Asia/Tokyo");
    await frame.getByRole("button", { name: "Open Today" }).click();
    await expect(frame.locator(".summary-card").first()).toContainText("20");
    await expect.poll(async () => (await current())?.view).toBe("today_home");
    const todayUpdates = await updates();
    await frame.getByRole("button", { name: /Calendar/ }).click();
    const calendarFirst =
      (await frame.locator(".event").first().textContent()) ?? "";
    await expect(
      frame.getByRole("button", { name: "Next", exact: true }),
    ).toBeEnabled();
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
    await expect
      .poll(async () => (await current())?.view)
      .toBe("calendar_detail");
    expect(await current()).toEqual({
      view: "calendar_detail",
      title: "Calendar",
      timeZone: "Asia/Tokyo",
      dataStatus: { calendar: "available" },
    });
    const calendarUpdates = await updates();
    expect(calendarUpdates).toBe(todayUpdates);
    expect(calendarUpdates).toBe(0);
    expect((await debug())?.calendar.events).toHaveLength(20);
    await frame.getByRole("button", { name: "Next", exact: true }).click();
    await expect(frame.locator(".event").first()).not.toHaveText(calendarFirst);
    await frame.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(frame.locator(".event").first()).toHaveText(calendarFirst);
    expect(await updates()).toBe(calendarUpdates);
    expect((await debug())?.calendar.events).toHaveLength(20);
    await page.screenshot({
      path: `test-results/calendar-${width}.png`,
      fullPage: true,
    });
    await frame.getByRole("button", { name: "Back to Today" }).click();
    await frame.getByRole("button", { name: /News/ }).click();
    await expect(frame.locator(".news-item").first()).toBeVisible();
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
    expect(await current()).toEqual({
      view: "rss_detail",
      title: "News",
      selection: { newsHours: 24, newsSource: "" },
      dataStatus: { news: "available" },
    });
    expect((await debug())?.news.news).toHaveLength(18);
    const manualUpdates = await updates();
    const shared = () =>
      page.evaluate(() =>
        (
          window as unknown as {
            aulosSharedContext: () => {
              content: { text: string; _meta: Record<string, string> }[];
            };
          }
        ).aulosSharedContext(),
      );
    const ask = frame.getByRole("button", { name: "Ask about this page" });
    await ask.click();
    await expect(frame.locator(".share-view-feedback")).toHaveText(
      "Page context added",
    );
    expect(await updates()).toBe(manualUpdates + 1);
    expect((await shared()).content).toHaveLength(1);
    expect((await shared()).content[0]._meta["openai/title"]).toBe(
      "AULOS · News",
    );
    expect(JSON.parse((await shared()).content[0].text)).toEqual(
      await current(),
    );
    const newsAttachment = await shared();
    await frame.getByRole("button", { name: "Open Time" }).click();
    expect(await shared()).toEqual(newsAttachment); // Click-time snapshot survives navigation.
    await ask.click();
    await expect
      .poll(async () => (await shared()).content[0]._meta["openai/title"])
      .toBe("AULOS · Time");
    await frame.getByRole("button", { name: "Open Today" }).click();
    await ask.click();
    await expect
      .poll(async () => (await shared()).content[0]._meta["openai/title"])
      .toBe("AULOS · Today");
    await frame.getByRole("button", { name: /Calendar/ }).click();
    await ask.click();
    await expect
      .poll(async () => (await shared()).content[0]._meta["openai/title"])
      .toBe("AULOS · Calendar");
    expect(await updates()).toBe(manualUpdates + 4);
    await page.clock.fastForward(61000);
    expect(await updates()).toBe(manualUpdates + 4);
    expect(
      await page.evaluate(() =>
        (
          window as unknown as { aulosUserMessages: () => number }
        ).aulosUserMessages(),
      ),
    ).toBe(0);
    await frame.getByRole("button", { name: "Back to Today" }).click();
    await frame.getByRole("button", { name: /News/ }).click();
    expect((await debug())?.news.news[0]).toHaveProperty("priority", "high");
    const newsUpdates = await updates();
    const newsFirst =
      (await frame.locator(".news-item").first().textContent()) ?? "";
    await frame.getByRole("button", { name: "Next", exact: true }).click();
    await expect(frame.locator(".news-item").first()).not.toHaveText(newsFirst);
    expect(await updates()).toBe(newsUpdates);
    await frame.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(frame.locator(".information .text-button")).toBeEnabled();
    expect(await updates()).toBe(newsUpdates);
    await page.clock.fastForward(61000);
    expect(await updates()).toBe(newsUpdates); // Minute tick and ambient pet timers.

    expect((await debug())?.news.news).toHaveLength(18);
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
    await expect(frame.locator(".summary-card").nth(1)).toContainText("18");
    await page.close();
  }
  const timePage = await browser.newPage({ timezoneId: "Asia/Tokyo" });
  timePage.on("pageerror", (e) => errors.push(e.message));
  await timePage.goto(`${base}/__host?information=1&weather=1`);
  const timeFrame = timePage.frameLocator("#app");
  const timeState = () =>
    timePage.evaluate(async () => {
      const helpers = window as unknown as {
        aulosCurrentView: () => Promise<AulosModelContext>;
        aulosContextUpdates: () => number;
      };
      return {
        context: await helpers.aulosCurrentView(),
        updates: helpers.aulosContextUpdates(),
      };
    });
  await expect(timeFrame.locator(".temperature")).toContainText("18");
  await expect
    .poll(async () => (await timeState()).context?.dataStatus.weather)
    .toBe("available");
  const initialTimeState = await timeState();
  expect(initialTimeState.updates).toBe(0);
  expect(initialTimeState.context).toEqual({
    view: "time_home",
    title: "Time",
    timeZone: "Asia/Tokyo",
    dataStatus: { weather: "available" },
  });
  await timeFrame.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(timeFrame.locator(".temperature")).toContainText("19");
  expect(await timeState()).toEqual(initialTimeState);
  await timeFrame.getByRole("button", { name: /Check connection/ }).click();
  await expect(timeFrame.locator(".readiness")).toContainText(
    "Everything is ready",
  );
  expect(await timeState()).toEqual(initialTimeState);
  await timePage.clock.install();
  const clockBefore = await timeFrame.locator(".clock").innerText();
  await timePage.clock.fastForward(61000);
  await expect(timeFrame.locator(".clock")).not.toHaveText(clockBefore);
  expect(await timeState()).toEqual(initialTimeState);
  await timePage.close();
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
    "Use the chat icon to ask about this page",
  );
  await expect(rejectedFrame.locator(".summary-card").nth(1)).toContainText(
    "18",
  );
  await rejectedFrame
    .getByRole("button", { name: "Ask about this page" })
    .click();
  await expect(rejectedFrame.locator(".share-view-feedback")).toHaveText(
    "Could not add · retry",
  );
  await expect(
    rejectedFrame.getByRole("button", { name: "Ask about this page" }),
  ).toBeEnabled();
  await rejectedFrame
    .getByRole("button", { name: "Ask about this page" })
    .click();
  await expect
    .poll(() =>
      rejected.evaluate(() =>
        (
          window as unknown as { aulosContextUpdates: () => number }
        ).aulosContextUpdates(),
      ),
    )
    .toBe(2);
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
  await expect(
    standalone.getByRole("button", { name: "Ask about this page" }),
  ).toHaveCount(0);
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
    "Information browser checks passed: 320/390/1440px, four titled click-only attachments, no messages or automatic context updates, snapshot retention, retry, standalone isolation, pagination and source failures.",
  );
} finally {
  await browser.close();
}
