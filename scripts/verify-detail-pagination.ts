import { chromium, expect, type FrameLocator } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { emptyInformation } from "../src/shared/information";
const base = process.env.APP_URL ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors: string[] = [];
await mkdir("test-results", { recursive: true });

async function geometry(frame: FrameLocator) {
  return frame.locator(".paged-list").evaluate((list) => {
    const zone = document.querySelector(".mobile-information-zone")!;
    const info = document.querySelector(".information")!;
    const pager = document.querySelector(".list-pagination")!;
    const rows = [...list.querySelectorAll("li")];
    const bounds = list.getBoundingClientRect();
    return {
      capacity: Number(list.getAttribute("data-page-size")),
      count: rows.length,
      verticalOverflow: Math.max(
        list.scrollHeight - list.clientHeight,
        zone.scrollHeight - zone.clientHeight,
        info.scrollHeight - info.clientHeight,
      ),
      horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
      documentOverflow: document.documentElement.scrollHeight - innerHeight,
      rowsFit: rows.every(
        (row) => row.getBoundingClientRect().bottom <= bounds.bottom + 1,
      ),
      pagerFits: pager.getBoundingClientRect().bottom <= innerHeight,
      zoneBottom: zone.getBoundingClientRect().bottom,
    };
  });
}

try {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 390, height: 568 },
    { width: 844, height: 568 },
    { width: 1440, height: 900 },
  ]) {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (error) => errors.push(error.message));
    const mobile = viewport.width < 1024;
    await page.goto(`${base}/__host?information=1${mobile ? "&mobile=1" : ""}`);
    const frame = page.frameLocator("#app");
    await expect(frame.locator(".mobile-bridge")).toHaveAttribute(
      "data-status",
      "connected",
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
    await frame.getByRole("button", { name: "Open Today" }).click();
    await expect(frame.locator(".summary-card .radar-count")).toHaveCount(1);
    await expect(frame.locator(".summary-card").first()).toContainText(
      "18 relevant",
    );
    expect(
      await frame
        .locator(".summary-card")
        .evaluateAll((cards) =>
          cards.every((card) => card.children.length === 2),
        ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/compact-today-${viewport.width}-${viewport.height}.png`,
      fullPage: true,
    });
    for (const [name, total] of [["News", 18]] as const) {
      await frame.getByRole("button", { name: new RegExp(name) }).click();
      await expect
        .poll(async () => (await geometry(frame)).capacity)
        .toBeGreaterThan(0);
      const metrics = await geometry(frame);
      expect(metrics.count).toBe(Math.min(total, metrics.capacity));
      expect(metrics.verticalOverflow).toBeLessThanOrEqual(1);
      expect(metrics.horizontalOverflow).toBeLessThanOrEqual(1);
      expect(metrics.documentOverflow).toBeLessThanOrEqual(1);
      expect(metrics.rowsFit).toBe(true);
      expect(metrics.pagerFits).toBe(true);
      if (mobile) {
        expect(metrics.zoneBottom).toBeGreaterThan(viewport.height * 0.46);
        expect(metrics.zoneBottom).toBeLessThanOrEqual(viewport.height - 100);
      }
      const before = await calls();
      const original = await frame.locator(".paged-list li").allTextContents();
      const collected = [...original];
      const next = frame.getByRole("button", { name: "Next", exact: true });
      while (await next.isEnabled()) {
        await next.click();
        collected.push(
          ...(await frame.locator(".paged-list li").allTextContents()),
        );
        expect((await geometry(frame)).verticalOverflow).toBeLessThanOrEqual(1);
      }
      expect(collected).toHaveLength(total);
      expect(new Set(collected).size).toBe(total);
      expect(await calls()).toBe(before);
      expect(await updates()).toBe(0);
      const previous = frame.getByRole("button", {
        name: "Previous",
        exact: true,
      });
      while (await previous.isEnabled()) await previous.click();
      expect(await frame.locator(".paged-list li").allTextContents()).toEqual(
        original,
      );
      await page.screenshot({
        path: `test-results/paged-${name.toLowerCase()}-${viewport.width}-${viewport.height}.png`,
        fullPage: true,
      });
      if (viewport.width === 390 && viewport.height === 844) {
        const large = (await geometry(frame)).capacity;
        await page.setViewportSize({ width: 390, height: 568 });
        await expect
          .poll(async () => (await geometry(frame)).capacity)
          .toBeLessThan(large);
        expect((await geometry(frame)).verticalOverflow).toBeLessThanOrEqual(1);
        await page.setViewportSize(viewport);
        await expect
          .poll(async () => (await geometry(frame)).capacity)
          .toBe(large);
        // Row capacity follows rem size as well as the viewport.
        await frame.locator("html").evaluate((html) => {
          html.style.fontSize = "20px";
        });
        await expect
          .poll(async () => (await geometry(frame)).capacity)
          .toBeLessThan(large);
        expect((await geometry(frame)).verticalOverflow).toBeLessThanOrEqual(1);
        await frame.locator("html").evaluate((html) => {
          html.style.fontSize = "";
        });
        await expect
          .poll(async () => (await geometry(frame)).capacity)
          .toBe(large);
      }
      await frame.getByRole("button", { name: "Back to Today" }).click();
    }
    await frame.getByRole("button", { name: "Open Time" }).click();
    await expect(frame.locator(".clock")).toBeVisible();
    await expect(frame.locator(".shell")).not.toHaveClass(/detail-page/);
    await page.close();
  }
  for (const viewport of [
    { width: 390, height: 480 },
    { width: 844, height: 390 },
  ]) {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/information?**", (route) => {
      const data = emptyInformation("news", "available");
      data.news = Array.from({ length: 18 }, (_, index) => ({
        id: String(index),
        title: `News ${index}`,
        source: "Fixture",
        sourceId: "fixture",
        publishedAt: new Date().toISOString(),
        url: null,
        topics: [],
        score: 1,
        priority: "normal" as const,
      }));
      return route.fulfill({ json: data });
    });
    await page.goto(base);
    await page.getByRole("button", { name: "Open Today" }).click();
    // Treat the main page as the same locator surface as the embedded UI.
    for (const name of ["News"]) {
      await page.getByRole("button", { name: new RegExp(name) }).click();
      await expect
        .poll(() => page.locator(".paged-list li").count())
        .toBeGreaterThan(0);
      expect(
        await page
          .locator(".paged-list")
          .evaluate((list) =>
            Math.max(
              list.scrollHeight - list.clientHeight,
              document.querySelector(".information")!.scrollHeight -
                document.querySelector(".information")!.clientHeight,
              document.documentElement.scrollHeight - innerHeight,
            ),
          ),
      ).toBeLessThanOrEqual(1);
      await expect(
        page.getByRole("button", { name: "Next", exact: true }),
      ).toBeEnabled();
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.getByRole("button", { name: "Back to Today" }).click();
    }
    await page.close();
  }
  expect(errors).toEqual([]);
  console.log(
    "Detail pagination passed: short/portrait/landscape/desktop viewports, no scrolling, complete page traversal, resize/font sizing, compact Today and no fetch/context updates.",
  );
} finally {
  await browser.close();
}
