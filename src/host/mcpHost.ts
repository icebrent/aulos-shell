import { registerViewTool } from "./viewTool";
import { shareView } from "./shareView";
import {
  modelContextSchema,
  type AulosModelContext,
} from "../shared/modelContext";
import {
  App,
  applyHostStyleVariables,
  PostMessageTransport,
} from "@modelcontextprotocol/ext-apps";
import { DiagnosticTransport } from "./bridgeDiagnostics";
import { OpenAIExtensions } from "@openai/mcp-extensions/app";
import { PetController } from "../pet/controller";
import { statusSchema, TOOL_NAME } from "../shared/protocol";
import type { HostAdapter, HostSnapshot } from "./types";
import { INFORMATION_TOOL, informationSchema } from "../shared/information";
import { SHOPPING_TOOL, shoppingSchema } from "../shared/shopping";
export function mcpHost(): HostAdapter {
  const pet = new PetController();
  const app = new App(
    { name: "AULOS Shell", version: "0.1.0" },
    { tools: {}, availableDisplayModes: ["inline", "fullscreen"] },
  );
  new OpenAIExtensions(app);
  let currentView: AulosModelContext | null = null;
  registerViewTool(app, () => currentView);
  const baseTransport = new PostMessageTransport(window.parent, window.parent);
  const transport = import.meta.env.DEV
    ? new DiagnosticTransport(baseTransport, (entry) =>
        console.info("[AULOS bridge]", JSON.stringify(entry)),
      )
    : baseTransport;
  const diagnostics = () => (transport as DiagnosticTransport).snapshot();
  const diagnosticWindow = window as Window & {
    aulosBridgeDiagnostics?: typeof diagnostics;
  };
  if (import.meta.env.DEV)
    diagnosticWindow.aulosBridgeDiagnostics = diagnostics;
  let snapshot: HostSnapshot = {
    ready: false,
    message: "Connecting to your host…",
    bottomInset: 0,
    status: "working",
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
      topInset: context?.safeAreaInsets?.top,
      leftInset: context?.safeAreaInsets?.left,
      rightInset: context?.safeAreaInsets?.right,
      platform: context?.platform,
      displayMode: context?.displayMode,
      containerWidth:
        context?.containerDimensions && "width" in context.containerDimensions
          ? context.containerDimensions.width
          : undefined,
    });
  };
  // Notifications are partial; the SDK merges them before dispatching handlers.
  app.onhostcontextchanged = () => theme(app.getHostContext());
  app.ontoolresult = (result) => {
    if (disposed || busy) return;
    if (modelContextSchema.safeParse(result.structuredContent).success) return;
    if (informationSchema.safeParse(result.structuredContent).success) return;
    if (shoppingSchema.safeParse(result.structuredContent).success) return;
    if (
      result.isError ||
      !statusSchema.safeParse(result.structuredContent).success
    ) {
      pet.dispatch("fail");
      update({
        message: "Host tool returned an error. Try again.",
        status: "error",
      });
    } else
      update({
        shellStatus: statusSchema.parse(result.structuredContent),
        message: "MCP bridge ready",
        status: "connected",
      });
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
        await app.connect(transport, { timeout: 10000 });
        if (disposed) return;
        theme(app.getHostContext());
        update({
          ready: true,
          message: "MCP bridge ready",
          status: "connected",
        });
        pet.dispatch("ready");
      } catch {
        if (!disposed) {
          update({
            ready: false,
            status: "error",
            message: "Bridge unavailable · time still works",
          });
          pet.dispatch("fail");
        }
      }
    },
    async checkStatus() {
      if (!snapshot.ready || busy) throw new Error("Bridge is not ready.");
      busy = true;
      pet.dispatch("start");
      update({ message: "Checking the connection…", status: "working" });
      try {
        const result = await app.callServerTool(
          { name: TOOL_NAME, arguments: { connectionOnly: true } },
          { timeout: 10000 },
        );
        if (result.isError) throw new Error("Tool failed");
        const data = statusSchema.parse(result.structuredContent);
        if (!disposed) {
          pet.dispatch("succeed");
          update({
            message: "Connected. Everything is ready.",
            status: "connected",
          });
        }
        return data;
      } catch (error) {
        if (!disposed) {
          pet.dispatch("fail");
          update({
            message: "Connection check failed. Try again.",
            status: "error",
          });
        }
        throw error;
      } finally {
        busy = false;
      }
    },
    async weatherRequest(input) {
      if (!snapshot.ready) throw new Error("Bridge is not ready.");
      const result = await app.callServerTool(
        { name: TOOL_NAME, arguments: input },
        { timeout: 15000 },
      );
      if (result.isError) throw new Error("Weather unavailable");
      return statusSchema.parse(result.structuredContent);
    },
    async informationRequest(input) {
      if (!snapshot.ready) throw new Error("Bridge is not ready.");
      const result = await app.callServerTool(
        { name: INFORMATION_TOOL, arguments: input },
        { timeout: 25000 },
      );
      if (result.isError) throw new Error("Information unavailable");
      return informationSchema.parse(result.structuredContent);
    },
    setViewContext(state) {
      currentView = modelContextSchema.parse(state);
    },
    async shoppingRequest() {
      if (!snapshot.ready) throw new Error("Bridge is not ready.");
      const result = await app.callServerTool(
        { name: SHOPPING_TOOL, arguments: {} },
        { timeout: 25000 },
      );
      if (result.isError) throw new Error("Shopping unavailable");
      return shoppingSchema.parse(result.structuredContent);
    },
    async shareViewContext(state) {
      if (!snapshot.ready || disposed) throw new Error("Bridge is not ready.");
      await shareView(app, state);
    },
    dispose() {
      disposed = true;
      currentView = null;
      if (
        import.meta.env.DEV &&
        diagnosticWindow.aulosBridgeDiagnostics === diagnostics
      )
        delete diagnosticWindow.aulosBridgeDiagnostics;
      listeners.clear();
      pet.dispose();
      void app.close();
    },
  };
}
