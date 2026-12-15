import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Icon } from "../components/Icon";
import { ALERTI_TOPICS } from "./topics";
import { useScrollMotion, useParallax } from "../components/Motion";
import Wordmark from "./Wordmark";
import AlertiTools from "./AlertiTools";
import FeatureIllustration from "./FeatureIllustration";

/* ── the page's own copy ─────────────────────────────────────────────── */

const STATS = [
  { value: "7", unit: "", label: "features, each\nwith its own page" },
  { value: "100", unit: "%", label: "public data — no logins,\nno private stores" },
];

const QUOTE = {
  body: "Alerti helps merchants explore a simple question: what changed while I was away? Its beta workspace brings catalog information together in one place.",
  name: "Atherva Automations",
  role: "Product team · live beta",
};

const STAGES = [
  {
    tag: "Store monitoring",
    title: ["Watch the storefronts", "you care about."],
    body: "Add a publicly accessible Shopify catalog to your beta workspace and review its verification status.",
    points: [
      { strong: "Public catalogs only", text: "No logins, no private or password-protected stores. Only what a storefront publishes." },
      { strong: "What you choose to watch", text: "Monitoring scope is yours to set, not scraped indiscriminately across the web." },
      { strong: "Honest about the limits", text: "What can be observed depends entirely on what each store makes accessible." },
    ],
    slug: "stores",
    tone: "blue",
    demo: "chat",
  },
  {
    tag: "Product monitoring",
    title: ["Every new listing,", "in perspective."],
    body: "Explore available product listings and newly discovered items in your workspace.",
    points: [
      { strong: "New listings surface", text: "Products that appear after a check are identified as additions." },
      { strong: "Context, not just rows", text: "Each item keeps the detail needed to understand why a change mattered." },
      { strong: "Built on observations", text: "The view reflects what scheduled checks saw — never a live feed it cannot have." },
    ],
    slug: "products",
    tone: "gold",
    demo: "chat",
  },
  {
    tag: "Price changes",
    title: ["Know the moment", "a price shifts."],
    body: "Compare available price observations and explore changes between checks.",
    points: [
      { strong: "Meaningful movement only", text: "The intent is signal over noise — a change log, not a ticker of every penny." },
      { strong: "Between observations", text: "Alerti reports what a check saw. It will not claim knowledge it does not have." },
      { strong: "Readable history", text: "Changes stay attached to the product they belong to, so the story is followable." },
    ],
    slug: "prices",
    tone: "green",
    demo: "insights",
  },
  {
    tag: "Insights & alerts",
    title: ["Understand it,", "then hear about it."],
    body: "Configured reports can summarize observed changes and deliver updates by email.",
    points: [
      { strong: "Summaries that explain", text: "Insights are intended to make observations easier to act on, not to make decisions for you." },
      { strong: "Email, on your terms", text: "Choose the kinds of change worth hearing about and who receives them." },
      { strong: "The observation stays visible", text: "Every summary keeps the underlying change it was drawn from." },
    ],
    slug: "insights",
    tone: "orange",
    demo: "summary",
  },
];

const SCALE = [
  { title: "Thoughtful monitoring", body: "Explore scheduled checks where available and configured for your workspace." },
  { title: "Readable at a glance", body: "Insights written to be understood by a person, not parsed by one." },
  { title: "Focused on your stores", body: "Explore information from the public catalogs you choose to add." },
];

const FAQ = [
  { q: "Is Alerti available today?", a: "Yes. Alerti is live in beta. Access, monitoring and delivery depend on your workspace configuration and availability." },
  { q: "Which stores can it monitor?", a: "The intended scope is publicly accessible Shopify product catalogs. It is not a login integration, so private or password-protected stores are out of scope." },
  { q: "How often would checks run?", a: "Monitoring depends on the workspace setup and eligible public stores. Available scheduling controls and delivery depend on configuration." },
  { q: "What happens to my data?", a: "The workspace may send information you enter to the server to provide its features. Monitoring is intended for publicly accessible product information; review the privacy policy for details." },
  { q: "How do I get started?", a: "Open your workspace, add a public competitor storefront URL, and save it. Add a public storefront and review its verification status. Monitoring depends on configuration and availability." },
  { q: "How does Alerti differ from a price tracker?", a: "Alerti brings public catalog, price and stock observations together with summaries and reports where configured." },
];

