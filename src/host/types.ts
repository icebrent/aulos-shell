import type { ShellStatus } from "../shared/protocol";
import type { PetController } from "../pet/controller";
export type HostSnapshot = {
  ready: boolean;
  message: string;
  theme?: "light" | "dark";
  bottomInset: number;
  topInset?: number;
  leftInset?: number;
  rightInset?: number;
  platform?: "web" | "desktop" | "mobile";
  displayMode?: "inline" | "fullscreen" | "pip";
  containerWidth?: number;
  status?: "connected" | "working" | "error";
};
export interface HostAdapter {
  mode: "standalone" | "mcp";
  pet: PetController;
  getSnapshot(): HostSnapshot;
  subscribe(listener: () => void): () => void;
  connect(): Promise<void>;
  checkStatus(): Promise<ShellStatus>;
  dispose(): void;
}
