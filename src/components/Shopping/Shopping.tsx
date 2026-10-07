import { PagedList } from "../Information/PagedList";
import type { ShoppingData } from "../../shared/shopping";

export function shoppingStatus(data: ShoppingData) {
  return data.status === "loading"
    ? "Loading…"
    : data.status === "not-configured"
      ? "Not configured"
      : data.status === "unavailable"
        ? "Unavailable · try refresh"
        : "";
}

export function ShoppingCard({
  data,
  open,
}: {
  data: ShoppingData;
  open: () => void;
}) {
  return (
    <button className="summary-card shopping-card" onClick={open}>
      <span className="card-heading">
        Shopping <span aria-hidden="true">↗</span>
      </span>
      {data.status === "available" ? (
        <>
          <span className="radar-count">
            {data.count === 0 ? (
              "No items"
            ) : (
              <>
                <strong>{data.count}</strong> items
              </>
            )}
          </span>
        </>
      ) : (
        <span role="status">{shoppingStatus(data)}</span>
      )}
    </button>
  );
}

export function ShoppingDetail({
  data,
  category,
  setCategory,
  refresh,
}: {
  data: ShoppingData;
  category: string;
  setCategory: (category: string) => void;
  refresh: () => void;
}) {
  const items = category
    ? data.items.filter((item) => item.category === category)
    : data.items;
  return (
    <>
      <div className="detail-controls shopping-controls">
        <label className="shopping-filter">
          Category
          <select
            aria-label="Category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All</option>
            {data.categories.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <button
          className="text-button"
          disabled={data.status === "loading"}
          onClick={refresh}
        >
          Refresh
        </button>
      </div>
      {shoppingStatus(data) && <p role="status">{shoppingStatus(data)}</p>}
      {data.status === "available" && items.length === 0 && (
        <p className="card-note">No items</p>
      )}
      <PagedList
        items={items}
        className="shopping-list"
        label="Shopping items"
        resetKey={category}
        renderItem={(item, index) => (
          <li key={index}>
            <span
              className="card-note shopping-category"
              aria-label="Category"
              title={item.category}
            >
              {item.category || "—"}
            </span>
            <h2 title={item.name}>{item.name}</h2>
            <span
              className="shopping-price"
              aria-label="Price"
              title={item.price || "—"}
            >
              {item.price || "—"}
            </span>
          </li>
        )}
      />
    </>
  );
}
