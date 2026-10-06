import test from "node:test";
import assert from "node:assert/strict";
import {
  mobileLayout,
  MOBILE_HOST_HEADER_FALLBACK,
} from "../src/host/mobileLayout";
const base = { ready: true, message: "ready", bottomInset: 0 };
test("mobile reserve covers missing and partial chrome without doubling full insets", () => {
  for (const topInset of [undefined, 0, 47, 96]) {
    const layout = mobileLayout(
      "mcp",
      { ...base, platform: "mobile", topInset },
      393,
    );
    assert.equal(
      layout.topReserve,
      Math.max(topInset ?? 0, MOBILE_HOST_HEADER_FALLBACK),
    );
    assert.equal(layout.hostMobile, true);
  }
});
test("standalone, inline and explicit desktop hosts do not inherit mobile chrome", () => {
  assert.equal(mobileLayout("standalone", base, 390).topReserve, 0);
  assert.equal(
    mobileLayout("mcp", { ...base, platform: "web" }, 390).hostMobile,
    false,
  );
  assert.equal(
    mobileLayout(
      "mcp",
      { ...base, platform: "mobile", displayMode: "inline" },
      390,
    ).topReserve,
    0,
  );
  assert.equal(mobileLayout("mcp", base, 1440).compact, false);
  assert.equal(
    mobileLayout("mcp", { ...base, containerWidth: 430 }, 1440).compact,
    true,
  );
});
