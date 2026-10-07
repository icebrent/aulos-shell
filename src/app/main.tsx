import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import { Clock } from "../components/Clock/Clock";
import { Weather } from "../components/Weather/Weather";
import { Pet } from "../components/Pet/Pet";
import { host } from "../host";
import { mobileLayout, MOBILE_APP_SPACING } from "../host/mobileLayout";
import "./style.css";
import { Information } from "../components/Information/Information";
import { emptyInformation, type View } from "../shared/information";
import { modelContext, type DataStatus } from "../shared/modelContext";
import { emptyShopping } from "../shared/shopping";
function Shell() {
  const context = useSyncExternalStore(host.subscribe, host.getSnapshot);
  const [view, setView] = useState<View>("time_home");
  const [calendar, setCalendar] = useState(() => emptyInformation("calendar"));
  const [news, setNews] = useState(() => emptyInformation("news"));
  const [shopping, setShopping] = useState(() => emptyShopping());
  const [shoppingCategory, setShoppingCategory] = useState("");
  const shoppingVersion = useRef(0);
  const [now, setNow] = useState(() => new Date());
  const [count, setCount] = useState(8);
  const [dataStatus, setDataStatus] = useState<DataStatus>({});
  const [shareStatus, setShareStatus] = useState<
    "idle" | "sharing" | "shared" | "error"
  >("idle");
  const sharing = useRef(false);
  const [isSharing, setIsSharing] = useState(false);
  const currentView = useRef(view);
  currentView.current = view;
  const newsSelection = { newsHours: 24, newsSource: "" };
  const setWeatherStatus = useCallback((weather: DataStatus["weather"]) => {
    if (weather)
      setDataStatus((previous) =>
        previous.weather === weather ? previous : { ...previous, weather },
      );
  }, []);
  const versions = useRef({ calendar: 0, news: 0 });
  const requested = useRef(false);
  const alive = useRef(true);
  const informationZone = useRef<HTMLDivElement>(null);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  useEffect(() => {
    if (informationZone.current) informationZone.current.scrollTop = 0;
    setShareStatus("idle");
  }, [view]);
  async function refresh(module: "calendar" | "news") {
    const run = ++versions.current[module];
    const setter = module === "calendar" ? setCalendar : setNews;
    setter(emptyInformation(module));
    try {
      const result = await host.informationRequest({
        module,
        timeZone,
        hours: newsSelection.newsHours,
        source: newsSelection.newsSource,
      });
      if (alive.current && run === versions.current[module]) {
        setter(result);
        if (result.status !== "loading")
          setDataStatus((previous) => ({
            ...previous,
            [module]: result.status,
          }));
      }
    } catch {
      if (alive.current && run === versions.current[module]) {
        setter(emptyInformation(module, "unavailable"));
        setDataStatus((previous) => ({ ...previous, [module]: "unavailable" }));
      }
    }
  }
  async function refreshShopping() {
    const run = ++shoppingVersion.current;
    setShopping(emptyShopping());
    try {
      const result = await host.shoppingRequest();
      if (alive.current && run === shoppingVersion.current) {
        setShopping(result);
        setShoppingCategory((category) =>
          result.categories.includes(category) ? category : "",
        );
        const status = result.status;
        if (status !== "loading")
          setDataStatus((previous) => ({
            ...previous,
            shopping: status,
          }));
      }
    } catch {
      if (alive.current && run === shoppingVersion.current) {
        setShopping(emptyShopping("unavailable"));
        setShoppingCategory("");
        setDataStatus((previous) => ({ ...previous, shopping: "unavailable" }));
      }
    }
  }
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => {
      clearInterval(timer);
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (view === "time_home" || !context.ready || requested.current) return;
    requested.current = true;
    void refresh("calendar");
    void refresh("news");
    void refreshShopping();
  }, [view, context.ready]);
  const semanticContext = modelContext(
    view,
    timeZone,
    dataStatus,
    newsSelection,
    shoppingCategory,
  );
  const fingerprint = JSON.stringify(semanticContext);
  async function askAboutView() {
    if (!host.shareViewContext || !context.ready || sharing.current) return;
    sharing.current = true;
    setIsSharing(true);
    const sharedView = view;
    setShareStatus("sharing");
    try {
      await host.shareViewContext(semanticContext);
      if (alive.current && currentView.current === sharedView)
        setShareStatus("shared");
    } catch {
      if (alive.current && currentView.current === sharedView)
        setShareStatus("error");
    } finally {
      sharing.current = false;
      if (alive.current) setIsSharing(false);
    }
  }
  useEffect(() => {
    if (shareStatus !== "shared") return;
    const timer = setTimeout(() => setShareStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [shareStatus]);
  useEffect(() => {
    // Local snapshot only. No model-context update, message or server request.
    host.setViewContext(JSON.parse(fingerprint));
  }, [fingerprint]);
  useEffect(() => {
    if (import.meta.env.DEV) {
      const debugWindow = window as Window & {
        aulosDebugState?: () => unknown;
      };
      debugWindow.aulosDebugState = () => ({
        calendar,
        news,
        shopping,
        visibleCount: count,
      });
      return () => {
        delete debugWindow.aulosDebugState;
      };
    }
  }, [calendar, news, shopping, count]);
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
  const resolved = context.theme ?? (systemDark ? "dark" : "light");
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);
  return (
    <main
      className={`shell ${host.mode} ${layout.compact ? "mobile" : ""} ${view !== "time_home" ? "information-page" : ""}`}
      data-view={view}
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
        <div className="header-actions">
          {host.mode === "mcp" && (
            <div className="share-view-control">
              <button
                className="icon-button share-view"
                aria-label="Ask about this page"
                title="Ask about this page · add page context"
                disabled={!context.ready || isSharing}
                onClick={() => void askAboutView()}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  {shareStatus === "shared" ? (
                    <path d="m5 12 4 4 10-10" />
                  ) : (
                    <>
                      <path d="M14 4H6a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h2v3l4-3h6a3 3 0 0 0 3-3v-3" />
                      <path d="M15 3h6v6m0-6-9 9" />
                    </>
                  )}
                </svg>
              </button>
              <span className="share-view-feedback" role="status">
                {shareStatus === "sharing"
                  ? "Adding…"
                  : shareStatus === "shared"
                    ? "Page context added"
                    : shareStatus === "error"
                      ? "Could not add · retry"
                      : ""}
              </span>
            </div>
          )}
          <button
            className="icon-button view-toggle"
            aria-label={view === "time_home" ? "Open Today" : "Open Time"}
            title={view === "time_home" ? "Today" : "Time"}
            onClick={() =>
              setView(view === "time_home" ? "today_home" : "time_home")
            }
          >
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              {view === "time_home" ? (
                <>
                  <rect x="4" y="5" width="16" height="15" rx="3" />
                  <path d="M8 3v4m8-4v4M4 10h16m-11 4h2m2 0h2m-6 3h2" />
                </>
              ) : (
                <>
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 7v5l3 2" />
                </>
              )}
            </svg>
          </button>
        </div>
      </header>
      <div className="scene">
        <div className="mobile-information-zone" ref={informationZone}>
          <div className="time-content" hidden={view !== "time_home"}>
            <Clock />
            <Weather onAvailability={setWeatherStatus} />
          </div>
          {view !== "time_home" && (
            <>
              <Information
                view={view}
                setView={setView}
                calendar={calendar}
                news={news}
                now={now}
                timeZone={timeZone}
                refresh={(module) => void refresh(module)}
                count={count}
                setCount={setCount}
                shopping={shopping}
                shoppingCategory={shoppingCategory}
                setShoppingCategory={setShoppingCategory}
                refreshShopping={() => void refreshShopping()}
              />
              {host.mode === "mcp" && (
                <p className="context-status" role="status">
                  Use the chat icon to ask about this page
                </p>
              )}
            </>
          )}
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
