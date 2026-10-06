import { useEffect, useState } from "react";
export function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
    };
    tick();
    const visible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  const weekday = now.toLocaleDateString("en", { weekday: "long" });
  const date = now.toLocaleDateString("en", { month: "long", day: "numeric" });
  const time = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <section className="clock" aria-label="Local date and time">
      <p className="date">
        {weekday}
        <span> · </span>
        {date}
      </p>
      <time className="time" dateTime={now.toISOString()}>
        {time}
      </time>
      <p className="clock-note">A little space to just be.</p>
    </section>
  );
}
