import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";

type Store = { id: string; store_domain: string };
type EventType = "FIRST_DETECTED" | "PRICE_DROP" | "PRICE_INCREASE" | "STOCK_CHANGE";
type AlertEvent = {
  product_id: string;
  competitor_id: string;
  store_domain: string;
  title: string;
  product_url: string;
  currency: string | null;
  previous_price: string | number | null;
  current_price: string | number | null;
  previous_stock: boolean | null;
  current_stock: boolean | null;
  event_type: EventType;
  observed_at: string;
};
type Range = "24h" | "7d" | "30d";
type AlertPreferences = { showPriceDrops: boolean; showPriceIncreases: boolean; showStockChanges: boolean; showFirstDetected: boolean };
const defaultAlertPreferences: AlertPreferences = { showPriceDrops: true, showPriceIncreases: true, showStockChanges: true, showFirstDetected: true };
function readAlertPreferences(): AlertPreferences {
  try { return { ...defaultAlertPreferences, ...JSON.parse(localStorage.getItem("alerti_dashboard_preferences") || "{}") }; }
  catch { return defaultAlertPreferences; }
}

const labels: Record<EventType, string> = {
  FIRST_DETECTED: "First detected",
  PRICE_DROP: "Price drop",
  PRICE_INCREASE: "Price increase",
  STOCK_CHANGE: "Stock change",
};

function money(value: string | number | null, currency: string | null) {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  if (currency && /^[A-Z]{3}$/.test(currency)) {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount); }
    catch { /* Use a neutral number when the source currency is unavailable. */ }
  }
  return amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function when(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown time" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function AlertsPage() {
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [range, setRange] = useState<Range>("24h");
  const [storeId, setStoreId] = useState("");
  const [type, setType] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preferences, setPreferences] = useState<AlertPreferences>(defaultAlertPreferences);
  useEffect(() => {
    const update = () => setPreferences(readAlertPreferences());
    update();
    window.addEventListener("alerti:preferences-updated", update);
    window.addEventListener("storage", update);
    return () => { window.removeEventListener("alerti:preferences-updated", update); window.removeEventListener("storage", update); };
  }, []);

  const loadAlerts = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ range, type });
      if (storeId) params.set("store_id", storeId);
      const response = await fetch(`/api/alerti/alerts?${params.toString()}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to load competitor alerts.");
      setEvents(Array.isArray(payload.events) ? payload.events : []);
      setStores(Array.isArray(payload.stores) ? payload.stores : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load competitor alerts.");
    } finally { setLoading(false); }
  }, [range, storeId, type]);

  useEffect(() => { void loadAlerts(); }, [loadAlerts]);

  const visibleEvents = events.filter(event => {
    if (event.event_type === "PRICE_DROP") return preferences.showPriceDrops;
    if (event.event_type === "PRICE_INCREASE") return preferences.showPriceIncreases;
    if (event.event_type === "STOCK_CHANGE") return preferences.showStockChanges;
    return preferences.showFirstDetected;
  });
  const counts = visibleEvents.reduce((result, event) => {
    result[event.event_type] = (result[event.event_type] || 0) + 1;
    return result;
  }, {} as Record<string, number>);

  function eventDescription(event: AlertEvent) {
    if (event.event_type === "PRICE_DROP") return `${money(event.previous_price, event.currency)} → ${money(event.current_price, event.currency)}`;
    if (event.event_type === "PRICE_INCREASE") return `${money(event.previous_price, event.currency)} → ${money(event.current_price, event.currency)}`;
    if (event.event_type === "STOCK_CHANGE") {
      const stock = (value: boolean | null) => value === null ? "Unknown" : value ? "In stock" : "Out of stock";
      return `${stock(event.previous_stock)} → ${stock(event.current_stock)}`;
    }
    return "First observed by Alerti";
  }

  return <section className="alerti-dashboard-page">
    <header className="alerti-dashboard-heading">
      <div><span className="alerti-overline">COMPETITOR CHANGE FEED</span><h1>Alerts<span>.</span></h1><p>Real price, stock and product observations from your monitored competitor stores.</p></div>
      <button type="button" className="alerti-dashboard-refresh" onClick={() => void loadAlerts()} disabled={loading}><Icon name="bell" size={15} /> Refresh</button>
    </header>

    <div className="alerti-alert-filters">
      <label>Time range<select value={range} onChange={event => setRange(event.target.value as Range)}><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select></label>
      <label>Competitor store<select value={storeId} onChange={event => setStoreId(event.target.value)}><option value="">All stores</option>{stores.map(store => <option key={store.id} value={store.id}>{store.store_domain}</option>)}</select></label>
      <label>Change type<select value={type} onChange={event => setType(event.target.value)}><option value="ALL">All changes</option><option value="PRICE_DROP">Price drops</option><option value="PRICE_INCREASE">Price increases</option><option value="STOCK_CHANGE">Stock changes</option><option value="FIRST_DETECTED">First detected</option></select></label>
    </div>

    <div className="alerti-dashboard-stats alerti-alert-stats">
      <article><span>Changes found</span><strong>{visibleEvents.length}</strong></article>
      <article><span>Price drops</span><strong className="is-down">{counts.PRICE_DROP || 0}</strong></article>
      <article><span>Price increases</span><strong className="is-up">{counts.PRICE_INCREASE || 0}</strong></article>
      <article><span>Stock changes</span><strong>{counts.STOCK_CHANGE || 0}</strong></article>
    </div>

    {error && <div className="alerti-dashboard-message is-error" role="alert">{error}</div>}
    <section className="alerti-dashboard-panel alerti-alert-feed">
      <div className="alerti-dashboard-panel__heading"><div><span className="alerti-overline">OBSERVED ACTIVITY</span><h2>Recent competitor changes</h2><p>Events are calculated by comparing consecutive stored product observations.</p></div><span className="alerti-alert-feed__count">{visibleEvents.length} events</span></div>
      {loading ? <div className="alerti-dashboard-empty">Loading observed changes…</div> : visibleEvents.length === 0 ? <div className="alerti-dashboard-empty"><Icon name="bell" size={27} /><strong>No changes found in this range</strong><span>When a successful scan records a price, stock or first-detection change, it will appear here.</span></div> : <div className="alerti-alert-list">
        {visibleEvents.map((event, index) => <article className={`alerti-alert-event alerti-alert-event--${event.event_type.toLowerCase()}`} key={`${event.product_id}-${event.event_type}-${event.observed_at}-${index}`}>
          <span className="alerti-alert-event__icon"><Icon name={event.event_type === "FIRST_DETECTED" ? "plus" : event.event_type === "STOCK_CHANGE" ? "box" : "chart"} size={17} /></span>
          <div className="alerti-alert-event__main"><div className="alerti-alert-event__meta"><strong>{labels[event.event_type]}</strong><span>{event.store_domain}</span></div><a href={event.product_url} target="_blank" rel="noreferrer">{event.title} <Icon name="arrowUp" size={11} /></a><p>{eventDescription(event)}</p></div>
          <time>{when(event.observed_at)}</time>
        </article>)}
      </div>}
    </section>
    <p className="alerti-dashboard-footnote">This feed reports observed catalogue changes. First detected means Alerti saw the product for the first time, not that the competitor definitely launched it during this period. Email alert preferences are not part of this dashboard update.</p>
  </section>;
}
