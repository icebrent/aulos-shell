import test from "node:test";
import assert from "node:assert/strict";
import { PetController } from "../src/pet/controller";
import {
  condition,
  getWeather,
  locationSchema,
  searchCities,
} from "../src/services/weather";
import { standaloneHost } from "../src/host/standaloneHost";
test("pet settles after tool results and a new operation cancels an old settlement", async () => {
  const pet = new PetController(20);
  pet.dispatch("connect");
  assert.equal(pet.getSnapshot(), "connecting");
  pet.dispatch("ready");
  assert.equal(pet.getSnapshot(), "idle");
  pet.dispatch("start");
  assert.equal(pet.getSnapshot(), "working");
  pet.dispatch("succeed");
  assert.equal(pet.getSnapshot(), "success");
  pet.dispatch("start");
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(pet.getSnapshot(), "working");
  pet.dispatch("fail");
  assert.equal(pet.getSnapshot(), "error");
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(pet.getSnapshot(), "idle");
  pet.dispose();
});
test("standalone is idle and does not simulate MCP tool results", async () => {
  const host = standaloneHost();
  await host.connect();
  assert.equal(host.pet.getSnapshot(), "idle");
  assert.equal(host.mode, "standalone");
  await assert.rejects(host.checkStatus(), /MCP Apps host/);
  host.dispose();
});
test("saved coordinates are validated; weather descriptions cover rain, fog and snow", () => {
  assert.equal(
    locationSchema.safeParse({ name: "test", latitude: 100, longitude: 0 })
      .success,
    false,
  );
  assert.equal(condition(45), "Fog");
  assert.equal(condition(61), "Rain");
  assert.equal(condition(85), "Snow");
  assert.equal(condition(99), "Thunderstorms");
});
test("weather validates upstream data and keeps unknown precipitation probability null", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          current: { temperature_2m: 18.5, weather_code: 3, precipitation: 0 },
          daily: {
            temperature_2m_max: [22],
            temperature_2m_min: [14],
            precipitation_probability_max: [null],
          },
        }),
      );
    const weather = await getWeather({
      name: "fixture",
      latitude: 1,
      longitude: 2,
    });
    assert.equal(weather.condition, "Overcast");
    assert.equal(weather.rain, null);
    globalThis.fetch = async () => new Response("{}");
    await assert.rejects(
      getWeather({ name: "fixture", latitude: 1, longitude: 2 }),
    );
    globalThis.fetch = async () => new Response("{}", { status: 503 });
    await assert.rejects(searchCities("fixture"));
  } finally {
    globalThis.fetch = original;
  }
});
