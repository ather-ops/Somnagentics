import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";

type Store = {
  id: string;
  store_domain: string;
  platform: string;
  status: string;
  monitoring_enabled: boolean;
  last_catalogue_scan_at: string | null;
  next_catalogue_scan_at: string | null;
  catalogue_status: string;
};

function formatTimestamp(value: string | null) {
  if (!value) return "Not scanned yet";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function MonitoringSchedulePage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [dailyTime, setDailyTime] = useState("08:00");
  const [savedTime, setSavedTime] = useState("08:00");
  const [loading, setLoading] = useState(true);
  const [savingTime, setSavingTime] = useState(false);
  const [savingStore, setSavingStore] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/alerti/stores", { credentials: "same-origin", headers: { Accept: "application/json" } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to load monitoring schedule.");
      const nextStores = Array.isArray(payload.stores) ? payload.stores : [];
      setStores(nextStores);
      const time = typeof payload.daily_report_time === "string" ? payload.daily_report_time.slice(0, 5) : "08:00";
      setDailyTime(time);
      setSavedTime(time);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load monitoring schedule.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadSchedule(); }, [loadSchedule]);

  async function saveDailyTime() {
    setSavingTime(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "update-monitoring", daily_report_time: dailyTime }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to save report time.");
      const saved = payload.daily_report_time || dailyTime;
      setDailyTime(saved); setSavedTime(saved);
      setNotice("Daily report time saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save report time.");
    } finally { setSavingTime(false); }
  }

  async function toggleStore(store: Store) {
    const enabled = !store.monitoring_enabled;
    setSavingStore(store.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "update-monitoring", store_id: store.id, enabled }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to update this store's monitoring.");
      setStores(current => current.map(item => item.id === store.id ? { ...item, monitoring_enabled: enabled, next_catalogue_scan_at: payload.store?.next_catalogue_scan_at || item.next_catalogue_scan_at } : item));
      setNotice(`Monitoring ${enabled ? "enabled" : "paused"} for ${store.store_domain}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update monitoring.");
    } finally { setSavingStore(""); }
  }

  const verified = stores.filter(store => store.platform === "shopify" && store.status === "active");
  const active = verified.filter(store => store.monitoring_enabled);

  return <section className="alerti-dashboard-page">
    <header className="alerti-dashboard-heading">
      <div><span className="alerti-overline">AUTOMATED COMPETITOR SCANS</span><h1>Monitoring schedule<span>.</span></h1><p>Control which verified stores are included in Alerti's existing hourly scan cycle.</p></div>
      <button type="button" className="alerti-dashboard-refresh" onClick={() => void loadSchedule()} disabled={loading}><Icon name="clock" size={15} /> Refresh</button>
    </header>

    <div className="alerti-dashboard-stats">
      <article><span>Verified stores</span><strong>{verified.length}</strong></article>
      <article><span>Monitoring enabled</span><strong>{active.length}</strong></article>
      <article><span>Scan cadence</span><strong>Hourly</strong></article>
    </div>

    {error && <div className="alerti-dashboard-message is-error" role="alert">{error}</div>}
    {notice && <div className="alerti-dashboard-message" role="status"><Icon name="check" size={15} />{notice}</div>}

    <section className="alerti-dashboard-panel">
      <div className="alerti-dashboard-panel__heading"><div><span className="alerti-overline">REPORT DELIVERY</span><h2>Daily intelligence report</h2><p>Choose when the existing daily email report should be sent.</p></div><Icon name="mail" size={21} /></div>
      <div className="alerti-schedule-time">
        <label htmlFor="alerti-report-time">Delivery time <span>India Standard Time · Asia/Kolkata</span></label>
        <div><input id="alerti-report-time" type="time" value={dailyTime} onChange={event => setDailyTime(event.target.value)} /><button type="button" onClick={() => void saveDailyTime()} disabled={savingTime || dailyTime === savedTime}>{savingTime ? "Saving…" : "Save time"} <Icon name="arrow" size={14} /></button></div>
      </div>
      <p className="alerti-dashboard-footnote">The existing daily report automation uses this workspace time. Email delivery requires a saved recipient and the configured email sender.</p>
    </section>

    <section className="alerti-dashboard-panel">
      <div className="alerti-dashboard-panel__heading"><div><span className="alerti-overline">STORE CONTROLS</span><h2>Competitor monitoring</h2><p>Pause or resume automatic catalogue scans independently for each verified store.</p></div><Icon name="clock" size={21} /></div>
      {loading ? <div className="alerti-dashboard-empty">Loading store schedules…</div> : stores.length === 0 ? <div className="alerti-dashboard-empty">No competitor stores have been added yet.</div> : <div className="alerti-schedule-list">
        {stores.map(store => {
          const canMonitor = store.platform === "shopify" && store.status === "active";
          return <article className="alerti-schedule-store" key={store.id}>
            <div className="alerti-schedule-store__identity"><span className="alerti-schedule-store__icon"><Icon name="box" size={18} /></span><div><strong>{store.store_domain}</strong><small>{canMonitor ? store.monitoring_enabled ? "Included in hourly scans" : "Monitoring paused" : "Not eligible for scheduled scans until verified"}</small></div></div>
            <div className="alerti-schedule-store__times"><span>Last scan <strong>{formatTimestamp(store.last_catalogue_scan_at)}</strong></span><span>Next scan <strong>{store.monitoring_enabled && canMonitor ? formatTimestamp(store.next_catalogue_scan_at) : "Paused"}</strong></span></div>
            <button type="button" className={store.monitoring_enabled && canMonitor ? "alerti-schedule-toggle is-on" : "alerti-schedule-toggle"} role="switch" aria-checked={Boolean(store.monitoring_enabled && canMonitor)} disabled={!canMonitor || savingStore === store.id} onClick={() => void toggleStore(store)}><i />{savingStore === store.id ? "Saving…" : store.monitoring_enabled && canMonitor ? "On" : "Off"}</button>
          </article>;
        })}
      </div>}
    </section>
    <p className="alerti-dashboard-footnote">Scan frequency is currently fixed at hourly by the existing scheduler. This page does not change the global scheduler or its infrastructure.</p>
  </section>;
}
