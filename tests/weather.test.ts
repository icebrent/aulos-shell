import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../src/server/mcp.js";
import { shellStatus } from "../src/server/weather.js";
import { createWeatherProvider, locate } from "../src/services/weather.js";
import {
  publicStatusSchema,
  statusResult,
  widgetStatus,
  TOOL_NAME,
} from "../src/shared/protocol.js";
import type { WeatherProvider } from "../src/shared/weather.js";

const current = {
  temperature: 18,
  condition: "Overcast",
  high: 22,
  low: 14,
  rain: 25,
  precipitation: 0,
};
const manual = {
  name: "Tokyo",
  latitude: 35.68,
  longitude: 139.69,
  source: "manual" as const,
};
const metadata = {
  "openai/userLocation": {
    city: "Utsunomiya",
    region: "Tochigi",
    country: "JP",
    timezone: "Asia/Tokyo",
    latitude: 36.561234,
    longitude: 139.881234,
  },
};

test("explicit browser location is below host and used when no host location exists", async () => {
  const provider: WeatherProvider = {
    getWeather: async () => current,
    searchCities: async () => [],
  };
  const browser = { ...manual, source: "browser" as const };
  assert.equal(
    (await shellStatus({ location: browser }, metadata, provider)).location
      ?.source,
    "host",
  );
  assert.equal(
    (await shellStatus({ location: browser }, undefined, provider)).location
      ?.source,
    "browser",
  );
  assert.equal(
    (
      await shellStatus(
        { location: browser },
        { "openai/userLocation": { timezone: "Asia/Tokyo" } },
        provider,
      )
    ).location?.source,
    "browser",
  );
});

test("MCP SDK forwards tool-call metadata; host coordinates query weather and refresh queries again", async () => {
  const locations: unknown[] = [];
  const provider: WeatherProvider = {
    searchCities: async () => {
      throw new Error("must not geocode");
    },
    getWeather: async (location) => {
      locations.push(location);
      return current;
    },
  };
  const server = createMcpServer(provider);
  const client = new Client({ name: "weather fixture", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  try {
    for (let i = 0; i < 2; i++) {
      const result = await client.callTool({
        name: TOOL_NAME,
        arguments: {},
        _meta: metadata,
      });
      assert.equal(result.isError, undefined);
      const data = widgetStatus(result);
      const visible = publicStatusSchema
        .strict()
        .parse(result.structuredContent);
      assert.deepEqual(result.structuredContent, visible);
      assert.deepEqual(visible.weather?.current, current);
      assert.doesNotMatch(
        JSON.stringify([result.content, result.structuredContent]),
        /location|latitude|longitude|Utsunomiya|Tochigi|Asia\/Tokyo|36\.56/i,
      );
      assert.equal(data.location?.source, "host");
      assert.equal(data.weather?.current.temperature, 18);
      assert.equal(data.location?.latitude, 36.56);
      assert.equal(data.location?.timezone, "Asia/Tokyo");
    }
    assert.equal(locations.length, 2);
    const manualResult = await client.callTool({
      name: TOOL_NAME,
      arguments: { location: manual },
      _meta: metadata,
    });
    const overridden = widgetStatus(manualResult);
    assert.equal(overridden.location?.name, "Tokyo");
    assert.equal(overridden.location?.source, "manual");
    assert.doesNotMatch(
      JSON.stringify(manualResult.structuredContent),
      /Tokyo|latitude|longitude/,
    );
    const noLocation = widgetStatus(
      await client.callTool({ name: TOOL_NAME, arguments: {} }),
    );
    assert.equal(noLocation.weather, null);
    assert.equal(noLocation.status, "ready");
    const { tools } = await client.listTools();
    assert.equal(tools.length, 2);
  } finally {
    await client.close();
    await server.close();
  }
});

test("city-only host hint geocodes with region/country matching, then returns city-centre weather", async () => {
  const calls: URL[] = [];
  const provider = createWeatherProvider(async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.hostname === "geocoding-api.open-meteo.com")
      return Response.json({
        results: [
          {
            name: "Tokyo",
            admin1: "Other",
            country: "Other",
            country_code: "XX",
            latitude: 1,
            longitude: 2,
          },
          {
            name: "Tokyo",
            admin1: "Tokyo",
            country: "Japan",
            country_code: "JP",
            latitude: 35.6895,
            longitude: 139.6917,
          },
        ],
      });
    return Response.json({
      current: { temperature_2m: 18, weather_code: 3, precipitation: 0 },
      daily: {
        temperature_2m_max: [22],
        temperature_2m_min: [14],
        precipitation_probability_max: [25],
      },
    });
  });
  const data = await shellStatus(
    {},
    {
      "openai/userLocation": { city: "Tokyo", region: "Tokyo", country: "JP" },
    },
    provider,
  );
  assert.equal(calls.length, 2);
  assert.equal(calls[0].searchParams.get("name"), "Tokyo");
  assert.equal(calls[1].searchParams.get("latitude"), "35.69");
  assert.equal(data.weather?.current.temperature, 18);
  assert.equal(data.location?.country, "JP");
});

