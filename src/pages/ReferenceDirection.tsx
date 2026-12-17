import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import Brand from "../components/Brand";
import { Icon, type IconName } from "../components/Icon";
import { SiteThemeToggle } from "../components/SiteChrome";
import { BLUEPRINTS } from "../lib/insights";
import { TRIAL } from "../lib/organization";
import { COMPANY } from "../lib/site";
import Home from "./Home";

type LayoutContext = { openAlyxa: () => void };

const NAV = [
  { label: "Services", to: "/services" },
  { label: "Products", to: "/explore#demos" },
  { label: "Approach", to: "/explore#how-it-works" },
  { label: "Insights", to: "/insights" },
  { label: "About", to: "/about" },
];

const PROOF = [
  {
    title: "Practical from day one",
    text: "Start with the data and tools you already use. We focus on one useful question before adding complexity.",
    tone: "growth",
  },
  {
    title: "Clear read-outs, not black boxes",
    text: "Dashboards and reports are explained in plain English, including the limits behind every finding.",
    tone: "verdant",
  },
  {
    title: "Built around your workflow",
    text: "Agents, automation and integrations are designed to fit real work, with a human handoff when it matters.",
    tone: "forest",
  },
];

const USE_CASES: { title: string; text: string; icon: IconName; to: string; tone: string }[] = [
  { title: "AI agents", text: "Controlled assistants that understand tasks and use tools.", icon: "bot", to: "/services/ai-agents", tone: "growth" },
  { title: "Dashboards", text: "A clear view of the numbers that actually matter.", icon: "dashboard", to: "/services/dashboard-building", tone: "blue" },
  { title: "Reporting", text: "Written findings your team can act on immediately.", icon: "document", to: "/services/business-reporting", tone: "pink" },
  { title: "Automation", text: "Connected systems that remove repetitive steps.", icon: "network", to: "/services", tone: "orange" },
  { title: "Knowledge search", text: "Find the right information inside your own material.", icon: "search", to: "/services/rag-search", tone: "purple" },
  { title: "Forecasting", text: "Use history to plan the next move with more confidence.", icon: "chart", to: "/services/machine-learning", tone: "forest" },
  { title: "SQL analytics", text: "Turn scattered records into reliable, repeatable answers.", icon: "database", to: "/services/sql-analytics", tone: "verdant" },
  { title: "Data preparation", text: "Clean, structure and connect the inputs before analysis.", icon: "sheet", to: "/services/data-analysis", tone: "growth" },
  { title: "Integrations", text: "Bring spreadsheets, storefronts and business apps together.", icon: "box", to: "/contact", tone: "blue" },
  { title: "Decision support", text: "Give people a concise next step, not another tool to learn.", icon: "target", to: "/contact", tone: "pink" },
];

const TOOLS = [
  { label: "Spreadsheets", note: "CSV, XLSX", tone: "growth" },
  { label: "Dashboards", note: "Live views", tone: "blue" },
  { label: "Reports", note: "Plain English", tone: "purple" },
  { label: "Storefronts", note: "Public catalogue", tone: "pink" },
  { label: "Documents", note: "Knowledge bases", tone: "orange" },
  { label: "Databases", note: "SQL sources", tone: "verdant" },
  { label: "Presentations", note: "Project demos", tone: "forest" },
  { label: "Human handoff", note: "Talk to the team", tone: "growth" },
];

const SECURITY = [
  {
    title: "Privacy by design",
    text: "Alyxa uses a fixed local knowledge base. The site guide cannot access your accounts or workspace data.",
    pills: ["Local guide", "No account access", "No sensitive data"],
  },
  {
    title: "Documented process",
    text: "Engagements are explained as practical steps, with sample outputs and clear limits rather than hidden promises.",
    pills: ["Written scope", "Sample exports", "Visible limits"],
  },
  {
    title: "Owner-controlled setup",
    text: "Product configuration, sending addresses and scheduled delivery stay under the workspace owner's control.",
    pills: ["Owner settings", "Configurable sources", "Human review"],
  },
];

