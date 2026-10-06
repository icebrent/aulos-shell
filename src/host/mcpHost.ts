import { App, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import { OpenAIExtensions } from "@openai/mcp-extensions/app";
import { PetController } from "../pet/controller";
import { statusSchema, TOOL_NAME } from "../shared/protocol";
import type { HostAdapter, HostSnapshot } from "./types";
export function mcpHost(): HostAdapter {
  const pet = new PetController();
  const app = new App(
    { name: "AULOS Shell", version: "0.1.0" },
    { availableDisplayModes: ["inline", "fullscreen"] },
  );
  new OpenAIExtensions(app);
  let snapshot: HostSnapshot = {
    ready: false,
    message: "Connecting to your host…",
    bottomInset: 0,
  };
  const listeners = new Set<() => void>();
  let disposed = false;
  let busy = false;
  const update = (change: Partial<HostSnapshot>) => {
    if (!disposed) {
      snapshot = { ...snapshot, ...change };
      listeners.forEach((fn) => fn());
    }
  };
  const theme = (context: ReturnType<App["getHostContext"]>) => {
    if (context?.styles?.variables)
      applyHostStyleVariables(context.styles.variables);
    update({
      theme: context?.theme,
      bottomInset: context?.safeAreaInsets?.bottom ?? 0,
    });
  };
  // Notifications are partial; the SDK merges them before dispatching handlers.
  app.onhostcontextchanged = () => theme(app.getHostContext());
  app.ontoolresult = (result) => {
    if (disposed || busy) return;
    if (
      result.isError ||
      !statusSchema.safeParse(result.structuredContent).success
    ) {
      pet.dispatch("fail");
      update({ message: "Host tool returned an error. Try again." });
    } else update({ message: "MCP bridge ready" });
  };
  return {
    mode: "mcp",
    pet,
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async connect() {
      pet.dispatch("connect");
      try {
        if (window.parent === window)
          throw new Error("This view needs an MCP Apps host.");
        await app.connect(undefined, { timeout: 10000 });
        if (disposed) return;
        theme(app.getHostContext());
        update({ ready: true, message: "MCP bridge ready" });
        pet.dispatch("ready");
      } catch {
        if (!disposed) {
          update({
            ready: false,
            message: "Bridge unavailable · time and weather still work",
          });
          pet.dispatch("fail");
        }
      }
    },
    async checkStatus() {
      if (!snapshot.ready || busy) throw new Error("Bridge is not ready.");
      busy = true;
      pet.dispatch("start");
      update({ message: "Checking the connection…" });
      try {
        const result = await app.callServerTool(
          { name: TOOL_NAME, arguments: {} },
          { timeout: 10000 },
        );
        if (result.isError) throw new Error("Tool failed");
        const data = statusSchema.parse(result.structuredContent);
        if (!disposed) {
          pet.dispatch("succeed");
          update({ message: "Connected. Everything is ready." });
        }
        return data;
      } catch (error) {
        if (!disposed) {
          pet.dispatch("fail");
          update({ message: "Connection check failed. Try again." });
        }
        throw error;
      } finally {
        busy = false;
      }
    },
    dispose() {
      disposed = true;
      listeners.clear();
      pet.dispose();
      void app.close();
    },
  };
}
