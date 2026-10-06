import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const base = process.env.APP_URL ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "msedge", headless: true });
await mkdir("test-results", { recursive: true });
const errors: string[] = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    timezoneId: "America/New_York",
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  let geoRequests = 0;
  await page.addInitScript(`Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition(success, fail) { fail({ code: 1 }); } }
  });`);
  await page.route("**/geocoding-api.open-meteo.com/**", (route) => {
    geoRequests++;
    return route.fulfill({
      json: {
        results: [
          { name: "Test City", latitude: 1, longitude: 2, country: "Fixture" },
        ],
      },
    });
  });
  await page.route("**/api.open-meteo.com/**", (route) =>
    route.fulfill({
      json: {
        current: { temperature_2m: 18, weather_code: 3, precipitation: 0 },
        daily: {
          temperature_2m_max: [22],
          temperature_2m_min: [14],
          precipitation_probability_max: [25],
        },
      },
    }),
  );
  await page.goto(base);
  await expect(page.locator(".companion")).toHaveAttribute(
    "data-state",
    "idle",
  );
  await expect(page.locator(".pet")).toHaveJSProperty("naturalWidth", 637);
  expect(geoRequests).toBe(0);
  await page.screenshot({
    path: "test-results/desktop-light.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: /Appearance:/ }).click();
  await page.getByRole("button", { name: /Appearance:/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: "test-results/desktop-dark.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Set location" }).click();
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Search for a city instead",
  );
  await page.getByLabel("City", { exact: true }).fill("Test");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "Test City, Fixture" }).click();
  await expect(page.locator(".temperature")).toContainText("18");
  await page.reload();
  await expect(page.locator(".temperature")).toContainText("18");
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: `test-results/mobile-${width}.png`,
      fullPage: true,
    });
  }
  await page.route("**/api.open-meteo.com/**", (route) =>
    route.fulfill({ status: 503, body: "{}" }),
  );
  await page.reload();
  await expect(page.getByRole("status")).toContainText("Weather unavailable");
  await expect(page.locator(".time")).toBeVisible();
  await page.getByRole("button", { name: /Test City/ }).click();
  await page.getByRole("button", { name: "Forget location" }).click();
  await expect(
    page.getByRole("button", { name: "Set location" }),
  ).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page
      .locator(".pet")
      .evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
  await page.evaluate(() => localStorage.removeItem("aulos:theme"));
  const host = await context.newPage();
  host.on("pageerror", (error) => errors.push(error.message));
  await host.setViewportSize({ width: 1440, height: 1000 });
  await host.goto(`${base}/__host`);
  const frame = host.frameLocator("#app");
  await expect(
    frame.getByRole("button", { name: "Check connection" }),
  ).toBeEnabled();
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "light");
  await frame.getByRole("button", { name: "Check connection" }).click();
  await expect(frame.locator(".companion")).toHaveAttribute(
    "data-state",
    "working",
  );
  await expect(frame.locator(".companion")).toHaveAttribute(
    "data-state",
    "success",
  );
  await expect(frame.locator(".companion")).toHaveAttribute(
    "data-state",
    "idle",
  );
  await host.evaluate(() =>
    (
      window as unknown as { aulosTestTheme: (theme: string) => void }
    ).aulosTestTheme("dark"),
  );
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(frame.locator("main")).toHaveCSS("--host-bottom", "24px");
  await host.evaluate(() =>
    (window as unknown as { aulosTestInset: () => void }).aulosTestInset(),
  );
  await expect(frame.locator("main")).toHaveCSS("--host-bottom", "36px");
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "dark");
  await host.screenshot({
    path: "test-results/mcp-host-dark.png",
    fullPage: true,
  });
  await host.goto(`${base}/__host?error=1`);
  await frame.getByRole("button", { name: "Check connection" }).click();
  await expect(frame.locator(".companion")).toHaveAttribute(
    "data-state",
    "error",
  );
  await expect(frame.locator(".companion")).toHaveAttribute(
    "data-state",
    "idle",
  );
  await host.goto(`${base}/__mcp-app`);
  await expect(host.locator(".readiness")).toContainText("Bridge unavailable");
  await expect(host.locator(".time")).toBeVisible();
  const restricted = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const restrictedPage = await restricted.newPage();
  restrictedPage.on("pageerror", (error) => errors.push(error.message));
  await restrictedPage.addInitScript(`Storage.prototype.getItem = function() { throw new Error('Storage blocked'); };
    Storage.prototype.setItem = function() { throw new Error('Storage blocked'); };`);
  await restrictedPage.goto(base);
  await expect(restrictedPage.locator(".time")).toBeVisible();
  await restrictedPage.getByRole("button", { name: /Appearance:/ }).click();
  await expect(
    restrictedPage.getByRole("button", { name: "Set location" }),
  ).toBeVisible();
  await restricted.close();
  expect(errors).toEqual([]);
  await context.close();
  console.log(
    "Browser passed: responsive layouts, dark/light, location fallback, saved city, weather failure, reduced motion, actual AppBridge + HTTP tool success/error and host theme.",
  );
} finally {
  await browser.close();
}
