import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Icon } from "../components/Icon";

type RecipientPayload = {
  ok?: boolean;
  report_email?: string;
  error?: string;
  message?: string;
};

export default function RecipientsPage() {
  const [email, setEmail] = useState("");
  const [savedEmail, setSavedEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRecipient = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/alerti/stores", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const payload = await response.json().catch(() => ({})) as RecipientPayload;
      if (!response.ok) throw new Error(payload.error || "Unable to load your report recipient.");
      const current = typeof payload.report_email === "string" ? payload.report_email : "";
      setEmail(current);
      setSavedEmail(current);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your report recipient.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadRecipient(); }, [loadRecipient]);

  async function saveRecipient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setError("Enter an email address to receive Alerti reports.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/alerti/stores", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "save-recipient", email: normalized }),
      });
      const payload = await response.json().catch(() => ({})) as RecipientPayload;
      if (!response.ok) throw new Error(payload.error || "Unable to save this recipient.");
      const saved = payload.report_email || normalized;
      setEmail(saved);
      setSavedEmail(saved);
      setNotice(payload.message || "Report recipient saved to this private workspace.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save this recipient.");
    } finally {
      setSaving(false);
    }
  }

  const hasSavedRecipient = Boolean(savedEmail);

  return (
    <section className="alerti-recipients-page">
      <header className="alerti-recipients-heading">
        <div>
          <span className="alerti-overline">WORKSPACE DELIVERY</span>
          <h1>Recipients<span>.</span></h1>
          <p>Choose where Alerti sends your competitor monitoring updates.</p>
        </div>
        <span className={`alerti-recipient-state ${hasSavedRecipient ? "is-set" : "is-empty"}`}>
          <i /> {loading ? "Checking recipient" : hasSavedRecipient ? "Recipient configured" : "Not configured"}
        </span>
      </header>

      <div className="alerti-recipient-card">
        <div className="alerti-recipient-card__intro">
          <span className="alerti-recipient-icon"><Icon name="mail" size={20} /></span>
          <div>
            <h2>Primary report email</h2>
            <p>This address receives daily intelligence reports and competitor setup verification emails for this workspace.</p>
          </div>
        </div>

        {loading ? (
          <div className="alerti-recipient-loading">Loading your saved recipient…</div>
        ) : (
          <form className="alerti-recipient-form" onSubmit={saveRecipient}>
            <label htmlFor="alerti-primary-recipient">Email address</label>
            <div className="alerti-recipient-form__row">
              <input
                id="alerti-primary-recipient"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={254}
                placeholder="you@company.com"
                value={email}
                onChange={event => setEmail(event.target.value)}
                required
              />
              <button type="submit" disabled={saving || !email.trim() || email.trim().toLowerCase() === savedEmail}>
                {saving ? "Saving…" : hasSavedRecipient ? "Update recipient" : "Save recipient"}
                <Icon name="arrow" size={15} />
              </button>
            </div>
            <small>Changes are saved to this private Alerti workspace. Email delivery still depends on the existing sender configuration.</small>
          </form>
        )}

        {error && <div className="alerti-recipient-message is-error" role="alert">{error}</div>}
        {notice && <div className="alerti-recipient-message" role="status"><Icon name="check" size={15} /> {notice}</div>}
      </div>

      <div className="alerti-recipient-info">
        <Icon name="shield" size={18} />
        <div>
          <strong>Private to this workspace</strong>
          <p>Your recipient address is stored against your authenticated Alerti workspace. It is not a competitor contact and is not shared with monitored stores.</p>
        </div>
      </div>

      <p className="alerti-recipient-limit">Current beta supports one primary recipient per workspace. Additional recipients and per-alert delivery rules are not enabled.</p>
    </section>
  );
}
