import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";
import "../marketify.css";

const roles = ["Business Owner", "Digital Marketer", "Marketing Agency", "Developer", "Startup Founder", "Student", "Other"];
const businesses = ["Startup", "Small Business", "Digital Marketing Agency", "E-commerce", "SaaS", "Personal Brand", "Other"];
const features = ["AI Marketing Manager", "Market Research Agent", "Competitor Analysis", "AI Marketing Strategy", "AI Content Generation", "Social Media Automation", "Social Media Scheduling", "Email Marketing Automation", "Campaign Management", "Marketing Analytics", "Custom AI Marketing Agents", "Other"];
const usages = ["Personal use", "My business", "Marketing agency", "Developer / Open-source contribution", "Research and experimentation"];

export default function Marketify() {
  const [visible, setVisible] = useState(() => { try { return sessionStorage.getItem("marketify-banner-dismissed") !== "1"; } catch { return true; } });
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "success">("idle");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const requestId = useRef("");
  const inFlight = useRef(false);


  useEffect(() => {
    if (!open) return;
    const el = dialog.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el?.showModal();
    return () => { if (el?.open) el.close(); document.body.style.overflow = overflow; if (trigger.current?.isConnected) trigger.current.focus(); else if (previous?.isConnected) previous.focus(); };
  }, [open]);

  useEffect(() => {
    const openFromSection = () => { trigger.current = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null; setOpen(true); };
    window.addEventListener("marketify:open", openFromSection);
    return () => window.removeEventListener("marketify:open", openFromSection);
  }, []);

  const closePopup = () => { setOpen(false); window.dispatchEvent(new Event("marketify:closed")); };
  const show = (event: React.MouseEvent<HTMLButtonElement>) => { trigger.current = event.currentTarget; setOpen(true); };
  const dismiss = () => { setVisible(false); try { sessionStorage.setItem("marketify-banner-dismissed", "1"); } catch { /* optional storage */ } };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    if (!selected.length) { setError("Please choose at least one feature."); return; }
    const form = new FormData(event.currentTarget);
    const website = String(form.get("website") || "");
    if (website) { try { if (!['http:', 'https:'].includes(new URL(website).protocol)) throw new Error(); } catch { setError("Please enter a website URL beginning with http:// or https://."); return; } }
    if (!requestId.current) requestId.current = crypto.randomUUID();
    const payload = { request_id: requestId.current, full_name: form.get("full_name"), email: form.get("email"), role: form.get("role"), business_name: form.get("business_name"), website, business_type: form.get("business_type"), requested_features: selected, feature_description: form.get("feature_description"), usage_type: form.get("usage_type"), additional_suggestions: form.get("additional_suggestions"), consent: form.get("consent") === "on" };
    inFlight.current = true; setState("loading"); setError("");
    try {
      const response = await fetch("/api/feature-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (response.status === 409) requestId.current = "";
      if (!response.ok || result.ok !== true) throw new Error(result.error || "We couldn't save your request. Please try again.");
      setState("success");
    } catch (err) { setError(err instanceof Error ? err.message : "We couldn't save your request. Please try again."); setState("idle"); }
    finally { inFlight.current = false; }
  };

  return <section className="marketify-wrap" aria-label="Marketify early access">
    {visible ? <div className="marketify-banner"><div className="marketify-banner__icon" aria-hidden="true"><img src="/images/marketify-blue-transparent.png" alt="" /></div><div className="marketify-banner__copy"><span>AN ATHERVA PROJECT · IN DEVELOPMENT</span><h2>We're Building Marketify!</h2><p>An AI marketing platform is in development, with open-source plans. Help us decide what we should build next.</p></div><button type="button" className="marketify-banner__cta" onClick={show}>Shape Marketify <Icon name="arrow" size={15} /></button><button type="button" className="marketify-banner__dismiss" aria-label="Dismiss Marketify announcement" onClick={dismiss}><Icon name="close" size={19} /></button></div> : <div className="marketify-reopen"><button type="button" onClick={show}><Icon name="spark" size={15} /> Help shape Marketify <Icon name="arrow" size={14} /></button></div>}
    {open && <dialog ref={dialog} className="marketify-modal" aria-labelledby="marketify-title" onCancel={(event) => { event.preventDefault(); closePopup(); }} onClick={(event) => { if (event.target !== event.currentTarget) return; const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closePopup(); }}>
      <button className="marketify-modal__close" type="button" aria-label="Close Marketify popup" onClick={closePopup}><Icon name="close" size={19} /></button>
      <div className="marketify-scroll"><div className="marketify-layout"><aside className="marketify-art"><div className="marketify-art__brand"><img src="/images/marketify-blue-transparent.png" alt="" /> <span>MARKETIFY <small>BY ATHERVA AUTOMATIONS</small></span></div><div className="marketify-art__intro"><span>THE FUTURE OF MARKETING, TOGETHER</span><h2>Big ideas.<br /><em>Smarter marketing.</em></h2><p>Meet the project imagining a more connected way to research, create and grow, with plans to be open source.</p></div><div className="marketify-art__visual" aria-hidden="true"><span>research</span><span>strategy</span><span>social media</span><span>content</span><span>campaigns</span><span>analytics</span></div><div className="marketify-art__footer"><span /> IN DEVELOPMENT <span className="marketify-art__dot">·</span> BUILT WITH COMMUNITY</div></aside>
      <div className="marketify-form-wrap">{state === "success" ? <div className="marketify-success" role="status"><div className="marketify-celebration" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ "--piece": i } as React.CSSProperties}>{i % 3 === 0 ? "✦" : ""}</i>)}</div><span><Icon name="check" size={27} /></span><h2 id="marketify-title">Thank you for helping us build Marketify!</h2><p>Your ideas have been received. We're excited to build a better marketing automation platform with the community.</p><button type="button" className="marketify-submit" onClick={closePopup}>Done <Icon name="arrow" size={15} /></button></div> : <><div className="marketify-form__heading"><span>EARLY ACCESS · FEATURE REQUEST</span><h2 id="marketify-title">Help Shape Marketify<span>.</span></h2><p>Tell us what you need. Your feedback will influence what we build next.</p></div>
        <form className="marketify-form" onSubmit={submit}>
          <div className="marketify-form__section"><span>01</span><strong>ABOUT YOU</strong><i /></div>
          <div className="marketify-form__row"><label>Full name <b>*</b><input name="full_name" required maxLength={100} autoComplete="name" placeholder="Your name" /></label><label>Email address <b>*</b><input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@company.com" /></label></div>
          <div className="marketify-form__row"><label>Your role <b>*</b><select name="role" required defaultValue=""><option value="" disabled>Select your role</option>{roles.map(x => <option key={x}>{x}</option>)}</select></label><label>Company / business <small>Optional</small><input name="business_name" maxLength={120} autoComplete="organization" placeholder="Company name" /></label></div>
          <div className="marketify-form__row"><label>Website URL <small>Optional</small><input type="url" name="website" maxLength={2048} placeholder="https://yourwebsite.com" /></label><label>Business type <b>*</b><select name="business_type" required defaultValue=""><option value="" disabled>Select business type</option>{businesses.map(x => <option key={x}>{x}</option>)}</select></label></div>
          <div className="marketify-form__section"><span>02</span><strong>YOUR IDEAS</strong><i /></div>
          <fieldset className="marketify-features"><legend>Which features interest you? <b>*</b></legend><p>Select all that apply</p><div>{features.map(feature => <label key={feature} className={selected.includes(feature) ? "is-selected" : ""}><input type="checkbox" checked={selected.includes(feature)} onChange={(event) => setSelected(current => event.target.checked ? [...current, feature] : current.filter(x => x !== feature))} /><span>{feature}</span></label>)}</div></fieldset>
          <label>Describe the features you want <b>*</b><textarea name="feature_description" required maxLength={4000} rows={4} placeholder="Tell us what marketing tasks you want to automate, what problems you currently face, and what features you would love to see..." /></label>
          <label>How would you like to use Marketify? <b>*</b><select name="usage_type" required defaultValue=""><option value="" disabled>Select an option</option>{usages.map(x => <option key={x}>{x}</option>)}</select></label>
          <label>Additional suggestions <small>Optional</small><textarea name="additional_suggestions" maxLength={2000} rows={2} placeholder="Anything else you'd like us to know?" /></label>
          <label className="marketify-consent"><input name="consent" type="checkbox" required /><span>I agree that Marketify may use my submitted information to review my feature suggestions and contact me about this project. <Link to="/privacy" onClick={() => setOpen(false)}>Privacy policy</Link></span></label>
          {error && <p className="marketify-error" role="alert">{error}</p>}
          <button type="submit" disabled={state === "loading"} className="marketify-submit">{state === "loading" ? "Sending request…" : "Submit Feature Request"} <Icon name="arrow" size={16} /></button><p className="marketify-form__fine"><Icon name="shield" size={13} /> Your ideas stay yours. No newsletter signup.</p>
        </form></>}</div></div></div>
    </dialog>}
  </section>;
}
