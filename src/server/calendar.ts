import ICAL from "ical.js";
import { createHash } from "node:crypto";
import { dateKey, type CalendarEvent } from "../shared/information.js";

// Floating times use the calendar's timezone, then the viewer timezone.
function instant(time: InstanceType<typeof ICAL.Time>, timeZone: string): Date {
  if (time.zone.tzid !== "floating") return time.toJSDate();
  const target = Date.UTC(
    time.year,
    time.month - 1,
    time.day,
    time.hour,
    time.minute,
    time.second,
  );
  let value = target;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(value));
    const part = (key: string) =>
      Number(parts.find((p) => p.type === key)!.value);
    const actual = Date.UTC(
      part("year"),
      part("month") - 1,
      part("day"),
      part("hour"),
      part("minute"),
      part("second"),
    );
    const correction = target - actual;
    value += correction;
    if (!correction) break;
  }
  return new Date(value);
}
export function parseCalendar(
  text: string,
  now: Date,
  until: Date,
  timeZone: string,
  secret = "",
): CalendarEvent[] {
  const component = new ICAL.Component(ICAL.parse(text));
  if (component.name !== "vcalendar") throw new Error("Invalid calendar");
  const floatingZone = String(
    component.getFirstPropertyValue("x-wr-timezone") ?? timeZone,
  );
  new Intl.DateTimeFormat("en", { timeZone: floatingZone });
  const events = component
    .getAllSubcomponents("vevent")
    .map((c) => new ICAL.Event(c));
  for (const event of events) {
    for (const name of [
      "dtstart",
      "dtend",
      "recurrence-id",
      "rdate",
      "exdate",
    ]) {
      for (const prop of event.component.getAllProperties(name)) {
        const tzid = prop.getParameter("tzid");
        if (
          tzid &&
          !["UTC", "GMT"].includes(String(tzid)) &&
          !component.getTimeZoneByID(String(tzid))
        )
          throw new Error("Missing timezone definition");
      }
    }
  }
  const output = new Map<string, CalendarEvent>();
  const today = dateKey(now, timeZone),
    lastDay = dateKey(until, timeZone);
  let iterations = 0;
  const append = (
    event: InstanceType<typeof ICAL.Event>,
    start: InstanceType<typeof ICAL.Time>,
    end: InstanceType<typeof ICAL.Time>,
    recurrence: string,
  ) => {
    if (event.component.getFirstPropertyValue("status") === "CANCELLED") return;
    const allDay = start.isDate;
    const startValue = allDay
      ? start.toString()
      : instant(start, floatingZone).toISOString();
    const endValue = allDay
      ? end.toString()
      : instant(end, floatingZone).toISOString();
    if (
      allDay
        ? endValue <= today || startValue > lastDay
        : (Date.parse(endValue) <= now.getTime() &&
            Date.parse(startValue) < now.getTime()) ||
          Date.parse(startValue) >= until.getTime()
    )
      return;
    let title = event.summary || "Untitled";
    if (secret) title = title.split(secret).join("[private calendar]");
    title = title.replace(
      /https?:\/\/calendar\.google\.com\/calendar\/ical\/[^\s]+/gi,
      "[private calendar]",
    );
    const id = createHash("sha256")
      .update(`${event.uid}:${recurrence}`)
      .digest("hex")
      .slice(0, 24);
    output.set(id, { id, title, start: startValue, end: endValue, allDay });
  };
  for (const event of events.filter((e) => !e.isRecurrenceException())) {
    if (!event.component.hasProperty("dtstart")) continue;
    if (!event.isRecurring()) {
      append(event, event.startDate, event.endDate, event.startDate.toString());
      continue;
    }
    const iterator = event.iterator();
    let occurrence;
    while ((occurrence = iterator.next())) {
      if (++iterations > 100000) throw new Error("Calendar expansion limit");
      if (
        occurrence.isDate
          ? occurrence.toString() > lastDay
          : instant(occurrence, floatingZone) >= until
      )
        break;
      const details = event.getOccurrenceDetails(occurrence);
      append(
        details.item,
        details.startDate,
        details.endDate,
        occurrence.toString(),
      );
    }
  }
  // Explicit moved instances can enter the range even when the original recurrence is outside it.
  for (const event of events.filter(
    (e) => e.isRecurrenceException() && e.component.hasProperty("dtstart"),
  ))
    append(
      event,
      event.startDate,
      event.endDate,
      event.recurrenceId.toString(),
    );
  const timestamp = (e: CalendarEvent) =>
    e.allDay
      ? instant(
          ICAL.Time.fromDateTimeString(`${e.start}T00:00:00`),
          timeZone,
        ).getTime()
      : Date.parse(e.start);
  return [...output.values()].sort((a, b) => timestamp(a) - timestamp(b));
}
