import type { Dispatch, SetStateAction } from "react";
import type { ShoppingData } from "../../shared/shopping";
import { ShoppingCard, ShoppingDetail } from "../Shopping/Shopping";
import {
  calendarSummary,
  daysAway,
  urgency,
  dateKey,
  type Information as Data,
  type View,
} from "../../shared/information";
export function Information({
  view,
  setView,
  calendar,
  news,
  now,
  timeZone,
  refresh,
  count,
  setCount,
  shopping,
  shoppingCategory,
  setShoppingCategory,
  refreshShopping,
}: {
  view: View;
  setView: Dispatch<SetStateAction<View>>;
  calendar: Data;
  news: Data;
  now: Date;
  timeZone: string;
  refresh: (module: "calendar" | "news") => void;
  count: number;
  setCount: Dispatch<SetStateAction<number>>;
  shopping: ShoppingData;
  shoppingCategory: string;
  setShoppingCategory: (value: string) => void;
  refreshShopping: () => void;
}) {
  const summary = calendarSummary(calendar, now, timeZone);
  const status = (data: Data) =>
    data.status === "loading"
      ? "Loading…"
      : data.status === "not-configured"
        ? "Not configured"
        : data.status === "unavailable"
          ? "Unavailable · try refresh"
          : "";
  const eventDate = (start: string, allDay: boolean) =>
    (allDay ? start : dateKey(new Date(start), timeZone))
      .slice(5)
      .replace("-", "/");
  const eventTime = (start: string, end: string) =>
    `${new Intl.DateTimeFormat("en", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(start))}–${new Intl.DateTimeFormat("en", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(end))}`;
  const remaining = (days: number) => (days === 0 ? "Today" : `In ${days}d`);
  const calendarView = view === "calendar_detail";
  const shoppingView = view === "shopping_detail";
  const data = calendarView ? calendar : news;
  const events = calendar.events.filter((e) =>
    e.allDay
      ? e.end > dateKey(now, timeZone)
      : Date.parse(e.end) > now.getTime() ||
        Date.parse(e.start) >= now.getTime(),
  );
  const total = calendarView ? events.length : news.news.length;
  return (
    <section className="information" aria-label="Today information">
      <div className="information-heading">
        <h1>
          {view === "today_home"
            ? "Today"
            : calendarView
              ? "Calendar"
              : shoppingView
                ? "Shopping"
                : "News"}
        </h1>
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
              setCount(8);
              setView("calendar_detail");
            }}
          >
            <span className="card-heading">
              Calendar <span aria-hidden="true">↗</span>
            </span>
            {calendar.status === "available" ? (
              <>
                <span className="radar-count">
                  <strong>{summary.thisWeek}</strong> this week
                </span>
                <span>{summary.thisMonth} this month</span>
                <span className="card-note">
                  {summary.nextDays === null
                    ? "No upcoming events"
                    : `Next · ${remaining(summary.nextDays)}`}
                </span>
              </>
            ) : (
              <span role="status">{status(calendar)}</span>
            )}
          </button>
          <button
            className="summary-card"
            onClick={() => {
              setCount(6);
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
                <span>
                  {news.summary.total} recent · {news.summary.important ?? 0}{" "}
                  high priority
                </span>
                <span className="card-note top-news">
                  {news.news[0]?.title ?? "No relevant news"}
                </span>
              </>
            ) : (
              <span role="status">{status(news)}</span>
            )}
          </button>
          <ShoppingCard
            data={shopping}
            open={() => {
              setShoppingCategory("");
              setView("shopping_detail");
            }}
          />
        </div>
      ) : shoppingView ? (
        <ShoppingDetail
          data={shopping}
          category={shoppingCategory}
          setCategory={setShoppingCategory}
          refresh={refreshShopping}
        />
      ) : (
        <>
          <div className="detail-controls">
            <span className="card-note">
              {calendarView ? "Next 90 days" : "Last 24h"} · {timeZone}
            </span>
            <button
              className="text-button"
              disabled={data.status === "loading"}
              onClick={() => refresh(calendarView ? "calendar" : "news")}
            >
              Refresh
            </button>
          </div>
          {status(data) && <p role="status">{status(data)}</p>}
          {!!news.summary.failedSources && !calendarView && (
            <p className="card-note">
              {news.summary.failedSources} sources unavailable · showing
              available results
            </p>
          )}
          {data.status === "available" && total === 0 && (
            <p className="card-note">
              {calendarView
                ? "No upcoming events in this range."
                : "No relevant news in this window."}
            </p>
          )}
          <ul className="information-list">
            {calendarView
              ? events.slice(0, count).map((event) => (
                  <li
                    key={event.id}
                    className={`event ${urgency(event, now, timeZone)}`}
                  >
                    <time
                      className="event-date"
                      dateTime={event.start}
                      title={
                        event.allDay
                          ? event.start
                          : dateKey(new Date(event.start), timeZone)
                      }
                    >
                      {eventDate(event.start, event.allDay)}
                    </time>
                    <h2 title={event.title}>{event.title}</h2>
                    <span
                      className="event-time card-note"
                      title={
                        event.allDay
                          ? "All day"
                          : eventTime(event.start, event.end)
                      }
                    >
                      {event.allDay
                        ? "All day"
                        : eventTime(event.start, event.end)}
                    </span>
                    <span className="countdown">
                      {remaining(daysAway(event, now, timeZone))}
                    </span>
                  </li>
                ))
              : news.news.slice(0, count).map((item) => (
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
                ))}
          </ul>
          {total > count && (
            <button
              className="more-button"
              onClick={() => setCount((n) => n + (calendarView ? 8 : 6))}
            >
              More · {total - count} remaining
            </button>
          )}
        </>
      )}
    </section>
  );
}