test("missing/malformed host hint makes no network request; check connection does not query weather", async () => {
  const provider: WeatherProvider = {
    getWeather: async () => {
      throw new Error("unexpected");
    },
    searchCities: async () => {
      throw new Error("unexpected");
    },
  };
  for (const hint of [
    undefined,
    {},
    { latitude: 91, longitude: 0 },
    { timezone: "Asia/Tokyo" },
  ]) {
    const data = await shellStatus(
      {},
      { "openai/userLocation": hint },
      provider,
    );
    assert.equal(data.weather, null);
    assert.equal(data.weatherStatus, "no-location");
    assert.equal(data.status, "ready");
  }
  assert.equal(
    (await shellStatus({ connectionOnly: true }, metadata, provider))
      .weatherStatus,
    "no-location",
  );
});

test("geocoding misses, upstream 503, network failures and aborts preserve ready status", async () => {
  for (const fetcher of [
    async () => Response.json({ results: [] }),
    async () => new Response("{}", { status: 503 }),
    async () => {
      throw new TypeError("network error");
    },
    async () => {
      throw new DOMException("timeout", "TimeoutError");
    },
  ]) {
    const provider = createWeatherProvider(fetcher);
    const data = await shellStatus(
      {},
      { "openai/userLocation": { city: "Tokyo" } },
      provider,
    );
    assert.equal(data.status, "ready");
    assert.equal(data.weather, null);
    assert.equal(data.weatherStatus, "unavailable");
  }
  const abort = new AbortController();
  abort.abort();
  const provider = createWeatherProvider(async (_input, init) => {
    init?.signal?.throwIfAborted();
    return new Response("{}");
  });
  const data = await shellStatus({}, metadata, provider, abort.signal);
  assert.equal(data.status, "ready");
  assert.equal(data.weather, null);
  assert.equal(data.location?.source, "host");
});

test("browser geolocation is rounded before leaving the client and at the server boundary", async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, "geolocation");
  const coords = { latitude: -12.34678, longitude: 34.56321 };
  const expected = { latitude: -12.35, longitude: 34.56 };
  try {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) =>
          success({ coords } as GeolocationPosition),
      },
    });
    assert.deepEqual(await locate(), { name: "Current location", ...expected });
  } finally {
    if (original) Object.defineProperty(navigator, "geolocation", original);
    else Reflect.deleteProperty(navigator, "geolocation");
  }
  const requests: unknown[] = [];
  const data = await shellStatus(
    { location: { name: "Current location", ...coords, source: "browser" } },
    undefined,
    {
      searchCities: async () => [],
      getWeather: async (location) => {
        requests.push(location);
        throw new Error("synthetic failure");
      },
    },
  );
  assert.deepEqual(requests, [
    { name: "Current location", ...expected, source: "browser" },
  ]);
  const result = statusResult(data);
  assert.equal(result.structuredContent.weatherStatus, "unavailable");
  assert.doesNotMatch(
    JSON.stringify(result.structuredContent),
    /latitude|longitude|Current location/,
  );
  assert.equal(widgetStatus(result).location?.latitude, expected.latitude);
});

test("city search is available only to the widget, including on replay", async () => {
  const data = await shellStatus({ cityQuery: "Test" }, undefined, {
    getWeather: async () => current,
    searchCities: async () => [manual],
  });
  const result = statusResult(data);
  assert.equal(widgetStatus(result).cities?.[0].name, manual.name);
  assert.equal(
    widgetStatus({ structuredContent: data }).cities?.[0].name,
    manual.name,
  );
  assert.doesNotMatch(
    JSON.stringify(result.structuredContent),
    /cities|Tokyo|latitude|longitude/,
  );
});
