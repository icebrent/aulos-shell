import type { HostSnapshot } from "./types";

// A minimum reserve, not an inferred iPhone model or a host overlay measurement.
export const MOBILE_HOST_HEADER_FALLBACK = 88;
export const MOBILE_APP_SPACING = 12;

export function mobileLayout(
  mode: "standalone" | "mcp",
  context: HostSnapshot,
  viewportWidth: number,
) {
  const width = Math.min(
    viewportWidth,
    context.containerWidth ?? viewportWidth,
  );
  const compact =
    width <= 600 || (context.platform === "mobile" && width <= 1024);
  const hostMobile =
    mode === "mcp" &&
    compact &&
    (context.platform === "mobile" || context.platform === undefined) &&
    context.displayMode !== "inline";
  // Insets have no public chrome-inclusion flag. Use a floor rather than adding
  // header height to the host top, so full chrome insets are never counted twice.
  const topReserve = hostMobile
    ? Math.max(context.topInset ?? 0, MOBILE_HOST_HEADER_FALLBACK)
    : (context.topInset ?? 0);
  return { compact, hostMobile, topReserve };
}
