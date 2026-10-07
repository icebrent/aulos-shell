import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

// Page only the UI collection; resizing and navigation never request server data.
export function PagedList<T>({
  items,
  renderItem,
  className = "",
  label,
  resetKey,
}: {
  items: T[];
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
  label: string;
  resetKey: string;
}) {
  const list = useRef<HTMLUListElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [capacity, setCapacity] = useState(0);
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const measure = () => {
      // The probe uses the same CSS height as the rows, including rem/font scaling.
      const rowHeight = probe.current?.getBoundingClientRect().height ?? 0;
      const next =
        rowHeight > 0
          ? Math.max(0, Math.floor((element.clientHeight - 1) / rowHeight))
          : 0;
      setCapacity((previous) => (previous === next ? previous : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (probe.current) observer.observe(probe.current);
    measure();
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => setPage(0), [resetKey, items.length]);
  const pages =
    capacity > 0 ? Math.max(1, Math.ceil(items.length / capacity)) : 1;
  const current = Math.min(page, pages - 1);
  const start = current * capacity;
  return (
    <div className={`paged-results ${className}`}>
      <span ref={probe} className="page-row-probe" aria-hidden="true" />
      <ul
        ref={list}
        className={`information-list paged-list ${className}`}
        aria-label={label}
        data-page-size={capacity}
      >
        {items
          .slice(start, start + capacity)
          .map((item, index) => renderItem(item, start + index))}
      </ul>
      <nav className="list-pagination" aria-label={`${label} pages`}>
        <button
          disabled={current === 0 || capacity === 0}
          onClick={() => setPage(current - 1)}
        >
          Previous
        </button>
        <span role="status">
          {capacity === 0 && items.length > 0
            ? "More space needed"
            : `${items.length === 0 ? 0 : start + 1}–${Math.min(start + capacity, items.length)} of ${items.length}`}
        </span>
        <button
          disabled={current >= pages - 1 || capacity === 0}
          onClick={() => setPage(current + 1)}
        >
          Next
        </button>
      </nav>
    </div>
  );
}
