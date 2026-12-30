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
    colorScheme: "light",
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
  await page.addInitScript(() => localStorage.setItem("aulos:theme", "dark"));
  await page.goto(base);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".companion")).toHaveAttribute(
    "data-state",
    "idle",
  );
  await expect(page.locator(".pet")).toHaveJSProperty("naturalWidth", 468);
  expect(geoRequests).toBe(0);
  await page.screenshot({
    path: "test-results/desktop-light.png",
    fullPage: true,
  });
  await expect(page.getByRole("button", { name: /Appearance:/ })).toHaveCount(
    0,
  );
  await page.emulateMedia({ colorScheme: "dark" });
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
    (
      window as unknown as {
        aulosTestContext(context: object): void;
      }
    ).aulosTestContext({
      styles: {
        variables: {
          "--color-background-primary": "#101214",
          "--color-text-primary": "#fafafa",
          "--color-background-secondary": "#202224",
          "--color-text-secondary": "#bfc2c5",
          "--color-border-primary": "#45484b",
        },
      },
    }),
  );
  await expect(frame.locator("main")).toHaveCSS(
    "background-color",
    "rgb(16, 18, 20)",
  );
  await expect(frame.locator("main")).toHaveCSS("color", "rgb(250, 250, 250)");
  await expect(frame.locator(".check-button")).toHaveCSS(
    "color",
    "rgb(191, 194, 197)",
  );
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
  // Actual AppBridge and self-contained MCP HTML inside synthetic mobile chrome.
  // Host initial result hydrates without a mount tool call or iframe weather fetch.
  let iframeWeatherRequests = 0;
  host.on("request", (request) => {
    if (request.frame().parentFrame() && /open-meteo\.com/.test(request.url()))
      iframeWeatherRequests++;
  });
  await host.goto(`${base}/__host?weather=1`);
  await expect(frame.locator(".temperature")).toContainText("18");
  const calls = () =>
    host.evaluate(() =>
      (
        window as unknown as {
          aulosWeatherCalls(): { weatherCalls: number; toolCalls: number };
        }
      ).aulosWeatherCalls(),
    );
  expect(await calls()).toEqual({ weatherCalls: 0, toolCalls: 0 });
  expect(
    await frame
      .locator("main")
      .evaluate(() => localStorage.getItem("aulos:location")),
  ).toBeNull();
  await frame.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(frame.locator(".temperature")).toContainText("19");
  expect(await calls()).toEqual({ weatherCalls: 1, toolCalls: 1 });
  await frame.getByRole("button", { name: "Check connection" }).click();
  await expect(frame.locator(".companion")).toHaveAttribute(
    "data-state",
    "success",
  );
  await expect(frame.locator(".temperature")).toContainText("19");
  expect(await calls()).toEqual({ weatherCalls: 1, toolCalls: 2 });
  await frame.getByRole("button", { name: /Host City/ }).click();
  await frame.getByLabel("City", { exact: true }).fill("Test");
  await frame.getByRole("button", { name: "Search", exact: true }).click();
  await frame.getByRole("button", { name: /Test City, Fixture/ }).click();
  await expect(frame.locator(".temperature")).toContainText("21");
  await host.reload();
  await expect(frame.locator(".temperature")).toContainText("21");
  await expect(frame.getByRole("button", { name: /Test City/ })).toBeVisible();
  expect(await calls()).toEqual({ weatherCalls: 0, toolCalls: 0 });
  await frame.getByRole("button", { name: /Test City/ }).click();
  await frame.getByRole("button", { name: "Forget location" }).click();
  await expect(frame.locator(".temperature")).toContainText("18");
  await expect(frame.getByRole("button", { name: /Host City/ })).toBeVisible();
  expect(await calls()).toEqual({ weatherCalls: 0, toolCalls: 0 });
  expect(iframeWeatherRequests).toBe(0);
  await page.unroute("**/api.open-meteo.com/**");
  await context.route("**/api.open-meteo.com/**", (route) =>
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
  await host.evaluate(() =>
    localStorage.setItem(
      "aulos:location",
      JSON.stringify({
        name: "Test City, Fixture, A very long administrative region, Japan",
        latitude: 1,
        longitude: 2,
      }),
    ),
  );
  await host.evaluate(() =>
    localStorage.setItem(
      "aulos:manualWeather",
      JSON.stringify({
        location: {
          name: "Test City, Fixture, A very long administrative region, Japan",
          latitude: 1,
          longitude: 2,
          source: "manual",
        },
        current: {
          temperature: 18,
          condition: "Overcast",
          high: 22,
          low: 14,
          rain: 25,
          precipitation: 0,
        },
        updatedAt: new Date().toISOString(),
      }),
    ),
  );
  for (const size of [
    { width: 390, height: 844 },
    { width: 393, height: 852 },
    { width: 430, height: 932 },
  ]) {
    await host.setViewportSize(size);
    for (const inset of ["full", "partial", "missing"]) {
      await host.goto(`${base}/__host?mobile=1&inset=${inset}`);
      await expect(frame.locator(".mobile-bridge")).toHaveAttribute(
        "data-status",
        "connected",
      );
      await expect(frame.locator(".temperature")).toContainText("18");
      for (const theme of ["light", "dark"]) {
        await host.evaluate(
          (value) =>
            (
              window as unknown as {
                aulosTestTheme: (theme: string) => void;
              }
            ).aulosTestTheme(value),
          theme,
        );
        await expect(frame.locator("html")).toHaveAttribute(
          "data-theme",
          theme,
        );
        const geometry = await frame.locator("main").evaluate((main) => {
          const boxes = [
            "header",
            ".wordmark",
            ".weather",
            ".companion",
            ".mobile-information-zone",
            ".pet-orbit",
          ].map((selector) => {
            const box = main.querySelector(selector)!.getBoundingClientRect();
            return {
              top: box.top,
              bottom: box.bottom,
              height: box.height,
              left: box.left,
              right: box.right,
            };
          });
          const info = main.querySelector(".mobile-information-zone")!;
          return {
            header: boxes[0],
            brand: boxes[1],
            weather: boxes[2],
            pet: boxes[3],
            info: boxes[4],
            orbit: boxes[5],
            creditBottom: main
              .querySelector(".weather-credit")!
              .getBoundingClientRect().bottom,
            safeLine: innerHeight * 0.46,
            overflow: info.scrollHeight > info.clientHeight,
            fontSize: parseFloat(
              getComputedStyle(main.querySelector(".time")!).fontSize,
            ),
            horizontalOverflow:
              document.documentElement.scrollWidth > innerWidth,
          };
        });
        expect(geometry.header.top).toBeGreaterThanOrEqual(100);
        expect(geometry.brand.top).toBeGreaterThanOrEqual(100);
        expect(geometry.weather.bottom).toBeLessThanOrEqual(geometry.safeLine);
        expect(geometry.info.bottom).toBeCloseTo(geometry.safeLine, 0);
        expect(geometry.pet.top).toBeGreaterThanOrEqual(
          geometry.safeLine - 146 - 0.1,
        );
        expect(geometry.pet.top).toBeLessThanOrEqual(geometry.safeLine - 145);
        expect(geometry.pet.bottom).toBeLessThan(size.height - 100);
        expect(geometry.orbit.left).toBeGreaterThanOrEqual(12);
        expect(geometry.orbit.right).toBeLessThanOrEqual(size.width - 12);
        expect(
          geometry.info.bottom - geometry.creditBottom,
        ).toBeGreaterThanOrEqual(12);
        expect(geometry.overflow).toBe(false);
        expect(geometry.horizontalOverflow).toBe(false);
        expect(geometry.fontSize).toBeGreaterThanOrEqual(60);
        expect(geometry.fontSize).toBeLessThanOrEqual(72);
        const actions = await frame
          .locator(".weather-actions")
          .evaluate((row) => {
            const label = row.querySelector(".location-name")!;
            const refresh = row
              .querySelector(".refresh-button")!
              .getBoundingClientRect();
            const box = row.getBoundingClientRect();
            return {
              right: box.right,
              height: box.height,
              ellipsis: getComputedStyle(label).textOverflow,
              truncated: label.scrollWidth > label.clientWidth,
              refreshWidth: refresh.width,
              refreshHeight: refresh.height,
            };
          });
        expect(actions.right).toBeLessThanOrEqual(size.width * 0.5 - 12);
        expect(actions.height).toBe(44);
        expect(actions.ellipsis).toBe("ellipsis");
        expect(actions.truncated).toBe(true);
        expect(actions.refreshWidth).toBe(44);
        expect(actions.refreshHeight).toBe(44);
        await expect(frame.locator("footer")).toBeHidden();
        await expect(frame.locator(".pet-caption")).toBeHidden();
        if (inset === "full" && theme === "light") {
          const original = await frame.locator(".pet").getAttribute("src");
          // Conservative face envelope on the 468 x 289 AULOS atlas.
          for (const [state, pose] of [
            ["idle", "idle"],
            ["connecting", "greet"],
            ["working", "working"],
            ["success", "success"],
            ["error", "error"],
            ["idle", "think"],
            ["idle", "focus"],
            ["idle", "coffee"],
            ["idle", "sleep"],
          ]) {
            await frame.locator(".pet").evaluate(
              async (element, value) => {
                element
                  .closest(".companion")!
                  .setAttribute("data-state", value.state);
                const pet = element as HTMLImageElement;
                pet.src = `/pet/${value.pose}.png`;
                await pet.decode();
                getComputedStyle(pet).getPropertyValue("animation-name");
                pet.getAnimations().forEach((animation) => animation.pause());
              },
              { state, pose },
            );
            for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
              const face = await frame
                .locator(".pet")
                .evaluate((pet, progress) => {
                  pet.getAnimations().forEach((animation) => {
                    animation.currentTime =
                      Number(animation.effect!.getTiming().duration) * progress;
                  });
                  const box = pet.getBoundingClientRect();
                  const symbol = document
                    .querySelector(".weather-symbol")!
                    .getBoundingClientRect();
                  return {
                    bottom: box.top + box.height * (257 / 289),
                    left: box.left + box.width * (165 / 468),
                    right: box.left + box.width * (307 / 468),
                    symbolLeft: symbol.left,
                  };
                }, phase);
              expect(size.height * 0.47 - face.bottom).toBeGreaterThanOrEqual(
                10,
              );
              expect(face.left).toBeGreaterThan(size.width * 0.5);
              expect(face.right).toBeLessThan(face.symbolLeft - 12);
            }
          }
          await frame.locator(".pet").evaluate(async (element, src) => {
            element.closest(".companion")!.setAttribute("data-state", "idle");
            const pet = element as HTMLImageElement;
            pet.src = src!;
            await pet.decode();
            pet.getAnimations().forEach((animation) => animation.play());
          }, original);
        }
        for (const overlay of [false, true]) {
          await host.evaluate(
            (visible) =>
              (
                window as unknown as {
                  aulosTestOverlay: (visible: boolean) => void;
                }
              ).aulosTestOverlay(visible),
            overlay,
          );
          await host.screenshot({
            path: `test-results/host-${size.width}-${inset}-${theme}-${overlay ? "chat" : "ambient"}.png`,
          });
        }
        await frame.getByRole("button", { name: /Test City/ }).click();
        await expect(
          frame.getByRole("heading", { name: "Your weather, somewhere." }),
        ).toBeVisible();
        await expect(frame.locator("dialog")).not.toContainText(
          "Choose a city, or share",
        );
        expect(
          await frame
            .locator("dialog")
            .evaluate(
              (element) => element.scrollHeight <= element.clientHeight,
            ),
        ).toBe(true);
        const dialog = await frame.locator("dialog").boundingBox();
        expect(dialog!.y).toBeGreaterThanOrEqual(88);
        expect(dialog!.y + dialog!.height).toBeLessThanOrEqual(
          geometry.safeLine + 1,
        );
        await frame
          .getByRole("button", { name: "Close location settings" })
          .click();
        // Reload to verify subsequent host theme notifications independently.
        await frame
          .locator("main")
          .evaluate(() => localStorage.removeItem("aulos:theme"));
        await host.reload();
        await expect(frame.locator(".temperature")).toContainText("18");
      }
    }
    await page.setViewportSize(size);
    await page.goto(base);
    await expect(page.locator(".time")).toBeVisible();
    await expect(page.locator(".temperature")).toContainText("18");
    const standaloneWeather = await page.locator(".weather").boundingBox();
    expect(
      standaloneWeather!.y + standaloneWeather!.height,
    ).toBeLessThanOrEqual(size.height * 0.46);
    await expect(page.locator("footer")).toBeHidden();
    await page.screenshot({
      path: `test-results/standalone-${size.width}-light.png`,
    });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.screenshot({
      path: `test-results/standalone-${size.width}-dark.png`,
    });
    await page.emulateMedia({ colorScheme: "light" });
  }
  const restricted = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const restrictedPage = await restricted.newPage();
  restrictedPage.on("pageerror", (error) => errors.push(error.message));
  await restrictedPage.addInitScript(`Storage.prototype.getItem = function() { throw new Error('Storage blocked'); };
    Storage.prototype.setItem = function() { throw new Error('Storage blocked'); };`);
  await restrictedPage.goto(base);
  await expect(restrictedPage.locator(".time")).toBeVisible();
  await restrictedPage.emulateMedia({ colorScheme: "dark" });
  await expect(restrictedPage.locator("html")).toHaveAttribute(
    "data-theme",
    "dark",
  );
  await expect(
    restrictedPage.getByRole("button", { name: "Set location" }),
  ).toBeVisible();
  await restricted.close();
  const playful = await browser.newContext({
    viewport: { width: 393, height: 852 },
  });
  const playfulPage = await playful.newPage();
  playfulPage.on("pageerror", (error) => errors.push(error.message));
  await playfulPage.clock.install();
  await playfulPage.addInitScript(() => {
    Math.random = () => 0;
  });
  await playfulPage.goto(base);
  await expect(playfulPage.locator(".companion")).toHaveAttribute(
    "data-state",
    "idle",
  );
  await playfulPage.clock.fastForward(15000);
  await expect(playfulPage.locator(".companion")).toHaveAttribute(
    "data-mood",
    "greet",
  );
  await expect(playfulPage.locator(".pet")).toHaveAttribute(
    "src",
    "/pet/greet.png",
  );
  await expect(playfulPage.locator(".pet-caption")).toHaveText(
    "Here with you.",
  );
  await playfulPage.clock.fastForward(2400);
  await expect(playfulPage.locator(".companion")).not.toHaveAttribute(
    "data-mood",
  );
  await playfulPage.clock.fastForward(15000);
  await expect(playfulPage.locator(".companion")).toHaveAttribute(
    "data-mood",
    "think",
  );
  await playfulPage.emulateMedia({ reducedMotion: "reduce" });
  await expect(playfulPage.locator(".companion")).not.toHaveAttribute(
    "data-mood",
  );
  await playfulPage.clock.fastForward(60000);
  await expect(playfulPage.locator(".companion")).not.toHaveAttribute(
    "data-mood",
  );
  await playfulPage.emulateMedia({ reducedMotion: "no-preference" });
  await playfulPage.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await playfulPage.clock.fastForward(60000);
  await expect(playfulPage.locator(".companion")).not.toHaveAttribute(
    "data-mood",
  );
  await playfulPage.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await playfulPage.clock.runFor(16000);
  await expect(playfulPage.locator(".companion")).toHaveAttribute(
    "data-mood",
    "greet",
  );
  await playful.close();
  expect(errors).toEqual([]);
  await context.close();
  console.log(
    "Browser passed: desktop, standalone mobile and synthetic mobile host at 390x844/393x852/430x932; light/dark, full/partial/missing insets, stable-zone geometry, overlay on/off, safe location dialog, weather fallback, random moods, visibility/reduced-motion pause, orbit bounds and actual AppBridge + HTTP success/error.",
  );
} finally {
  await browser.close();
}