const FOOTER_GROUPS = [
  { title: "Product", links: [["The vision", "#alerti-features"], ["How it works", "#alerti-how"], ["Workspace", "/alerti/app"], ["Competitors", "/alerti/app/stores"]] },
  { title: "Company", links: [["Atherva", "/"], ["Contact", "/contact"], ["Privacy", "/privacy"]] },
];

export default function AlertiLanding() {
  const { hash } = useLocation();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useScrollMotion([hash]);
  useParallax();

  useEffect(() => {
    if (hash) requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    else window.scrollTo({ top: 0, behavior: "auto" });
  }, [hash]);

  return (
    <div className="alerti-page">
      {/* announcement */}
      <div className="al-banner">
        <span><b>Live beta.</b> Explore Alerti. Monitoring and delivery depend on setup and availability.</span>
        <Link to="/alerti/features/products">Explore features <Icon name="arrow" size={13} /></Link>
      </div>

      {/* nav */}
      <header className="al-nav">
        <Link className="al-brand" to="/alerti">
          <img className="al-logo-mark" src="/images/alerti/alerti-mark.png" alt="" />
          <Wordmark round={false} />
        </Link>
        <nav className="al-nav__links" aria-label="Alerti">
          <a href="#alerti-features">Features</a>
          <a href="#alerti-how">How it works</a>
          <a href="#alerti-faq">FAQ</a>
        </nav>
        <div className="al-nav__actions">
          <Link className="al-ghost" to="/alerti/app">Workspace</Link>
          <Link className="al-solid" to="/alerti/app/stores">Add a competitor</Link>
        </div>
      </header>

      {/* ── hero ──────────────────────────────────────────────────── */}
      <section className="al-hero">
        <div className="al-hero__decor al-hero__decor--one" aria-hidden="true"><Icon name="box" size={26} /></div><div className="al-hero__decor al-hero__decor--two" aria-hidden="true"><Icon name="chart" size={26} /></div><div className="al-hero__decor al-hero__decor--three" aria-hidden="true"><Icon name="bell" size={25} /></div><div className="al-hero__decor al-hero__decor--four" aria-hidden="true"><Icon name="spark" size={26} /></div>
        <span className="al-hero__eyebrow">MEET ALERTI · LIVE BETA</span>
        <h1>Know your market.<br /><em>Notice what changes.</em></h1>
        <p data-motion="rise" data-delay="90">A clearer way to follow the public Shopify catalogs that matter to your business.</p>
        <div className="al-hero__actions" data-motion="rise" data-delay="160">
          <Link to="/alerti/app" className="al-solid al-solid--lg">Explore the workspace <Icon name="arrow" size={14} /></Link>
          <a href="#alerti-features" className="al-soft al-soft--lg">See the features</a>
        </div>
        <span className="al-hero__note" data-motion="fade" data-delay="230">Workspace availability depends on configuration</span>
        <div className="al-craft-window" aria-label="Illustration of the Alerti workspace using example content">
          <div className="al-craft-window__top"><div className="al-craft-dots"><i /><i /><i /></div><span>YOUR ALERTI WORKSPACE</span><small>ILLUSTRATIVE PREVIEW</small></div>
          <div className="al-craft-window__body"><aside><b><img src="/images/alerti/alerti-mark.png" alt="" /> alerti</b><span className="is-selected">◫ &nbsp; Overview</span><span>▧ &nbsp; Stores</span><span>◈ &nbsp; Products</span><span>◷ &nbsp; Reports</span><span>○ &nbsp; Settings</span></aside>
            <div className="al-craft-window__main"><div className="al-craft-window__heading"><div><small>YOUR WORKSPACE</small><strong>A little more in the know.</strong><p>Keep your catalog view clear and considered.</p></div><span>Example data</span></div>
              <div className="al-craft-window__cards"><div><small>STOREFRONTS</small><strong>All in one place</strong><span>Public catalogs</span></div><div><small>PRODUCTS</small><strong>Details that matter</strong><span>Explore changes</span></div><div><small>REPORTS</small><strong>See the bigger picture</strong><span>Readable summaries</span></div></div>
              <div className="al-craft-window__activity"><b>Recent activity</b><span>Sample content shown for illustration</span><i /><i /></div>
            </div></div>
        </div>
      </section>

      {/* ── the seven, as a logo-style strip ──────────────────────── */}
      <section className="al-strip" aria-label="Alerti features" data-motion="stagger">
        {ALERTI_TOPICS.map((topic) => (
          <Link key={topic.slug} to={`/alerti/features/${topic.slug}`} className="al-strip__item">
            <Icon name={topic.icon} size={17} />
            <span>{topic.label}</span>
          </Link>
        ))}
      </section>

      {/* ── stats + quote ─────────────────────────────────────────── */}
      <section className="al-stats" data-motion="rise">
        <div className="al-stats__numbers">
          {STATS.map((stat) => (
            <div key={stat.value} className="al-stat">
              <strong>{stat.value}<em>{stat.unit}</em></strong>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
        <blockquote className="al-quote">
          <p>“{QUOTE.body}”</p>
          <footer>
            <span className="al-quote__mark" aria-hidden="true">A</span>
            <span><b>{QUOTE.name}</b><small>{QUOTE.role}</small></span>
          </footer>
        </blockquote>
      </section>

      {/* ── the large sand panel ──────────────────────────────────── */}
      <section className="al-panel" data-motion="scale">
        <div className="al-panel__orbs" aria-hidden="true"><i /><i /><i /><i /></div>
        <span className="al-panel__tag">LIVE BETA</span>
        <h2>See Alerti in <em>perspective</em></h2>
        <p>Explore the beta workspace and see the product in action.</p>
        <Link to="/alerti/app" className="al-solid">Open the workspace <Icon name="arrow" size={14} /></Link>
      </section>

      {/* ── the journey ───────────────────────────────────────────── */}
      <section className="al-journey" id="alerti-features">
        <div className="al-journey__head" data-motion="rise">
          <h2>Explore what Alerti<br /><em>can help you see.</em></h2>
          <p>Most catalog work is full of small blind spots. Alerti brings public storefront observations together, from catalog to report.</p>
        </div>

        {STAGES.map((stage, i) => (
          <article key={stage.slug} className={`al-stage ${i % 2 ? "al-stage--flip" : ""}`}>
            <div className="al-stage__copy" data-motion={i % 2 ? "right" : "left"}>
              <span className="al-tag">{stage.tag}</span>
              <h3>{stage.title[0]}<br /><em>{stage.title[1]}</em></h3>
              <p className="al-stage__lead">{stage.body}</p>
              <ul className="al-stage__points" data-motion="stagger">
                {stage.points.map((point, n) => (
                  <li key={point.strong} className={n === 1 ? "is-open" : ""}>
                    <span className="al-point__strong">{point.strong}</span>
                    {n === 1 && <span className="al-point__text">{point.text}</span>}
                  </li>
                ))}
              </ul>
              <Link className="al-link" to={`/alerti/features/${stage.slug}`}>
                Read the full page <Icon name="arrow" size={13} />
              </Link>
            </div>
            <FeatureIllustration slug={stage.slug} />
          </article>
        ))}
      </section>

      <AlertiTools />

      {/* ── getting started ───────────────────────────────────────── */}
      <section className="al-steps" id="alerti-how">
        <h2>How Alerti<br /><em>works</em></h2>
        <div className="al-steps__grid" data-motion="rise">
          <ol className="al-steps__list">
            {["Add a public Shopify catalog", "Choose what matters to you", "Review the changes that appear"].map((step, i) => (
              <li key={step}>
                <span>{i + 1}.</span>
                <div><strong>{step}</strong></div>
              </li>
            ))}
            <li className="al-steps__cta"><span /><div><Link to="/alerti/app" className="al-solid">Explore the beta</Link></div></li>
          </ol>
          <div className="al-deploy">
            <div className="al-deploy__side" aria-hidden="true">
              {["Overview", "Stores", "Products", "Alerts", "Insights"].map((item, i) => (
                <span key={item} className={i === 4 ? "is-on" : ""}>{item}</span>
              ))}
            </div>
            <div className="al-deploy__main">
              <span className="al-deploy__kicker">Workspace</span>
              <h4>Workspace overview</h4>
              <div className="al-deploy__tabs"><b>Monitoring</b><span>Alerts</span></div>
              <p className="al-deploy__label">Stores</p>
              <div className="al-deploy__row"><i /><span>Public catalog</span><small>beta</small></div>
              <p className="al-deploy__label">Integrations</p>
              <div className="al-deploy__row"><i /><span>Email delivery</span><small>beta</small></div>
              <div className="al-deploy__code">
                <span>&lt;!-- illustrative only --&gt;</span>
                <code>{"{ stores, schedules, alerts }"}</code>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── scale ─────────────────────────────────────────────────── */}
      <section className="al-scale">
        <h2>Scale your attention<br />without growing <em>it</em></h2>
        <p>A monitored catalog moves quickly. Alerti brings useful observations together, with availability and delivery dependent on configuration.</p>
        <div className="al-scale__grid" data-motion="rise">
          <div className="al-generate">
            <span className="al-generate__kicker">Quick setup</span>
            <div className="al-orbs" aria-hidden="true"><i /><i /><i /></div>
            <p className="al-generate__note">Add a public competitor storefront to your private Alerti workspace.</p>
            <Link to="/alerti/app/stores" className="al-solid">Add a competitor <Icon name="arrow" size={14} /></Link>
            <p className="al-generate__reply">Store verification and monitoring availability depend on configuration.</p>
          </div>
          <div className="al-scale__cards">
            {SCALE.map((card) => (
              <article key={card.title}>
                <h3>{card.title}</h3>
                <p>{card.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── quote ─────────────────────────────────────────────────── */}
      <section className="al-bigquote" data-motion="rise">
        <span className="al-kicker">What Alerti is for</span>
        <p>“{QUOTE.body}”</p>
        <footer>
          <span className="al-quote__mark" aria-hidden="true">A</span>
          <span><b>{QUOTE.name}</b><small>{QUOTE.role}</small></span>
        </footer>
      </section>

      {/* ── faq ───────────────────────────────────────────────────── */}
      <section className="al-faq" id="alerti-faq" data-motion="rise">
        <span className="al-kicker">Frequently asked</span>
        <div className="al-faq__list">
          {FAQ.map((item, i) => (
            <div key={item.q} className={`al-faq__item ${openFaq === i ? "is-open" : ""}`}>
              <button type="button" onClick={() => setOpenFaq(openFaq === i ? null : i)} aria-expanded={openFaq === i}>
                <span>{item.q}</span>
                <i aria-hidden="true"><Icon name={openFaq === i ? "close" : "plus"} size={13} /></i>
              </button>
              <div className="al-faq__answer"><p>{item.a}</p></div>
            </div>
          ))}
        </div>
      </section>

      {/* ── closing cta ───────────────────────────────────────────── */}
      <section className="al-cta" data-motion="rise">
        <h2>Give every catalog<br />a <em>second look</em></h2>
        <p>Add a public storefront and explore the beta workspace. Monitoring and delivery depend on configuration and availability.</p>
        <div className="al-cta__actions">
          <Link to="/alerti/app/stores" className="al-solid">Add a competitor <Icon name="arrow" size={14} /></Link>
          <Link to="/alerti/features/products" className="al-soft">Explore features</Link>
        </div>
      </section>

      {/* ── footer ────────────────────────────────────────────────── */}
      <footer className="al-footer">
        <div className="al-footer__top">
          <div className="al-footer__brand">
            <Link className="al-brand" to="/alerti" aria-label="Alerti home"><img className="al-logo-mark" src="/images/alerti/alerti-mark.png" alt="" /><Wordmark round={false} /></Link>
            <p>Alerti is live in beta by Atherva Automations. Workspace features, monitoring and delivery depend on configuration and availability.</p>
          </div>
          {FOOTER_GROUPS.map((group) => (
            <div key={group.title} className="al-footer__group">
              <strong>{group.title}</strong>
              {group.links.map(([label, href]) => href.startsWith("#")
                ? <a key={label} href={href}>{label}</a>
                : <Link key={label} to={href}>{label}</Link>)}
            </div>
          ))}
        </div>
        <div className="al-footer__legal">
          <span>© {new Date().getFullYear()} Atherva Automations</span>
          <span>Live beta</span>
        </div>
      </footer>

    </div>
  );
}
