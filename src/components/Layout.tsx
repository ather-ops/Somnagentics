import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Brand from "./Brand";
import Alyxa from "./Alyxa";
import Marketify from "./Marketify";
import { Icon, type IconName } from "./Icon";
import { COMPANY, SERVICES } from "../lib/site";

const PRIMARY = [
  { label: "Services", to: "/services" },
  { label: "Alerti", to: "/alerti" },
  { label: "Marketify", to: "/marketify" },
  { label: "Atlas", to: "/atlas" },
  { label: "Process", to: "/#how-it-works" },
  { label: "Trust", to: "/#trust" },
  { label: "Demo", to: "/platform" },
  { label: "Solutions", to: "/work" },
  { label: "Insights", to: "/insights" },
  { label: "About", to: "/about" },
];

const FOOTER: { title: string; links: { label: string; to: string }[] }[] = [
  { title: "Products", links: [{ label: "Alerti Intelligence", to: "/alerti" }, { label: "Atlas", to: "/atlas" }, { label: "Marketify", to: "/marketify" }] },
  {
    title: "Services",
    links: [
      { label: "All services", to: "/services" },
      ...SERVICES.map((s) => ({ label: s.short, to: `/services/${s.slug}` })),
    ],
  },
  {
    title: "Explore",
    links: [
      { label: "Platform demo", to: "/platform" },
      { label: "Project presentations", to: "/?demo=cafe-sales" },
      { label: "Engagement blueprints", to: "/work" },
      { label: "Insights", to: "/insights" },
      { label: "Alyxa assistant", to: "/alyxa" },
      { label: "Engagements", to: "/engagements" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About us", to: "/about" },
      { label: "Security & data", to: "/security" },
      { label: "Contact", to: "/contact" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "FAQ", to: "/faq" },
      { label: "Privacy", to: "/privacy" },
      { label: "Terms", to: "/terms" },
      { label: "Sitemap", to: "/sitemap" },
    ],
  },
];

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const root = document.documentElement;
    const behavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    if (!hash) window.scrollTo({ top: 0, behavior: "auto" });
    else requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }));
    root.style.scrollBehavior = behavior;
    const service = SERVICES.find((item) => pathname === `/services/${item.slug}`);
    const section = pathname.split("/").filter(Boolean)[0];
    const label = service?.name ?? (section ? section.charAt(0).toUpperCase() + section.slice(1) : "Less guesswork. More possibility.");
    document.title = `Atherva Automations | ${label}`;
  }, [pathname, hash]);
  return null;
}

