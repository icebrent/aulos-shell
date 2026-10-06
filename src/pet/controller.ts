export type PetState = "idle" | "connecting" | "working" | "success" | "error";
export type PetEvent = "connect" | "ready" | "start" | "succeed" | "fail";
export class PetController {
  private state: PetState = "idle";
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  constructor(private settleMs = 2400) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  dispatch(event: PetEvent) {
    clearTimeout(this.timer);
    this.set(
      (
        {
          connect: "connecting",
          ready: "idle",
          start: "working",
          succeed: "success",
          fail: "error",
        } as const
      )[event],
    );
    if (event === "succeed" || event === "fail")
      this.timer = setTimeout(() => this.set("idle"), this.settleMs);
  }
  private set(state: PetState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
  dispose() {
    clearTimeout(this.timer);
    this.listeners.clear();
  }
}
