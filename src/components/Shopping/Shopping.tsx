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
            <strong>{data.count}</strong> items
          </span>
          <span
            className="card-note shopping-categories"
            title={data.categories.join(" · ")}
          >
            {data.count === 0 ? "No items" : data.categories.join(" · ")}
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
          分类
          <select
            aria-label="分类"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">全部</option>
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
      <ul
        className="information-list shopping-list"
        aria-label="Shopping items"
      >
        {items.map((item, index) => (
          <li key={index}>
            <span className="card-note" aria-label="分类">
              {item.category || "—"}
            </span>
            <h2 aria-label="名称">{item.name}</h2>
            <span aria-label="价格">{item.price || "—"}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