function ReferenceHeroPanel({ onAsk }: { onAsk: () => void }) {
  const [open, setOpen] = useState(true);

  if (!open) {
    return (
      <button className="ref-popup-reopen" type="button" onClick={() => setOpen(true)}>
        <Icon name="spark" size={14} /> Open quick start
      </button>
    );
  }

  return (
    <section className="ref-hero-popup" aria-label="Somnagentics quick start">
      <div className="ref-hero-popup__top">
        <span>SOMNAGENTICS · QUICK START</span>
        <button type="button" onClick={() => setOpen(false)} aria-label="Dismiss quick start">
          <Icon name="close" size={14} />
        </button>
      </div>
      <h2>Welcome to Somnagentics, it’s good to meet you.</h2>
      <p>Choose a starting point, or ask Alyxa to explain anything on this site.</p>
      <div className="ref-hero-popup__chips">
        <Link to="/services"><Icon name="spark" size={13} /> Explore services</Link>
        <Link to="/platform"><Icon name="chart" size={13} /> View a demo</Link>
        <button type="button" onClick={onAsk}><Icon name="bot" size={13} /> Ask Alyxa</button>
        <Link to="/contact"><Icon name="mail" size={13} /> Start a project</Link>
      </div>
      <button className="ref-hero-popup__play" type="button" onClick={onAsk} aria-label="Open Alyxa assistant">▶</button>
    </section>
  );
}

function MediaPanel({ label, quote, tone }: { label: string; quote: string; tone: "green" | "dark" }) {
  return (
    <div className={`ref-media ref-media--${tone}`} role="img" aria-label={`${label} illustration`}>
      <span className="ref-media__label">{label}</span>
      <div className="ref-media__quote" aria-hidden="true">{quote}</div>
      <Link className="ref-media__play" to="/explore#demos" aria-label="View project demos">▶</Link>
    </div>
  );
}

