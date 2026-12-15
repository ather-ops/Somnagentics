import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import DirectionalPriceChart from "./DirectionalPriceChart";

type Product = {
  id: string;
  competitor_id: string;
  store_domain: string;
  source_product_id: string;
  title: string;
  product_url: string;
  price: string | number | null;
  currency: string | null;
  in_stock: boolean | null;
  image_url: string | null;
  first_seen_at: string;
  last_seen_at: string;
};

type Competitor = {
  id: string;
  store_domain: string;
  platform: string;
  status: string;
  verification_error: string | null;
  catalogue_status: string;
  catalogue_error: string | null;
  catalogue_checked_at: string | null;
  product_count: number;
};

type Observation = {
  price: string | number | null;
  currency: string | null;
  in_stock: boolean | null;
  observed_at: string;
};

type Range = "24h" | "7d" | "30d";

const ranges: { value: Range; label: string }[] = [
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];

function formatPrice(value: string | number | null, currency: string | null) {
  if (value === null || value === undefined || value === "") return "Price unavailable";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Price unavailable";
  if (currency && /^[A-Z]{3}$/.test(currency)) {
    try {
      return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
    } catch { /* Fall back to a currency-neutral value. */ }
  }
  return amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function formatDate(value: string, options: Intl.DateTimeFormatOptions = {}) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString(undefined, options);
}