export default function Layout() {
  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    try { localStorage.removeItem("atherva-theme"); } catch { /* storage is optional */ }
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [alyxaOpen, setAlyxaOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [newsEmail, setNewsEmail] = useState("");
  const [newsDone, setNewsDone] = useState(false);
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openAlyxa = useCallback(() => { setShowWelcome(false); setAlyxaOpen(true); }, []);
  useEffect(() => {
    const welcome = () => setShowWelcome(true);
    window.addEventListener("marketify:closed", welcome);
    return () => window.removeEventListener("marketify:closed", welcome);
  }, []);
  const closeAlyxa = useCallback(() => setAlyxaOpen(false), []);
  const contactTeam = useCallback(() => { setAlyxaOpen(false); navigate("/contact"); }, [navigate]);

  useEffect(() => {
    setMenuOpen(false);
    setServicesOpen(false);
  }, [pathname, hash]);

  useEffect(() => {
    if (!menuOpen && !servicesOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setServicesOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen, servicesOpen]);

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  const hoverOpen = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setServicesOpen(true);
  };
  const hoverClose = () => {
    closeTimer.current = setTimeout(() => setServicesOpen(false), 160);
  };

  return (
    <>
      <ScrollToTop />
      <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <div className="site-frame">
        <header className="masthead">
          <Link className="brand-link" to="/" aria-label={`${COMPANY.name} home`}><Brand /></Link>

          <nav className="desktop-nav" aria-label="Main navigation">
            <div className="nav-drop" onMouseEnter={hoverOpen} onMouseLeave={hoverClose} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setServicesOpen(false); }}>
              <button
                type="button"
                className={`nav-drop__trigger ${pathname.startsWith("/services") ? "is-active" : ""}`}
                aria-expanded={servicesOpen}
                aria-haspopup="true"
                aria-controls="services-menu"
                onClick={() => setServicesOpen((v) => !v)}
              >
                Services <Icon name="chevron" size={11} className={servicesOpen ? "rot90" : ""} />
              </button>
              {servicesOpen && (
                <div id="services-menu" className="mega" onMouseEnter={hoverOpen} onMouseLeave={hoverClose}>
                  <div className="mega__grid">
                    {SERVICES.map((service) => (
                      <Link key={service.slug} to={`/services/${service.slug}`} className="mega__item">
                        <span className="mega__icon"><Icon name={service.icon as IconName} size={17} /></span>
                        <span>
                          <strong>{service.short}</strong>
                          <small>{service.tagline}</small>
                        </span>
                        <span className={`mega__tag ${service.status === "soon" ? "is-soon" : ""}`}>
                          {service.status === "live" ? "Live" : "Soon"}
                        </span>
                      </Link>
                    ))}
                  </div>
                  <Link to="/services" className="mega__all">Compare all services <Icon name="arrow" size={13} /></Link>
                </div>
              )}
            </div>
            {PRIMARY.slice(1).map((item) => (
              <NavLink key={item.to} to={item.to} className={({ isActive }) => (item.to.includes("#") ? pathname === "/" && hash === item.to.slice(1) : isActive) ? "is-active" : ""}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="masthead-actions">
            <button type="button" className="masthead-assistant" onClick={openAlyxa}>
              <Icon name="bot" size={16} /> Ask Alyxa
            </button>
            <Link to="/contact" className="button button-primary nav-cta">Start a project</Link>
            <button
              className="mobile-menu-button icon-button"
              type="button"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <Icon name={menuOpen ? "close" : "menu"} size={22} />
            </button>
          </div>

          {menuOpen && (
            <nav id="mobile-navigation" className="mobile-nav" aria-label="Mobile navigation">
              <span className="mobile-nav__label">Services</span>
              {SERVICES.map((s) => (
                <Link key={s.slug} to={`/services/${s.slug}`}>
                  {s.short}
                  <span className={`mega__tag ${s.status === "soon" ? "is-soon" : ""}`}>{s.status === "live" ? "Live" : "Soon"}</span>
                </Link>
              ))}
              <span className="mobile-nav__label">Explore</span>
              {PRIMARY.slice(1).map((item) => (
                <Link key={item.to} to={item.to}>{item.label}<Icon name="arrowUp" size={15} /></Link>
              ))}
              <Link to="/contact">Contact<Icon name="arrowUp" size={15} /></Link>
            </nav>
          )}
        </header>

        <Marketify />
        <AlertiAnnouncement />
        <AtlasAnnouncement />
        <AlertiIntro />

        <main id="main" tabIndex={-1}>
          <Outlet context={{ openAlyxa }} />
        </main>

        <footer className="site-footer">
          <div className="footer-wordmark" aria-hidden="true">atherva automations</div>
          <div className="footer-top footer-top--wide">
            <div className="footer-brand">
              <Link to="/" aria-label={`Back to ${COMPANY.name} home`}><Brand light /></Link>
              <p>Data analysis for small businesses.<br />Clearer decisions, less guesswork.</p>
              <p className="footer-meta">Based in India · Estd. 2026<br /><a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a><br />{COMPANY.hours}</p>
            </div>
            {FOOTER.map((col) => (
              <nav key={col.title} className="footer-column" aria-label={col.title}>
                <p className="footer-column__title">{col.title}</p>
                {col.links.map((link) => <Link key={link.to + link.label} to={link.to}>{link.label}</Link>)}
              </nav>
            ))}
          </div>
          <div className="footer-news">
            <div><strong>A little perspective in your inbox.</strong><p>Practical field notes, new services, and useful ideas. Only when there is something worth sharing.</p></div>
            {newsDone ? (
              <div className="footer-news__done" role="status">
                <Icon name="check" size={15} /> Your request is ready, not yet sent.{" "}
                <a href={`mailto:${COMPANY.email}?subject=${encodeURIComponent("Newsletter subscription")}&body=${encodeURIComponent(`Please add ${newsEmail} to the Atherva Automations newsletter.`)}`}>Open email to send</a>
                <button type="button" onClick={() => setNewsDone(false)} className="footer-edit">Edit</button>
              </div>
            ) : (
              <form className="footer-news__form" onSubmit={(event) => { event.preventDefault(); setNewsDone(true); }}>
                <input type="email" required value={newsEmail} onChange={(event) => setNewsEmail(event.target.value)} placeholder="Your email address" aria-label="Email address for the newsletter" maxLength={254} />
                <button type="submit" className="button button-white">Subscribe</button>
              </form>
            )}
          </div>
          <div className="footer-bottom">
            <p>&copy; {new Date().getFullYear()} Atherva Automations · India · Estd. 2026</p>
            <div className="footer-formats">
              <span>Data Analysis available now</span>
              <span><Icon name="sheet" size={13} />Spreadsheets</span>
              <span><Icon name="document" size={13} />CSV</span>
              <span><Icon name="chart" size={13} />Reports</span>
            </div>
          </div>
        </footer>
      </div>
      <BackToTop />
      {showWelcome && !alyxaOpen && <div className="alyxa-welcome" role="status" aria-live="polite">
        <img className="alyxa-welcome__avatar" src="/images/alyxa-orb-transparent.png" alt="" />
        <div className="alyxa-welcome__content"><span>ALYXA · WEBSITE GUIDE</span><strong>Welcome to Atherva!</strong><p>What would you like to know?</p><button type="button" onClick={openAlyxa}>Ask Alyxa <Icon name="arrow" size={14} /></button></div>
        <button className="alyxa-welcome__close" type="button" onClick={() => setShowWelcome(false)} aria-label="Dismiss Alyxa welcome"><Icon name="close" size={16} /></button>
      </div>}
      <Alyxa open={alyxaOpen} onOpen={openAlyxa} onClose={closeAlyxa} onContact={contactTeam} />
    </>
  );
}

/* ------------------------- shared page primitives ------------------------- */

export function PageHero({ eyebrow, title, lead, actions, meta }: { eyebrow: string; title: ReactNode; lead: string; actions?: ReactNode; meta?: { label: string; value: string }[] }) {
  return (
    <header className="pg-hero">
      <div className="pg-hero__inner">
        <span className="section-label">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{lead}</p>
        {actions && <div className="pg-hero__actions">{actions}</div>}
        {meta && (
          <dl className="pg-hero__meta">
            {meta.map((m) => <div key={m.label}><dt>{m.label}</dt><dd>{m.value}</dd></div>)}
          </dl>
        )}
      </div>
    </header>
  );
}

export function Crumbs({ trail }: { trail: { label: string; to?: string }[] }) {
  return (
    <nav className="pg-crumbs" aria-label="Breadcrumb">
      <Link to="/">Home</Link>
      {trail.map((item) => (
        <span key={item.label}>
          <Icon name="chevron" size={10} />
          {item.to ? <Link to={item.to}>{item.label}</Link> : <em>{item.label}</em>}
        </span>
      ))}
    </nav>
  );
}

export function Band({ title, lead, children, tone = "dark", id }: { title?: ReactNode; lead?: string; children: ReactNode; tone?: "dark" | "raised"; id?: string }) {
  return (
    <section id={id} className={`pg-band pg-band--${tone}`}>
      <div className="pg-band__inner">
        {title && (
          <div className="pg-band__head">
            <h2>{title}</h2>
            {lead && <p>{lead}</p>}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

export function CtaBand({ title, lead, primary, secondary }: { title: string; lead: string; primary: { label: string; to: string }; secondary?: { label: string; to: string } }) {
  return (
    <section className="pg-cta">
      <div className="pg-cta__inner">
        <h2>{title}</h2>
        <p>{lead}</p>
        <div className="pg-cta__actions">
          <Link to={primary.to} className="button button-cyan">{primary.label} <Icon name="arrow" size={15} /></Link>
          {secondary && <Link to={secondary.to} className="button button-ghost">{secondary.label}</Link>}
        </div>
      </div>
    </section>
  );
}

export function StatusPill({ status }: { status: "live" | "soon" }) {
  return (
    <span className={`pg-status ${status === "soon" ? "pg-status--soon" : ""}`}>
      {status === "live" ? <i /> : <Icon name="clock" size={11} />}
      {status === "live" ? "Available now" : "Coming soon"}
    </span>
  );
}


function AlertiAnnouncement() {
  const [visible, setVisible] = useState(() => { try { return sessionStorage.getItem("alerti-announcement-dismissed") !== "1"; } catch { return true; } });
  if (!visible) return null;
  const dismiss = () => { setVisible(false); try { sessionStorage.setItem("alerti-announcement-dismissed", "1"); } catch { /* optional storage */ } };
  return <aside className="alerti-announcement" aria-label="Alerti Intelligence announcement">
    <img src="/images/alerti-clock-transparent.png" alt="" />
    <div className="alerti-announcement__copy"><span>OUR FIRST PRODUCT IS COMING</span><strong>Meet Alerti Intelligence</strong><p>Our Shopify catalog monitoring product is in development.</p></div>
    <Link to="/alerti" className="alerti-announcement__link">Discover Alerti <Icon name="arrow" size={15} /></Link>
    <button type="button" className="alerti-announcement__close" onClick={dismiss} aria-label="Dismiss Alerti announcement"><Icon name="close" size={18} /></button>
  </aside>;
}


function AtlasAnnouncement() {
  const [visible, setVisible] = useState(() => { try { return sessionStorage.getItem("atlas-announcement-dismissed") !== "1"; } catch { return true; } });
  if (!visible) return null;
  const dismiss = () => { setVisible(false); try { sessionStorage.setItem("atlas-announcement-dismissed", "1"); } catch { /* optional storage */ } };
  return <aside className="alerti-announcement atlas-announcement" aria-label="Atlas announcement">
    <div className="atlas-announcement__mark" aria-hidden="true"><img src="/images/atlas/atlas-mark.png" alt="" /></div>
    <div className="alerti-announcement__copy"><span>PRODUCT PREVIEW · IN DEVELOPMENT</span><strong>Meet Atlas</strong><p>Explore a preview of job discovery and career intelligence.</p></div>
    <Link to="/atlas" className="alerti-announcement__link">Discover Atlas <Icon name="arrow" size={15} /></Link>
    <button type="button" className="alerti-announcement__close" onClick={dismiss} aria-label="Dismiss Atlas announcement"><Icon name="close" size={18} /></button>
  </aside>;
}

function AlertiIntro() {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    try { if (sessionStorage.getItem("alerti-intro-seen") === "1") return; } catch { /* optional storage */ }
    const timer = window.setTimeout(() => { if (!document.querySelector("dialog[open]")) setOpen(true); }, 900);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!open) return;
    const el = dialog.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    el?.showModal();
    return () => { if (el?.open) el.close(); previous?.focus(); };
  }, [open]);
  const dismiss = () => { setOpen(false); try { sessionStorage.setItem("alerti-intro-seen", "1"); } catch { /* optional storage */ } };
  if (!open) return null;
  return <dialog ref={dialog} className="alerti-intro" aria-labelledby="alerti-intro-title" onCancel={event => { event.preventDefault(); dismiss(); }}>
    <button type="button" className="alerti-intro__close" onClick={dismiss} aria-label="Close announcement"><Icon name="close" size={20} /></button>
    <div className="alerti-intro__art" aria-hidden="true"><i /><i /><i /></div>
    <div className="alerti-intro__brand">alerti <span>BY ATHERVA</span></div>
    <div className="alerti-intro__content"><span className="alerti-intro__eyebrow">A FIRST LOOK</span><h2 id="alerti-intro-title">Introducing<br />Alerti <span>Beta.</span></h2>
    <p>Explore the Alerti preview. Shopify catalog monitoring is still in development.</p>
    <Link to="/alerti" className="alerti-intro__link" onClick={dismiss}>Explore Alerti <Icon name="arrow" size={16} /></Link></div>
  </dialog>;
}

function BackToTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => { const update = () => setVisible(window.scrollY > 600); update(); window.addEventListener("scroll", update, { passive: true }); return () => window.removeEventListener("scroll", update); }, []);
  if (!visible) return null;
  return <button className="back-to-top" type="button" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}><Icon name="arrowUp" size={18} /></button>;
}
