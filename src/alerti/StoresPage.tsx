import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Icon } from "../components/Icon";

type Store = {
  id: string; store_url: string; store_domain: string; platform: string;
  status: string; created_at: string; verified_at?: string | null;
  verification_error?: string | null;
};

export default function StoresPage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [url, setUrl] = useState("");
  const [reportEmail, setReportEmail] = useState("");
  const [savingRecipient, setSavingRecipient] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [verifyingAll, setVerifyingAll] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadStores = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/alerti/stores", { credentials: "same-origin" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to load competitor stores.");
      setStores(Array.isArray(payload.stores) ? payload.stores : []);
      setReportEmail(typeof payload.report_email === "string" ? payload.report_email : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load competitor stores.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadStores(); }, [loadStores]);

  async function saveRecipient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSavingRecipient(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save-recipient", email: reportEmail.trim() }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to save the report recipient.");
      setReportEmail(payload.report_email || reportEmail.trim());
      setNotice(payload.message || "Report recipient saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the report recipient.");
    } finally { setSavingRecipient(false); }
  }

  async function addStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store_url: url.trim() }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to add this competitor.");
      setStores(current => [payload.store, ...current]); setUrl("");
      setNotice("Competitor saved. Verify your stores when you're ready.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add this competitor.");
    } finally { setSaving(false); }
  }

  async function verifyAllStores() {
    setVerifyingAll(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify-all" }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to verify competitor stores.");
      if (Array.isArray(payload.stores)) setStores(payload.stores);
      const emailMessage = payload.email_sent
        ? ` Confirmation email sent to ${reportEmail}.`
        : ` Verification finished, but the email could not be sent: ${payload.email_message || "email delivery is not configured"}.`;
      setNotice(`${payload.verified_count} of ${payload.total_count} stores verified.${emailMessage}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to verify competitor stores.");
    } finally { setVerifyingAll(false); }
  }

  async function removeStore(id: string) {
    setRemoving(id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "DELETE", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to remove this competitor.");
      setStores(current => current.filter(store => store.id !== id));
      setNotice("Competitor removed from this workspace.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove this competitor.");
    } finally { setRemoving(null); }
  }

  function verificationLabel(store: Store) {
    if (store.platform === "shopify" && store.status === "active") return "Shopify verified";
    if (store.platform === "shopify" && store.verification_error?.startsWith("catalogue_blocked")) return "Shopify detected · Catalogue blocked";
    if (store.status === "error") return "Verification failed";
    return "Platform unknown";
  }

  function statusLabel(store: Store) {
    if (store.status === "active" && store.platform === "shopify") return "Verified";
    if (store.platform === "shopify" && store.verification_error?.startsWith("catalogue_blocked")) return "Catalogue blocked";
    if (store.status === "error") return "Verification failed";
    return "Not verified";
  }

  const verifiedCount = stores.filter(store => store.status === "active" && store.platform === "shopify").length;

  return <section className="alerti-stores-page">
    <div className="alerti-stores-heading">
      <div><span className="alerti-overline">COMPETITOR MONITORING</span><h1>Stores<span>.</span></h1><p>Add public Shopify storefronts you want Alerti to watch.</p></div>
      <span className="alerti-stores-count">{stores.length} / 10 stores</span>
    </div>
    <div className="alerti-stores-panel">
      <div className="alerti-stores-panel__intro"><span className="alerti-stores-icon"><Icon name="plus" size={19} /></span><div><h2>Add a competitor</h2><p>Enter the public website of a Shopify competitor. Do not add your own store unless it is also a competitor you want to track.</p></div></div>
      <form className="alerti-store-form alerti-recipient-form" onSubmit={saveRecipient}>
        <label htmlFor="alerti-report-email">Your email for Alerti reports</label>
        <div className="alerti-store-form__row">
          <input id="alerti-report-email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={reportEmail} onChange={event => setReportEmail(event.target.value)} required maxLength={254} />
          <button type="submit" disabled={savingRecipient || !reportEmail.trim()}>{savingRecipient ? "Saving..." : "Save email"} <Icon name="arrow" size={15} /></button>
        </div>
        <small>Use your own email address. Alerti sends setup confirmations and monitoring reports here.</small>
      </form>
      <form className="alerti-store-form" onSubmit={addStore}>
        <label htmlFor="alerti-store-url">Competitor storefront URL</label>
        <div className="alerti-store-form__row"><input id="alerti-store-url" type="url" inputMode="url" placeholder="https://competitor.com" value={url} onChange={event => setUrl(event.target.value)} required maxLength={2048} /><button type="submit" disabled={saving || stores.length >= 10}>{saving ? "Saving..." : "Add competitor"} <Icon name="arrow" size={15} /></button></div>
        <small>Public HTTPS domains only. Maximum 10 stores in this beta workspace.</small>
      </form>
    </div>
    {error && <div className="alerti-stores-message is-error" role="alert">{error}</div>}
    {notice && <div className="alerti-stores-message" role="status">{notice}</div>}
    <div className="alerti-stores-list-heading"><div><h2>Your competitors</h2><p>{verifiedCount} of {stores.length} stores verified.</p></div><button type="button" onClick={() => void loadStores()} disabled={loading} aria-label="Refresh stores"><Icon name="arrow" size={16} /> Refresh</button></div>
    {!loading && stores.length > 0 && <div className="alerti-store-bulk-action"><button type="button" onClick={() => void verifyAllStores()} disabled={verifyingAll || !reportEmail.trim()}>{verifyingAll ? "Verifying all stores..." : "Verify all stores and email me"} <Icon name="arrow" size={15} /></button><small>Alerti checks every competitor in this workspace, then emails the verification summary to your saved address.</small></div>}
    {loading ? <div className="alerti-stores-empty">Loading your private competitor list...</div> : stores.length === 0 ? <div className="alerti-stores-empty"><Icon name="box" size={25} /><h3>No competitors added yet</h3><p>Add your first Shopify competitor above. Alerti will save it privately to this workspace.</p></div> :
      <div className="alerti-stores-list">{stores.map(store => <article className="alerti-store-row" key={store.id}><span className="alerti-store-row__icon"><Icon name="box" size={19} /></span><div className="alerti-store-row__details"><strong>{store.store_domain}</strong><a href={store.store_url} target="_blank" rel="noreferrer">{store.store_url} <Icon name="arrowUp" size={12} /></a><small>{verificationLabel(store)} · Added {new Date(store.created_at).toLocaleDateString()}</small></div><span className="alerti-store-status">{statusLabel(store)}</span><button type="button" className="alerti-store-remove" onClick={() => void removeStore(store.id)} disabled={removing === store.id}>{removing === store.id ? "Removing..." : "Remove"}</button></article>)}</div>}
    <p className="alerti-stores-footnote"><Icon name="info" size={14} /> Alerti checks the public catalogue first, then uses storefront HTML signals when the catalogue endpoint is blocked. Detection does not guarantee product data is accessible.</p>
  </section>;
}