export default function ProductIntelligencePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [range, setRange] = useState<Range>("24h");
  const [history, setHistory] = useState<Observation[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState("");

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/alerti/products", { credentials: "same-origin" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to load products.");
      const nextProducts = Array.isArray(payload.products) ? payload.products : [];
      setProducts(nextProducts);
      setCompetitors(Array.isArray(payload.competitors) ? payload.competitors : []);
      setSelectedId(current => current && nextProducts.some((product: Product) => product.id === current)
        ? current : nextProducts[0]?.id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load product intelligence.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadProducts(); }, [loadProducts]);

  useEffect(() => {
    if (!selectedId) {
      setHistory([]);
      return;
    }
    let active = true;
    setHistoryLoading(true);
    fetch(`/api/alerti/products?product_id=${encodeURIComponent(selectedId)}&range=${range}`, { credentials: "same-origin" })
      .then(async response => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload?.error || "Unable to load price history.");
        if (active) setHistory(Array.isArray(payload.history) ? payload.history : []);
      })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load price history.");
      })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [selectedId, range]);

  const filteredProducts = selectedStoreId
    ? products.filter(product => product.competitor_id === selectedStoreId)
    : products;
  const selected = filteredProducts.find(product => product.id === selectedId) || filteredProducts[0] || null;
  const latest = history.length ? history[history.length - 1] : null;
  const pricedObservations = history.filter(item => item.price !== null && Number.isFinite(Number(item.price)));
  const firstPriced = pricedObservations[0];
  const lastPriced = pricedObservations[pricedObservations.length - 1];
  const delta = pricedObservations.length >= 2 && firstPriced && lastPriced && Number(firstPriced.price) !== 0
    ? Number(lastPriced.price) - Number(firstPriced.price) : null;
  const deltaPercent = delta !== null && firstPriced
    ? (delta / Number(firstPriced.price)) * 100 : null;
  const inaccessible = competitors.filter(store =>
    store.catalogue_status === "blocked" || (store.platform === "shopify" && store.verification_error?.startsWith("catalogue_blocked")));

  return <section className="alerti-products-page">
    <header className="alerti-products-heading">
      <div><span className="alerti-overline">COMPETITIVE INTELLIGENCE</span><h1>Product intelligence<span>.</span></h1><p>Track competitor products, observed prices and stock changes over time.</p></div>
      <button type="button" className="alerti-products-refresh" onClick={() => void loadProducts()} disabled={loading}><Icon name="search" size={15} /> Refresh data</button>
    </header>

    <div className="alerti-products-stats">
      <article><span>Tracked products</span><strong>{products.length}</strong></article>
      <article><span>Competitors</span><strong>{competitors.length}</strong></article>
      <article><span>Stores with products</span><strong>{competitors.filter(store => store.product_count > 0).length}</strong></article>
    </div>

    {error && <div className="alerti-products-error" role="alert">{error}</div>}

    {loading ? <div className="alerti-products-empty"><span className="alerti-products-spinner" /><strong>Loading product intelligence...</strong></div> :
      products.length === 0 ? <div className="alerti-products-empty">
        <Icon name="chart" size={30} />
        <h2>No product data collected yet</h2>
        <p>Discover products from a verified competitor in Stores. Alerti will show price history here after it records observations.</p>
        {inaccessible.length > 0 && <div className="alerti-products-blocked"><strong>Catalogue access unavailable</strong><span>{inaccessible.map(store => store.store_domain).join(", ")} cannot currently provide a public product catalogue. Alerti will not invent product or price data.</span></div>}
        <a href="/alerti/app/stores">Go to competitor stores <Icon name="arrow" size={14} /></a>
      </div> : filteredProducts.length === 0 ? <div className="alerti-products-empty">
        <label className="alerti-product-store-filter" htmlFor="alerti-product-store-empty">Store</label>
        <select id="alerti-product-store-empty" className="alerti-product-store-select" value={selectedStoreId} onChange={event => {
          const nextStoreId = event.target.value;
          setSelectedStoreId(nextStoreId);
          const nextProduct = products.find(product => !nextStoreId || product.competitor_id === nextStoreId);
          setSelectedId(nextProduct?.id || "");
          setHistory([]);
        }}>
          <option value="">All stores</option>
          {competitors.map(store => <option key={store.id} value={store.id}>{store.store_domain} · {store.product_count}</option>)}
        </select>
        <Icon name="box" size={28} />
        <h2>No products for this store yet</h2>
        <p>Products appear here after Alerti records a successful catalogue scan for this competitor.</p>
      </div> : <div className="alerti-products-layout">
        <aside className="alerti-product-list">
          <div className="alerti-product-list__heading"><strong>Products by store</strong><span>{filteredProducts.length}</span></div>
          <label className="alerti-product-store-filter" htmlFor="alerti-product-store">Store</label>
          <select id="alerti-product-store" className="alerti-product-store-select" value={selectedStoreId} onChange={event => {
            const nextStoreId = event.target.value;
            setSelectedStoreId(nextStoreId);
            const nextProduct = products.find(product => !nextStoreId || product.competitor_id === nextStoreId);
            setSelectedId(nextProduct?.id || "");
            setHistory([]);
          }}>
            <option value="">All stores</option>
            {competitors.map(store => <option key={store.id} value={store.id}>{store.store_domain} · {store.product_count}</option>)}
          </select>
          {filteredProducts.map(product => <button type="button" key={product.id} className={product.id === selectedId ? "alerti-product-item is-selected" : "alerti-product-item"} onClick={() => setSelectedId(product.id)}>
            {product.image_url ? <img src={product.image_url} alt="" loading="lazy" /> : <span className="alerti-product-item__placeholder"><Icon name="box" size={18} /></span>}
            <span className="alerti-product-item__copy"><strong>{product.title}</strong><small>{product.store_domain}</small><b>{formatPrice(product.price, product.currency)}</b></span>
          </button>)}
        </aside>

        <main className="alerti-product-detail">
          {selected && <>
            <div className="alerti-product-detail__top">
              <div className="alerti-product-detail__identity">
                {selected.image_url && <img src={selected.image_url} alt="" />}
                <div><span className="alerti-overline">{selected.store_domain}</span><h2>{selected.title}</h2><a href={selected.product_url} target="_blank" rel="noreferrer">View competitor product <Icon name="arrowUp" size={12} /></a></div>
              </div>
              <span className={selected.in_stock === true ? "alerti-stock-pill is-in" : selected.in_stock === false ? "alerti-stock-pill is-out" : "alerti-stock-pill"}>{selected.in_stock === true ? "In stock" : selected.in_stock === false ? "Out of stock" : "Stock unknown"}</span>
            </div>

            <div className="alerti-product-metrics">
              <article><span>Latest observed price</span><strong>{formatPrice(selected.price, selected.currency)}</strong><small>Last seen {formatDate(selected.last_seen_at, { dateStyle: "medium", timeStyle: "short" })}</small></article>
              <article><span>Price movement</span><strong className={delta === null ? "" : delta < 0 ? "is-down" : delta > 0 ? "is-up" : ""}>{deltaPercent === null ? "Not enough data" : `${delta !== null && delta > 0 ? "+" : ""}${deltaPercent.toFixed(2)}%`}</strong><small>{delta === null ? "Need at least two priced observations" : `${delta !== null && delta > 0 ? "+" : ""}${formatPrice(delta, selected.currency)} over ${range}`}</small></article>
            </div>

            <section className="alerti-price-panel">
              <div className="alerti-price-panel__heading"><div><h3>Price history</h3><p>Recorded observations, not estimated prices.</p></div><div className="alerti-range-tabs" aria-label="Price history range">{ranges.map(option => <button type="button" key={option.value} className={range === option.value ? "is-active" : ""} onClick={() => setRange(option.value)}>{option.label}</button>)}</div></div>
              {historyLoading ? <div className="alerti-price-loading">Loading observations...</div> : <DirectionalPriceChart observations={history} currency={latest?.currency || selected.currency} />}
              <div className="alerti-price-panel__footer"><span>{history.length} observations in selected period</span><span>First seen {formatDate(selected.first_seen_at, { dateStyle: "medium" })}</span></div>
            </section>
          </>}
        </main>
      </div>}
    {inaccessible.length > 0 && products.length > 0 && <div className="alerti-products-blocked alerti-products-blocked--footer"><strong>Some competitor catalogues are inaccessible</strong><span>{inaccessible.map(store => store.store_domain).join(", ")}. Product data and price history are unavailable until public access is possible.</span></div>}
  </section>;
}
