import type {
  Transport,
  TransportSendOptions,
} from "@modelcontextprotocol/sdk/shared/transport.js";
import type {
  JSONRPCMessage,
  MessageExtraInfo,
} from "@modelcontextprotocol/sdk/types.js";

type Entry = {
  sequence: number;
  direction: "app-to-host" | "host-to-app";
  method: string;
  phase: "request" | "response" | "notification";
  failed?: boolean;
  capabilityNames?: string[];
  providesTools?: boolean;
  tools?: { name: string; visibility?: string[] }[];
};

// Temporary, local-only tracing. Never retain arguments, results, host context,
// locations, business data, arbitrary error text, or raw protocol messages.
export class DiagnosticTransport implements Transport {
  onclose?: Transport["onclose"];
  onerror?: Transport["onerror"];
  onmessage?: Transport["onmessage"];
  private entries: Entry[] = [];
  private sequence = 0;
  private pending = new Map<
    string,
    { method: string; direction: Entry["direction"] }
  >();

  constructor(
    private inner: Transport,
    private log: (entry: Entry) => void = () => {},
  ) {}

  snapshot() {
    return structuredClone({
      version: "aulos-bridge-diagnostics-1",
      entries: this.entries,
    });
  }

  private record(message: JSONRPCMessage, direction: Entry["direction"]) {
    let entry: Entry;
    if ("method" in message) {
      if (
        ![
          "ui/initialize",
          "ui/notifications/initialized",
          "tools/list",
          "tools/call",
          "notifications/tools/list_changed",
        ].includes(message.method)
      )
        return;
      entry = {
        sequence: ++this.sequence,
        direction,
        method: message.method,
        phase: "id" in message ? "request" : "notification",
      };
      if ("id" in message) {
        if (this.pending.size >= 100)
          this.pending.delete(this.pending.keys().next().value!);
        this.pending.set(JSON.stringify([direction, message.id]), {
          method: message.method,
          direction,
        });
      }
      if (message.method === "ui/initialize") {
        const capabilities = message.params?.appCapabilities as
          Record<string, unknown> | undefined;
        entry.providesTools = !!capabilities?.tools;
      }
      if (message.method === "tools/call") {
        entry.tools =
          message.params?.name === "aulos.getCurrentView"
            ? [{ name: "aulos.getCurrentView" }]
            : [];
      }
    } else {
      if (message.id === undefined) return;
      const key = JSON.stringify([
        direction === "app-to-host" ? "host-to-app" : "app-to-host",
        message.id,
      ]);
      const request = this.pending.get(key);
      if (!request || request.direction === direction) return;
      this.pending.delete(key);
      entry = {
        sequence: ++this.sequence,
        direction,
        method: request.method,
        phase: "response",
        failed:
          "error" in message ||
          ("result" in message && message.result.isError === true),
      };
      if ("result" in message && request.method === "ui/initialize") {
        const capabilities = message.result.hostCapabilities;
        if (capabilities && typeof capabilities === "object")
          entry.capabilityNames = Object.keys(capabilities);
      }
      if (
        "result" in message &&
        request.method === "tools/list" &&
        Array.isArray(message.result.tools)
      ) {
        entry.tools = message.result.tools
          .filter((tool) => tool.name === "aulos.getCurrentView")
          .map((tool) => {
            const visibility = tool._meta?.ui?.visibility;
            return {
              name: "aulos.getCurrentView",
              ...(Array.isArray(visibility)
                ? {
                    visibility: visibility.filter(
                      (value: unknown) => value === "app" || value === "model",
                    ),
                  }
                : {}),
            };
          });
      }
    }
    this.entries.push(entry);
    if (this.entries.length > 100) this.entries.shift();
    try {
      this.log(structuredClone(entry));
    } catch {
      /* Tracing must not disrupt the bridge. */
    }
  }

  private observe(message: JSONRPCMessage, direction: Entry["direction"]) {
    try {
      this.record(message, direction);
    } catch {
      /* Malformed messages still reach the SDK. */
    }
  }

  async start() {
    this.inner.onmessage = (
      message: JSONRPCMessage,
      extra?: MessageExtraInfo,
    ) => {
      this.observe(message, "host-to-app");
      this.onmessage?.(message, extra);
    };
    this.inner.onclose = () => this.onclose?.();
    this.inner.onerror = (error) => this.onerror?.(error);
    await this.inner.start();
  }

  async send(message: JSONRPCMessage, options?: TransportSendOptions) {
    this.observe(message, "app-to-host");
    await this.inner.send(message, options);
  }

  async close() {
    this.pending.clear();
    await this.inner.close();
  }
}
