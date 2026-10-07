import { PetController } from "../pet/controller";
import type { HostAdapter, HostSnapshot } from "./types";
import { informationSchema } from "../shared/information";
import { shoppingSchema } from "../shared/shopping";
export function standaloneHost(): HostAdapter {
  const snapshot: HostSnapshot = {
    ready: true,
    message: "Your quiet corner",
    bottomInset: 0,
  };
  return {
    mode: "standalone",
    pet: new PetController(),
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    connect: async () => {},
    async informationRequest(input) {
      const query = new URLSearchParams({
        module: input.module,
        timeZone: input.timeZone,
        hours: String(input.hours),
      });
      if (input.source) query.set("source", input.source);
      const response = await fetch(`/api/information?${query}`, {
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) throw new Error("Information unavailable");
      return informationSchema.parse(await response.json());
    },
    setViewContext: () => {},
    async shoppingRequest() {
      const response = await fetch("/api/shopping", {
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) throw new Error("Shopping unavailable");
      return shoppingSchema.parse(await response.json());
    },
    checkStatus: async () => {
      throw new Error("Open in an MCP Apps host to check the bridge.");
    },
    dispose() {
      this.pet.dispose();
    },
  };
}
