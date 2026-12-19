import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Icon, type IconName } from "../components/Icon";
import { useAlertiSession } from "./useAlertiSession";
import { useAuth } from "../auth/AuthProvider";
import { useNavigate } from "react-router-dom";

const nav: { label: string; to: string; icon: IconName; end?: boolean }[] = [
  { label: "Overview", to: "/alerti/app", icon: "dashboard", end: true },
  { label: "Stores", to: "/alerti/app/stores", icon: "box" },
  { label: "Products", to: "/alerti/app/products", icon: "document" },
  { label: "Alerts", to: "/alerti/app/alerts", icon: "bell" },
  { label: "Reports", to: "/alerti/app/reports", icon: "document" },
  { label: "Monitoring Schedule", to: "/alerti/app/schedule", icon: "clock" },
  { label: "Recipients", to: "/alerti/app/recipients", icon: "users" },
  { label: "Settings", to: "/alerti/app/settings", icon: "settings" },
];
export function Workspace() {
  const session = useAlertiSession();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    const apply = () => {
      try {
        const prefs = JSON.parse(localStorage.getItem("alerti_dashboard_preferences") || "{}");
        document.querySelector(".awork")?.classList.toggle("is-compact", Boolean(prefs.compactDashboard));
        document.querySelector(".awork")?.classList.toggle("is-reduced-motion", Boolean(prefs.reducedMotion));
      } catch { /* Keep default dashboard presentation if preferences are unavailable. */ }
    };
    apply();
    window.addEventListener("alerti:preferences-updated", apply);
    window.addEventListener("storage", apply);
    return () => { window.removeEventListener("alerti:preferences-updated", apply); window.removeEventListener("storage", apply); };
  }, []);
  return <div className="awork"><aside className="awork-sidebar"><Link className="awork-brand" to="/alerti" aria-label="alerti by Somnagentics"><span><img className="awork-brand__logo" src="/images/branding/alerti-logo-new.png" alt="alerti" /><small>BY SOMNAGENTICS</small></span></Link><div className="awork-sidebar__label">WORKSPACE <span>BETA</span></div><nav className="awork-nav" aria-label="Alerti workspace"><span className="awork-nav__heading">MONITORING</span>{nav.slice(0, 7).map(item => <NavLink key={item.to} to={item.to} end={item.end} className={({isActive}) => isActive ? "is-active" : ""}><span className="awork-nav__icon"><Icon name={item.icon} size={17} /></span><span>{item.label}</span></NavLink>)}<span className="awork-nav__heading awork-nav__heading--tools">WORKSPACE</span>{nav.slice(7).map(item => <NavLink key={item.to} to={item.to} end={item.end} className={({isActive}) => isActive ? "is-active" : ""}><span className="awork-nav__icon"><Icon name={item.icon} size={17} /></span><span>{item.label}</span></NavLink>)}</nav><div className="awork-sidebar__bottom"><span><i /> {session.status === "ready" ? "PRIVATE BETA WORKSPACE" : session.status === "loading" ? "OPENING WORKSPACE..." : "WORKSPACE OFFLINE"}</span><p>{session.status === "ready" ? "Private workspace connected. Monitoring depends on your configuration." : session.status === "error" ? session.error : "Creating your private workspace..."}</p>{session.status === "error" && <button type="button" onClick={session.retry}>Retry connection</button>}<div className="awork-account"><span className="awork-account__avatar">{(user?.email?.[0] || "A").toUpperCase()}</span><span className="awork-account__email">{user?.email || "Alerti account"}</span></div><button type="button" className="awork-signout" onClick={async()=>{try{await signOut();}finally{navigate("/alerti/login",{replace:true});}}}>Sign out ↗</button><Link to="/alerti">← Back to Alerti</Link></div></aside><main className="awork-main"><Outlet /></main></div>;
}
export function WorkspacePlaceholder() {
  const { pathname } = useLocation();
  const active = nav.find(item => item.to === pathname) ?? nav[0];
  const overview = active.label === "Overview";
  if (overview) return <section className="awork-overview" aria-labelledby="awork-overview-title">
    <div className="awork-overview__hero">
      <div><span className="awork-overview__eyebrow"><i /> YOUR ALERTI WORKSPACE · LIVE BETA</span><h1 id="awork-overview-title">A clearer view of<br /><em>what changes.</em></h1><p>Bring your competitor monitoring into focus. Start with a store, then explore products, alerts and reports as your workspace is configured.</p><div className="awork-overview__actions"><Link to="/alerti/app/stores">Explore stores <Icon name="arrow" size={16} /></Link><Link to="/alerti">About Alerti <Icon name="arrow" size={15} /></Link></div></div>
      <div className="awork-overview__art" aria-hidden="true"><div className="awork-overview__orbit awork-overview__orbit--one" /><div className="awork-overview__orbit awork-overview__orbit--two" /><div className="awork-overview__mark"><img src="/images/branding/alerti-mark-new.png" alt="" /></div><span className="awork-overview__art-label">A LITTLE MORE CLARITY, EVERY DAY</span></div>
    </div>
    <div className="awork-overview__heading"><div><span>YOUR WORKSPACE</span><h2>Everything in its place.</h2></div><p>Choose where you’d like to begin.</p></div>
    <div className="awork-overview__links">{[
      { to: "/alerti/app/stores", icon: "box" as const, title: "Stores", text: "Manage and verify competitor stores." },
      { to: "/alerti/app/products", icon: "document" as const, title: "Products", text: "Explore products discovered from your stores." },
      { to: "/alerti/app/alerts", icon: "bell" as const, title: "Alerts", text: "Review changes detected by monitoring." },
      { to: "/alerti/app/reports", icon: "document" as const, title: "Reports", text: "See report history and delivery details." },
    ].map(item => <Link key={item.to} to={item.to} className="awork-overview__card"><span className="awork-overview__card-icon"><Icon name={item.icon} size={20} /></span><span className="awork-overview__card-arrow"><Icon name="arrow" size={15} /></span><strong>{item.title}</strong><p>{item.text}</p></Link>)}</div>
    <p className="awork-overview__note">Alerti is live in beta. Monitoring, reports and delivery depend on your workspace configuration and availability.</p>
  </section>;
  return <section className="awork-placeholder"><div className="awork-placeholder__top"><div><span className="alerti-overline">ALERTI WORKSPACE</span><h1>{active.label}<span>.</span></h1><p>Explore the planned {active.label.toLowerCase()} experience.</p></div><span className="awork-preview-pill"><i /> Preview workspace</span></div><div className="awork-empty"><Icon name={active.icon} size={26} /><h2>Coming in a future release</h2><p>{active.label} is not connected in this preview. No live data is shown and no changes can be made.</p><Link to="/alerti/app/stores">Add a competitor <Icon name="arrow" size={14} /></Link></div></section>;
}
