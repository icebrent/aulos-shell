import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Clock } from "../components/Clock/Clock";
import { Weather } from "../components/Weather/Weather";
import { Pet } from "../components/Pet/Pet";
import { host } from "../host";
import { mobileLayout, MOBILE_APP_SPACING } from "../host/mobileLayout";
import { readSetting, writeSetting } from "../services/storage";
import "./style.css";
type Theme = "auto" | "light" | "dark";
function Shell() {
  const context = useSyncExternalStore(host.subscribe, host.getSnapshot);
  const [viewportWidth, setViewportWidth] = useState(() => innerWidth);
  useEffect(() => {
    const resize = () => setViewportWidth(innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const layout = mobileLayout(host.mode, context, viewportWidth);
  const petState = useSyncExternalStore(
    host.pet.subscribe,
    host.pet.getSnapshot,
  );
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = readSetting("theme");
    return saved === "light" || saved === "dark" ? saved : "auto";
  });
  const [systemDark, setSystemDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    void host.connect();
    return () => host.dispose();
  }, []);
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const change = () => setSystemDark(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const resolved =
    theme === "auto"
      ? (context.theme ?? (systemDark ? "dark" : "light"))
      : theme;
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);
  function cycleTheme() {
    const next: Theme =
      theme === "auto" ? "light" : theme === "light" ? "dark" : "auto";
    setTheme(next);
    writeSetting("theme", next);
  }
  return (
    <main
      className={`shell ${host.mode} ${layout.compact ? "mobile" : ""}`}
      style={
        {
          "--host-bottom": `${context.bottomInset}px`,
          "--mobile-top-reserve": `${layout.topReserve}px`,
          "--mobile-app-spacing": `${MOBILE_APP_SPACING}px`,
          "--host-left": `${context.leftInset ?? 0}px`,
          "--host-right": `${context.rightInset ?? 0}px`,
        } as React.CSSProperties
      }
    >
      <div className="ambient" aria-hidden="true">
        <div className="ambient-ring ring-one" />
        <div className="ambient-ring ring-two" />
        <div className="horizon" />
      </div>
      <header>
        <div className="brand">
          <a className="wordmark" href="#" aria-label="AULOS home">
            AULOS<span className="wordmark-dot">.</span>
          </a>
          {host.mode === "mcp" && (
            <span
              className="mobile-bridge"
              data-status={context.status ?? "working"}
              role="status"
              aria-label={context.message}
              title={context.message}
            />
          )}
        </div>
        <button
          className="theme-button"
          onClick={cycleTheme}
          aria-label={`Appearance: ${theme}. Change appearance.`}
        >
          <span aria-hidden="true">{resolved === "dark" ? "◐" : "◑"}</span>
          <span>
            {theme === "auto" ? "Auto" : theme === "dark" ? "Dark" : "Light"}
          </span>
        </button>
      </header>
      <div className="scene">
        <div className="mobile-information-zone">
          <Clock />
          <Weather />
        </div>
        <div className="mobile-ambient-zone">
          <Pet controller={host.pet} />
          <div className="scene-label" aria-hidden="true">
            <span className="small-line" />
            SPACE FOR THE EVERYDAY
          </div>
        </div>
      </div>
      <footer>
        <div className="readiness" aria-live="polite">
          <span
            className={`status-dot ${context.ready ? "ready" : ""}`}
            aria-hidden="true"
          />
          {context.message}
        </div>
        {host.mode === "mcp" ? (
          <button
            className="text-button check-button"
            disabled={!context.ready || petState === "working"}
            onClick={() => {
              void host.checkStatus().catch(() => {});
            }}
          >
            {petState === "working" ? "Checking…" : "Check connection"}{" "}
            <span aria-hidden="true">↗</span>
          </button>
        ) : (
          <span className="footer-note">A personal AI home screen</span>
        )}
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Shell />);
