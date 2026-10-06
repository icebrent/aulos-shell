import { useEffect, useMemo, useSyncExternalStore } from "react";
import { AmbientPet } from "../../pet/ambient";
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
  const ambient = useMemo(() => new AmbientPet(controller), [controller]);
  const mood = useSyncExternalStore(ambient.subscribe, ambient.getSnapshot);
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () =>
      ambient.setEnabled(!document.hidden && !reduced.matches);
    ambient.start();
    update();
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      reduced.removeEventListener("change", update);
      ambient.dispose();
    };
  }, [ambient]);
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  return (
    <section
      className="companion"
      aria-label="Your companion"
      data-state={state}
      data-mood={state === "idle" ? (mood ?? undefined) : undefined}
    >
      <div className="pet-orbit" aria-hidden="true" />
      <div className="pet-shadow" aria-hidden="true" />
      <img
        className="pet"
        src={
          __MCP_MODE__
            ? __PET_ASSETS__[state === "idle" && mood ? mood : poses[state]]
            : `/pet/${state === "idle" && mood ? mood : poses[state]}.png`
        }
        width="637"
        height="393"
        alt="White-haired winged companion"
        draggable="false"
      />
      <p className="pet-caption" aria-live="polite">
        {captions[state]}
      </p>
    </section>
  );
}
