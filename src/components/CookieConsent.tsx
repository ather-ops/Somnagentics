import { Link } from "react-router-dom";

export const CONSENT_KEY = "atherva-cookie-consent";
export const OPEN_COOKIES = "atherva:cookies";

/** This site currently exposes no optional analytics-cookie setting. */
export default function CookieConsent({ onClose }: { onClose: () => void }) {
  const acknowledge = () => {
    try { localStorage.setItem(CONSENT_KEY, "acknowledged-v1"); } catch { /* The notice closes for this visit if storage is unavailable. */ }
    onClose();
  };
  return <section className="cookie" role="region" aria-label="Cookie and storage information">
    <h2>Cookies &amp; storage</h2>
    <p>We use browser storage for site preferences and a session cookie for the Alerti workspace. No optional cookie choices are currently offered. <Link to="/privacy">Privacy policy</Link></p>
    <div className="lh-actions"><button type="button" className="lh-btn lh-btn--solid" onClick={acknowledge}>Got it</button></div>
  </section>;
}
