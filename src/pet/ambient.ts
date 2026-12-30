import type { PetController } from "./controller";

const moods = ["greet", "think", "focus", "coffee", "sleep"] as const;
export type PetMood = (typeof moods)[number];
export class AmbientPet {
  private mood: PetMood | null = null;
  private previous: PetMood | null = null;
  private enabled = false;
  private timer?: ReturnType<typeof setTimeout>;
  private unsubscribe?: () => void;
  private listeners = new Set<() => void>();
  constructor(
    private source: PetController,
    private random = Math.random,
  ) {}
  getSnapshot = () => this.mood;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  start() {
    this.unsubscribe ??= this.source.subscribe(() => this.reset());
  }
  setEnabled(enabled: boolean) {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.reset();
  }
  private set(mood: PetMood | null) {
    if (this.mood === mood) return;
    this.mood = mood;
    this.listeners.forEach((listener) => listener());
  }
  private reset() {
    clearTimeout(this.timer);
    this.set(null);
    this.schedule();
  }
  private schedule() {
    if (!this.enabled || this.source.getSnapshot() !== "idle") return;
    this.timer = setTimeout(
      () => {
        if (!this.enabled || this.source.getSnapshot() !== "idle") return;
        const choices = moods.filter((mood) => mood !== this.previous);
        const mood = choices[Math.floor(this.random() * choices.length)];
        this.previous = mood;
        this.set(mood);
        this.timer = setTimeout(() => this.reset(), 2400);
      },
      15000 + this.random() * 20000,
    );
  }
  dispose() {
    this.enabled = false;
    clearTimeout(this.timer);
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.set(null);
  }
}
