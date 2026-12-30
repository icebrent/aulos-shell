import type { Dispatch, SetStateAction } from "react";
import { PagedList } from "./PagedList";
import { type Information as Data, type View } from "../../shared/information";
export function Information({
  view,
  setView,
  news,
  timeZone,
  refresh,
}: {
  view: View;
  setView: Dispatch<SetStateAction<View>>;
  news: Data;
  timeZone: string;
  refresh: () => void;
}) {
  const status = () =>
    news.status === "loading"
      ? "Loading…"
      : news.status === "not-configured"
        ? "Not configured"
        : news.status === "unavailable"
          ? "Unavailable · try refresh"
          : "";
  return (
    <section
      className={`information ${view === "today_home" ? "" : "detail-information"}`}
      aria-label="Today information"
    >
      <div className="information-heading">
        <h1>{view === "today_home" ? "Today" : "News"}</h1>
        {view !== "today_home" && (
          <button
            className="icon-button"
            aria-label="Back to Today"
            title="Back to Today"
            onClick={() => setView("today_home")}
          >
            ←
          </button>
        )}
      </div>
      {view === "today_home" ? (
        <div className="summary-cards">
          <button
            className="summary-card"
            onClick={() => {
              setView("rss_detail");
            }}
          >
            <span className="card-heading">
              News <span aria-hidden="true">↗</span>
            </span>
            {news.status === "available" ? (
              <>
                <span className="radar-count">
                  <strong>{news.summary.relevant ?? 0}</strong> relevant
                </span>
              </>
            ) : (
              <span role="status">{status()}</span>
            )}
          </button>
        </div>
      ) : (
        <>
          <div className="detail-controls">
            <span className="card-note">Last 24h · {timeZone}</span>
            <button
              className="text-button"
              disabled={news.status === "loading"}
              onClick={refresh}
            >
              Refresh
            </button>
          </div>
          {status() && <p role="status">{status()}</p>}
          {!!news.summary.failedSources && (
            <p className="card-note">
              {news.summary.failedSources} sources unavailable · showing
              available results
            </p>
          )}
          {news.status === "available" && news.news.length === 0 && (
            <p className="card-note">No relevant news in this window.</p>
          )}
          <PagedList
            items={news.news}
            className="news-list"
            label="News articles"
            resetKey={news.generatedAt}
            renderItem={(item) => (
              <li key={item.id} className="news-item">
                <div className="item-meta">
                  <span className="news-source" title={item.source}>
                    {item.source}
                  </span>
                  <time dateTime={item.publishedAt}>
                    {new Intl.DateTimeFormat("en", {
                      timeZone,
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      hourCycle: "h23",
                    }).format(new Date(item.publishedAt))}
                  </time>
                </div>
                <h2 title={item.title}>
                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {item.title} <span aria-hidden="true">↗</span>
                    </a>
                  ) : (
                    item.title
                  )}
                </h2>
              </li>
            )}
          />
        </>
      )}
    </section>
  );
}
