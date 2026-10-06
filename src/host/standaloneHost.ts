import { PetController } from "../pet/controller";
import type { HostAdapter, HostSnapshot } from "./types";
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
    checkStatus: async () => {
      throw new Error("Open in an MCP Apps host to check the bridge.");
    },
    dispose() {
      this.pet.dispose();
    },
  };
}