export default function ReferenceDirection() {
  const { openAlyxa } = useOutletContext<LayoutContext>();
  const [menuOpen, setMenuOpen] = useState(false);
  const stories = BLUEPRINTS.slice(0, 2);

  return (
    <div className="ref">
      <a className="ref-skip" href="#ref-main">Skip to content</a>

      <div className="ref-announce">
        <span>New: a clearer Somnagentics main site, now with light and dark themes</span>
        <Link to="/explore">Explore the full site <Icon name="arrow" size={12} /></Link>
      </div>

      <header className="ref-nav">
        <Link to="/" className="ref-brand" aria-label="Somnagentics home"><Brand /></Link>
        <nav className={menuOpen ? "is-open" : ""} aria-label="Main navigation" onClick={() => setMenuOpen(false)}>
          {NAV.map((item) => <Link key={item.label} to={item.to}>{item.label}</Link>)}
        </nav>
        <div className="ref-nav__actions">
          <button type="button" onClick={openAlyxa}>Ask Alyxa</button>
          <SiteThemeToggle />
          <Link className="ref-button ref-button--solid" to="/contact">Start for free</Link>
        </div>
        <details className="ref-mobile">
          <summary aria-label="Open navigation">☰</summary>
          <nav aria-label="Mobile navigation" onClick={() => setMenuOpen(false)}>
            {NAV.map((item) => <Link key={item.label} to={item.to}>{item.label}</Link>)}
            <Link to="/contact">Contact</Link>
          </nav>
        </details>
        <button className="ref-menu" type="button" onClick={() => setMenuOpen((value) => !value)} aria-expanded={menuOpen} aria-label={menuOpen ? "Close navigation" : "Open navigation"}>
          <Icon name={menuOpen ? "close" : "menu"} size={20} />
        </button>
      </header>

      <main id="ref-main">
        <section className="ref-hero">
          <div className="ref-container">
            <span className="ref-eyebrow">FLAGSHIP · PRACTICAL INTELLIGENCE</span>
            <h1>Intelligence that<br />gets to work.</h1>
            <p>Build AI agents, connected automation and data intelligence around the work that matters — without adding another black box to your day.</p>
            <div className="ref-hero__actions">
              <Link className="ref-button ref-button--solid" to="/contact">Start a project <Icon name="arrow" size={14} /></Link>
              <Link className="ref-button ref-button--ghost" to="/services">Explore our services</Link>
            </div>
            <div className="ref-hero__banner">
              <ReferenceHeroPanel onAsk={openAlyxa} />
            </div>
            <div className="ref-logo-strip" aria-label="Somnagentics focus areas">
              <span>AI AGENTS</span><span>DATA INTELLIGENCE</span><span>AUTOMATION</span><span>ALERTI</span><span>ROLEVITY</span>
            </div>
          </div>
        </section>

        <section className="ref-section ref-proof">
          <div className="ref-container">
            <div className="ref-section__head ref-section__head--center">
              <span className="ref-section__eyebrow"><i /> WHY SOMNAGENTICS</span>
              <h2>Built for real work,<br />trusted by growing teams</h2>
              <p>Practical intelligence is only useful when people can understand it, trust it and put it to work.</p>
            </div>
            <div className="ref-proof__grid">
              {PROOF.map((item) => (
                <article className={`ref-proof__card ref-tone--${item.tone}`} key={item.title}>
                  <strong>{item.title}</strong>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="ref-split">
          <div className="ref-split__copy">
            <span className="ref-section__eyebrow"><i /> FOR EVERY WAY WORK HAPPENS</span>
            <h2>For every way<br />data is used</h2>
            <p>Start with the question, connect the pieces, and leave with something your team can actually keep.</p>
            <div className="ref-accordion">
              <div><Icon name="chart" size={16} /><strong>Real-time analysis</strong><span>Explore trends as they change.</span></div>
              <div><Icon name="document" size={16} /><strong>Narrations & read-outs</strong><span>Get findings explained in plain English.</span></div>
              <div><Icon name="download" size={16} /><strong>Personal exports</strong><span>Keep a dashboard, report or sample CSV.</span></div>
              <div><Icon name="users" size={16} /><strong>Human walkthrough</strong><span>Review the result with a real analyst.</span></div>
            </div>
          </div>
          <div className="ref-split__art">
            <MediaPanel
              label="SOURCE"
              quote="Three years of till exports, inconsistent product names and no reliable view of margin after discounts."
              tone="green"
            />
          </div>
        </section>

        <section className="ref-section ref-metrics">
          <div className="ref-container">
            <div className="ref-metrics__head">
              <div>
                <span className="ref-section__eyebrow"><i /> QUALITY AT A PRACTICAL PACE</span>
                <h2>Clarity without the<br />long setup</h2>
                <p>{TRIAL.promise}</p>
                <Link className="ref-button ref-button--ghost" to="/contact">Compare a starting point</Link>
              </div>
              <div className="ref-metrics__stat">
                <strong>{TRIAL.length}</strong>
                <span>free trial<br />No card required</span>
              </div>
            </div>
            <div className="ref-chart" role="img" aria-label="Illustrative curve showing a clearer path from scattered data to useful answers">
              <svg viewBox="0 0 900 260" preserveAspectRatio="none" aria-hidden="true">
                <path className="ref-chart__grid" d="M40 220H860M40 150H860M40 80H860" />
                <path className="ref-chart__slow" d="M60 210C240 195 360 165 520 140C650 120 740 112 840 108" />
                <path className="ref-chart__fast" d="M60 215C170 200 230 150 300 92C340 58 390 42 450 36" />
                <circle className="ref-chart__point" cx="450" cy="36" r="5" />
              </svg>
              <span className="ref-chart__label ref-chart__label--fast">SOMNAGENTICS · GUIDED PATH</span>
              <span className="ref-chart__label ref-chart__label--slow">MANUAL SPREADSHEET REVIEW</span>
              <span className="ref-chart__axis">Time to a useful answer · illustrative only</span>
            </div>
            <div className="ref-metrics__notes">
              <div><Icon name="spark" size={15} /><strong>Start with one question</strong><p>A focused brief keeps the first result useful.</p></div>
              <div><Icon name="shield" size={15} /><strong>Know the limits</strong><p>Findings include the caveats, not just the headline.</p></div>
              <div><Icon name="clock" size={15} /><strong>Keep the output</strong><p>The dashboard and read-out remain yours after the trial.</p></div>
            </div>
          </div>
        </section>

        <section className="ref-split ref-split--reverse">
          <div className="ref-split__art">
            <MediaPanel
              label="RESULT"
              quote="Which product lines contribute most gross margin — and what should we do about it next week?"
              tone="dark"
            />
          </div>
          <div className="ref-split__copy">
            <span className="ref-section__eyebrow"><i /> METICULOUSLY TUNED</span>
            <h2>Answers that are<br />carefully checked</h2>
            <p>Not just more charts. The right ones, with the story and the caveats behind them.</p>
            <div className="ref-accordion">
              <div><Icon name="check" size={16} /><strong>Natural</strong><span>Written for people, not dashboards.</span></div>
              <div><Icon name="check" size={16} /><strong>Accurate</strong><span>Grounded in the data you actually provided.</span></div>
              <div><Icon name="check" size={16} /><strong>Content-aware</strong><span>Explains what the finding does and does not mean.</span></div>
            </div>
          </div>
        </section>

        <section className="ref-section ref-languages">
          <div className="ref-container">
            <div className="ref-section__head ref-section__head--center">
              <span className="ref-section__eyebrow"><i /> CONNECTED YET PERSONAL</span>
              <h2>One clear picture,<br />built from your inputs</h2>
              <p>Bring the tools you already use together, then get a read-out that still sounds like a person wrote it.</p>
            </div>
            <div className="ref-media-duo">
              <MediaPanel label="INPUTS" quote="Spreadsheets, storefront exports, notes and the one question your team keeps coming back to." tone="green" />
              <MediaPanel label="READ-OUT" quote="A concise explanation, a chart that earns its place, and a practical next step." tone="dark" />
            </div>
            <div className="ref-tool-grid">
              {TOOLS.map((tool) => (
                <Link className={`ref-tool ref-tone--${tool.tone}`} to="/explore" key={tool.label}>
                  <i /><strong>{tool.label}</strong><span>{tool.note}</span><Icon name="arrow" size={14} />
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="ref-section ref-usecases">
          <div className="ref-container">
            <div className="ref-section__head">
              <div>
                <span className="ref-section__eyebrow"><i /> EVERY USE CASE</span>
                <h2>Every use case powered by<br />practical intelligence</h2>
              </div>
              <p>From a first spreadsheet to a connected workflow, Somnagentics fits the work you already have.</p>
            </div>
            <div className="ref-usecases__grid">
              {USE_CASES.map((item) => (
                <Link className={`ref-usecase ref-tone--${item.tone}`} to={item.to} key={item.title}>
                  <span className="ref-usecase__icon"><Icon name={item.icon} size={17} /></span>
                  <span><strong>{item.title}</strong><small>{item.text}</small></span>
                  <span className="ref-usecase__play">▶</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="ref-section ref-security">
          <div className="ref-container">
            <div className="ref-security__layout">
              <div>
                <span className="ref-section__eyebrow"><i /> BUILT WITH CARE</span>
                <h2>Privacy, reliability and<br />clear limits — by design</h2>
                <div className="ref-security__list">
                  {SECURITY.map((item) => (
                    <div key={item.title}>
                      <Icon name="shield" size={17} />
                      <div><strong>{item.title}</strong><p>{item.text}</p><div className="ref-pills">{item.pills.map((pill) => <span key={pill}>{pill}</span>)}</div></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="ref-globe" role="img" aria-label="Abstract dotted globe illustration"><span /></div>
            </div>
          </div>
        </section>

        <section className="ref-section ref-stories">
          <div className="ref-container">
            <div className="ref-section__head">
              <div>
                <span className="ref-section__eyebrow"><i /> ILLUSTRATIVE BLUEPRINTS</span>
                <h2>Meet the questions<br />we explore</h2>
              </div>
              <p>These are sample engagement blueprints, not customer testimonials or claimed results.</p>
            </div>
            <div className="ref-stories__grid">
              {stories.map((story, index) => (
                <Link className={`ref-story ref-story--${index + 1}`} to={`/work/${story.slug}`} key={story.slug}>
                  <div><span>ILLUSTRATIVE BLUEPRINT / {story.sector.toUpperCase()}</span><h3>{story.title}</h3></div>
                  <p>{story.situation.slice(0, 180)}{story.situation.length > 180 ? "…" : ""}</p>
                  <strong>Explore this blueprint <Icon name="arrow" size={14} /></strong>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="ref-cta">
          <div className="ref-container">
            <span className="ref-section__eyebrow"><i /> LET’S BUILD SOMETHING USEFUL</span>
            <h2>Your next clear answer<br />starts here.</h2>
            <p>Tell us what you are trying to understand. We will help you find a practical path forward.</p>
            <Link className="ref-button ref-button--solid" to="/contact">Start a project <Icon name="arrow" size={15} /></Link>
          </div>
        </section>

        <section className="ref-restored" aria-label="More from Somnagentics">
          <div className="ref-container ref-restored__intro">
            <span className="ref-section__eyebrow"><i /> MORE FROM SOMNAGENTICS</span>
            <h2>Explore the complete site.</h2>
            <p>Every service, project presentation, product detail and form remains available below and at <Link to="/explore">/explore</Link>.</p>
          </div>
          <Home embedded />
        </section>
      </main>

      <footer className="ref-footer">
        <div className="ref-container">
          <div className="ref-footer__wordmark" aria-hidden="true">Somnagentics</div>
          <div className="ref-footer__grid">
            <div><Link to="/" className="ref-brand"><Brand /></Link><p>Real-time, practical intelligence for the work you want to do next.</p><a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></div>
            <nav aria-label="Products"><strong>Products</strong><Link to="/alerti">Alerti</Link><Link to="/rolevity">Rolevity</Link><Link to="/syndock">Syndock</Link><Link to="/platform">Platform demo</Link></nav>
            <nav aria-label="Explore"><strong>Explore</strong><Link to="/services">Services</Link><Link to="/work">Blueprints</Link><Link to="/insights">Insights</Link><Link to="/explore">Full site</Link></nav>
            <nav aria-label="Company"><strong>Company</strong><Link to="/about">About</Link><Link to="/contact">Contact</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></nav>
          </div>
          <div className="ref-footer__bottom"><span>© {new Date().getFullYear()} Somnagentics · India</span><span>Intelligence, made practical.</span></div>
        </div>
      </footer>
    </div>
  );
}
