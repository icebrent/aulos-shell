import { useSyncExternalStore } from "react";
import type { PetController, PetState } from "../../pet/controller";
const poses: Record<PetState, string> = {
  idle: "idle",
  connecting: "greet",
  working: "think",
  success: "happy",
  error: "think",
};
const captions: Record<PetState, string> = {
  idle: "Here with you.",
  connecting: "Hello, host.",
  working: "One moment…",
  success: "All connected.",
  error: "Let’s try again.",
};
export function Pet({ controller }: { controller: PetController }) {
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  return (
    <section
      className="companion"
      aria-label="Your companion"
      data-state={state}
    >
      <div className="pet-orbit" aria-hidden="true" />
      <div className="pet-shadow" aria-hidden="true" />
      <img
        className="pet"
        src={
          __MCP_MODE__
            ? __PET_ASSETS__[poses[state]]
            : `/pet/${poses[state]}.png`
        }
        width="637"
        height="393"
        alt={`White-haired winged companion, ${state}`}
        draggable="false"
      />
      <p className="pet-caption" aria-live="polite">
        {captions[state]}
      </p>
    </section>
  );
}
