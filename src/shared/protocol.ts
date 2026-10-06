import { z } from "zod";
export const TOOL_NAME = "aulos.getShellStatus";
export const UI_URI = "ui://aulos-shell/v0.1.2/home.html";
export const statusSchema = z.object({
  name: z.literal("AULOS Shell"),
  version: z.literal("0.1.0"),
  status: z.literal("ready"),
});
export type ShellStatus = z.infer<typeof statusSchema>;
