import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Icon } from "../components/Icon";

type Store = {
  id: string; store_url: string; store_domain: string; platform: string;
  status: string; created_at: string; verified_at?: string | null;
  verification_error?: string | null; catalogue_status?: string; catalogue_error?: string | null;
};

export default function StoresPage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [url, setUrl] = useState("");
  const [reportEmail, setReportEmail] = useState("");
  const [dailyReportTime, setDailyReportTime] = useState("08:00");
  const [loading, setLoading] = useState(true);
  const [settingUp, setSettingUp] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [discovering, setDiscovering] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [senderWarning, setSenderWarning] = useState("");

  const loadStores = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/alerti/stores", { credentials: "same-origin" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to load competitor stores.");
      setStores(Array.isArray(payload.stores) ? payload.stores : []);
      setReportEmail(typeof payload.report_email === "string" ? payload.report_email : "");
      setDailyReportTime(typeof payload.daily_report_time === "string" ? payload.daily_report_time.slice(0, 5) : "08:00");
      setSenderWarning(typeof payload.email_sender_warning === "string" ? payload.email_sender_warning : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load competitor stores.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadStores(); }, [loadStores]);

  async function setupAndVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSettingUp(true); setError(""); setNotice(""); setNoticeIsError(false);
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setup-and-verify",
          email: reportEmail.trim(),
          store_url: url.trim(),
          daily_report_time: dailyReportTime,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to set up this competitor.");
      setReportEmail(payload.report_email || reportEmail.trim());
      setDailyReportTime(payload.daily_report_time || dailyReportTime);
      if (payload.store) {
        setStores(current => [payload.store, ...current.filter(store => store.id !== payload.store.id)]);
      }
      setUrl("");
      // Reflect the actual backend outcomes: an unverified competitor and an
      // unconfirmed email are failures, not success messages.
      const verificationMessage = payload.verified_count === 1
        ? "Competitor verified as an accessible Shopify store."
        : "Competitor could not be verified. See the diagnostic under the store below.";
      // Backend messages already end in punctuation; don't produce "saved..".
      const emailText = (payload.email_message || "email delivery is not configured")
        .trim().replace(/[.!?\s]+$/, "");
      const emailMessage = payload.email_sent
        ? ` Confirmation email accepted by the email provider for ${payload.report_email || reportEmail.trim()}.`
        : ` Confirmation email was not confirmed: ${emailText}.`;
      setNotice(`${payload.message || verificationMessage}${emailMessage}`);
      setNoticeIsError(payload.email_sent !== true || payload.verified_count !== 1);
      if (typeof payload.email_sender_warning === "string") setSenderWarning(payload.email_sender_warning);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to set up this competitor.");
    } finally { setSettingUp(false); }
  }

  async function discoverProducts(store: Store) {
    setDiscovering(store.id); setError(""); setNotice(""); setNoticeIsError(false);
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discover-products", store_id: store.id }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (payload.catalogue_status) setStores(current => current.map(item => item.id === store.id ? { ...item, catalogue_status: payload.catalogue_status, catalogue_error: payload.code || null } : item));
        throw new Error(payload?.error || "Unable to discover this product catalogue.");
      }
      setStores(current => current.map(item => item.id === store.id ? { ...item, catalogue_status: "accessible", catalogue_error: null } : item));
      const suffix = payload.truncated ? ` Discovery used a bounded batch of ${payload.requested_limit || 50} products for beta.` : "";
      setNotice(`Discovered ${payload.discovered_count} products for ${store.store_domain}: ${payload.new_count} new, ${payload.updated_count} existing, ${payload.price_changes} price changes, ${payload.stock_changes} stock changes.${suffix}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to discover this product catalogue.");
    } finally { setDiscovering(null); }
  }

  async function removeStore(id: string) {
    setRemoving(id); setError(""); setNotice(""); setNoticeIsError(false);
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
    if (store.catalogue_status === "blocked" || store.verification_error?.startsWith("catalogue_blocked")) return "Shopify detected · Catalogue needs attention";
    if (store.platform === "shopify" && store.status === "active") return "Shopify verified";
    if (store.verification_error === "catalogue_http_403_homepage_http_206_non_shopify_html") return "Public access restricted · Shopify unconfirmed";
    if (store.verification_error?.includes("non_shopify_")) return "Shopify signals not detected";
    if (store.status === "error") return "Verification failed";
    return "Platform unknown";
  }

  function verificationHelpText(store: Store) {
    const code = store.verification_error || "";
    if (code === "catalogue_http_403_homepage_http_206_non_shopify_html") return "The public product-catalogue endpoint returned HTTP 403, and the partial homepage response did not expose verifiable Shopify signals. Alerti cannot safely confirm or monitor this regional storefront. This is an access restriction, not proof that the store uses a different platform.";
    if (code.includes("non_shopify_html")) return "The storefront responded, but Alerti could not confirm Shopify from its public catalogue, page markup, or response headers. This can happen with headless or region-specific storefronts.";
    if (code.includes("non_shopify_non_html")) return "The storefront returned a response that was not an identifiable Shopify page.";
    if (code === "not_shopify_catalogue") return "Alerti could not identify Shopify signals in the public storefront response.";
    if (code.startsWith("catalogue_blocked_")) return "Shopify was detected, but the public product catalogue endpoint was unavailable.";
    if (code) return `Verification diagnostic: ${code.replace(/_/g, " ")}.`;
    return "";
  }

  function statusLabel(store: Store) {
    if (store.catalogue_status === "blocked" || store.verification_error?.startsWith("catalogue_blocked")) return "Catalogue needs attention";
    if (store.status === "active" && store.platform === "shopify") return "Verified";
    if (store.verification_error === "catalogue_http_403_homepage_http_206_non_shopify_html") return "Access restricted";
    if (store.verification_error?.includes("non_shopify_")) return "Not identified";
    if (store.status === "error") return "Verification failed";
    return "Not verified";
  }

  const verifiedCount = stores.filter(store => store.status === "active" && store.platform === "shopify").length;

  return <section className="alerti-stores-page">
    <div className="alerti-stores-heading">
      <div><span className="alerti-overline">ALERTI BETA · COMPETITOR MONITORING</span><h1>Know your <em>competition.</em></h1><p>Bring your public Shopify competitors together, check storefront access and explore their catalogs in one place.</p></div>
      <div className="alerti-stores-heading__summary"><span className="alerti-stores-heading__symbol"><Icon name="box" size={21} /></span><div><small>YOUR WORKSPACE</small><strong>{loading || error ? "—" : stores.length} <span>/ 10</span></strong><p>competitors added</p></div></div>
    </div>
    <div className="alerti-stores-panel">
      <div className="alerti-stores-panel__intro"><span className="alerti-stores-icon"><Icon name="plus" size={19} /></span><div><h2>Set up a competitor</h2><p>Enter a public storefront and your email. Alerti checks the store and attempts to send a confirmation when email delivery is configured.</p></div></div>
      <form className="alerti-store-form" onSubmit={setupAndVerify}>
        <label htmlFor="alerti-report-email">Your email address</label>
        <div className="alerti-store-form__row">
          <input id="alerti-report-email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={reportEmail} onChange={event => setReportEmail(event.target.value)} required maxLength={254} />
        </div>
        <label htmlFor="alerti-store-url">Competitor website URL</label>
        <div className="alerti-store-form__row">
          <input id="alerti-store-url" type="url" inputMode="url" placeholder="https://competitor.com" value={url} onChange={event => setUrl(event.target.value)} required maxLength={2048} />
        </div>
        <label htmlFor="alerti-daily-report-time">Daily intelligence email time (IST)</label>
        <div className="alerti-store-form__row alerti-store-form__schedule">
          <input id="alerti-daily-report-time" type="time" value={dailyReportTime} onChange={event => setDailyReportTime(event.target.value)} required />
          <button type="submit" disabled={settingUp || stores.length >= 10}>{settingUp ? "Saving & verifying..." : "Verify & send email"} <Icon name="arrow" size={15} /></button>
        </div>
        <small>Your selected time is saved to this workspace in Asia/Kolkata (IST). Report delivery depends on monitoring and email configuration. Maximum 10 competitors per beta workspace.</small>
      </form>
    </div>
    {error && <div className="alerti-stores-message is-error" role="alert">{error}</div>}
    {senderWarning && <div className="alerti-stores-message is-error" role="alert"><strong>Email delivery blocked:</strong> {senderWarning}</div>}
    {notice && <div className={noticeIsError ? "alerti-stores-message is-error" : "alerti-stores-message"} role={noticeIsError ? "alert" : "status"}>{notice}</div>}
    <div className="alerti-stores-list-heading"><div><h2>Your competitors</h2><p>{loading || error ? "Verification status unavailable." : `${verifiedCount} of ${stores.length} stores verified.`}</p></div><button type="button" onClick={() => void loadStores()} disabled={loading} aria-label="Refresh stores"><Icon name="arrow" size={16} /> Refresh</button></div>
    {loading ? <div className="alerti-stores-empty">Loading your private competitor list...</div> : error && stores.length === 0 ? <div className="alerti-stores-empty"><Icon name="info" size={25} /><h3>Couldn’t load competitors</h3><p>Check your connection and try refresh. Your list may still be available in your workspace.</p></div> : stores.length === 0 ? <div className="alerti-stores-empty"><Icon name="box" size={25} /><h3>No competitors added yet</h3><p>Add your first competitor above. Alerti will save it privately to this workspace.</p></div> :
      <div className="alerti-stores-list">{stores.map(store => <article className="alerti-store-row" key={store.id}><span className="alerti-store-row__icon"><Icon name="box" size={19} /></span><div className="alerti-store-row__details"><strong>{store.store_domain}</strong><a href={store.store_url} target="_blank" rel="noreferrer">{store.store_url} <Icon name="arrowUp" size={12} /></a><small>{verificationLabel(store)} · Added {new Date(store.created_at).toLocaleDateString()}</small>{verificationHelpText(store) && <small className="alerti-store-diagnostic">{verificationHelpText(store)}</small>}</div><span className="alerti-store-status">{statusLabel(store)}</span>{store.status === "active" && store.platform === "shopify" && <button type="button" className="alerti-store-discover" onClick={() => void discoverProducts(store)} disabled={discovering === store.id}>{discovering === store.id ? "Discovering..." : "Discover products"}</button>}<button type="button" className="alerti-store-remove" onClick={() => void removeStore(store.id)} disabled={removing === store.id || discovering === store.id}>{removing === store.id ? "Removing..." : "Remove"}</button></article>)}</div>}
    <p className="alerti-stores-footnote"><Icon name="info" size={14} /> Alerti checks publicly accessible storefront signals. Verification does not guarantee product catalogue access.</p>
  </section>;
}
