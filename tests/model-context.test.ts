import test from "node:test";
import assert from "node:assert/strict";
import {
  modelContext,
  modelContextSchema,
  type DataStatus,
} from "../src/shared/modelContext";

const status: DataStatus = {
  news: "available",
  weather: "available",
};
const selection = { newsHours: 48, newsSource: "eetimes-japan,nikkei-xtech" };

for (const view of ["time_home", "today_home", "rss_detail"] as const) {
  test(`${view} contains only navigation, selection and availability`, () => {
    const context = modelContext(view, "Asia/Tokyo", status, selection)!;
    assert.equal(context.view, view);
    for (const key of [
      "events",
      "news",
      "weather",
      "currentTime",
      "now",
      "data",
      "summary",
      "latitude",
      "temperature",
    ])
      assert.equal(Object.hasOwn(context, key), false);
    assert.equal(JSON.stringify(context).includes("18:23"), false);
    assert.ok(modelContextSchema.safeParse(context).success);
    if (view === "rss_detail" || view === "today_home")
      assert.deepEqual(context.selection, selection);
    if (view === "time_home")
      assert.deepEqual(context, {
        view,
        title: "Time",
        timeZone: "Asia/Tokyo",
        dataStatus: { weather: "available" },
      });
  });
}

test("bridge schema rejects complete datasets, nested snapshots and coordinates", () => {
  const context = modelContext("time_home", "Asia/Tokyo", status, selection)!;
  for (const extra of [
    { events: [] },
    { news: [] },
    { weather: { temperature: 18 } },
    { currentTime: "18:23" },
  ])
    assert.equal(
      modelContextSchema.safeParse({ ...context, ...extra }).success,
      false,
    );
  assert.equal(
    modelContextSchema.safeParse({
      ...context,
      dataStatus: { weather: "available", latitude: 35 },
    }).success,
    false,
  );
});

test("page identity is readable before availability settles without exposing loading or business data", () => {
  assert.deepEqual(modelContext("time_home", "Asia/Tokyo", {}, selection), {
    view: "time_home",
    title: "Time",
    timeZone: "Asia/Tokyo",
    dataStatus: {},
  });
});
