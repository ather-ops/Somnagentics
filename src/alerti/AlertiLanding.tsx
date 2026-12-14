import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Icon } from "../components/Icon";
import { ALERTI_TOPICS } from "./topics";
import { useScrollMotion, useParallax } from "../components/Motion";
import MotionText from "../components/MotionText";
import Wordmark from "./Wordmark";

/* ── the page's own copy ─────────────────────────────────────────────── */

const STATS = [
  { value: "7", unit: "", label: "planned features, each\nwith its own page" },
  { value: "100", unit: "%", label: "public data — no logins,\nno private stores" },
];

const QUOTE = {
  body: "Alerti is being designed to answer the question every merchant asks on a Monday morning: what changed while I was away? Every planned capability follows from that one idea.",
  name: "Atherva Automations",
  role: "Product team · concept preview",
};

const STAGES = [
  {
    tag: "Store monitoring",
    title: ["Watch the storefronts", "you care about."],
    body: "The planned starting point. You would add a publicly accessible Shopify catalog and Alerti would keep an eye on it.",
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
    body: "A planned view of what is in a monitored catalog, including items that appear for the first time.",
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
    body: "Designed to compare observed prices between checks and surface the increases and decreases worth noticing.",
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
    body: "AI summaries are planned to explain what moved, and email alerts to tell you when it matters.",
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
  { title: "Always on", body: "Checks on a schedule you set — not a scraper running flat out." },
  { title: "Readable at a glance", body: "Insights written to be understood by a person, not parsed by one." },
  { title: "Personal to your catalog", body: "Scope and cadence adapt to the stores you actually monitor." },
];

const FAQ = [
  { q: "Is Alerti available today?", a: "No. Alerti is in development and this site is a concept preview. There is no launch date, private beta or waitlist, and availability has not been announced." },
  { q: "Which stores can it monitor?", a: "The intended scope is publicly accessible Shopify product catalogs. It is not a login integration, so private or password-protected stores are out of scope." },
  { q: "How often would checks run?", a: "Scheduling is planned to let you choose a cadence. Available intervals, limits and delivery times have not been announced, and no check runs in this preview." },
  { q: "What happens to my data?", a: "The plan is public product information only — no customer data, no logins. Nothing you type into this preview is sent to a server, and the AI backend is not connected." },
  { q: "How do I get started?", a: "Open your workspace, add a public competitor storefront URL, and save it. Storefront verification and scheduled monitoring are being connected for beta." },
  { q: "How does Alerti differ from a price tracker?", a: "Price tracking is one planned part. Alerti is intended to combine catalog, price and stock changes with summaries and alerts, so you get the story rather than a list." },
];

const FOOTER_GROUPS = [
  { title: "Product", links: [["The vision", "#alerti-features"], ["How it works", "#alerti-how"], ["Workspace", "/alerti/app"], ["Competitors", "/alerti/app/stores"]] },
  { title: "Company", links: [["Atherva", "/"], ["Contact", "/contact"], ["Privacy", "/policy/privacy"]] },
];

/* ── the stage photographs: sharp, real images ────────────────────────── */

const STAGE_PHOTO: Record<string, { src: string; alt: string }> = {
  stores: { src: "/images/owner-laptop.jpg", alt: "A shop owner reviewing sales figures on a laptop at her counter" },
  products: { src: "/images/alerti/product-shelves.jpg", alt: "An assortment of products arranged on shop shelves" },
  prices: { src: "/images/alerti/laptop-notebook.jpg", alt: "A laptop showing a price chart beside a notebook" },
  insights: { src: "/images/art-direction.jpg", alt: "A shop owner checking a tablet in her store" },
};

/* the chat mock that sits on the mesh, as in the reference */
function CatalogDemo({ slug }: { slug: string }) {
  const photo = STAGE_PHOTO[slug];
  return (
    <div className="al-shotwrap" data-motion="scale">
      <img className="al-shot" src={photo.src} alt={photo.alt} loading="lazy" decoding="async" />
      <span className="al-shot__veil" aria-hidden="true" />
      <div className="al-insight" aria-hidden="true">
        <span className="al-insight__tag">Illustrative monitoring</span>
        <strong>Competitor catalog</strong>
        <ul>
          <li><i />Public storefront added</li>
          <li><i />New product listings detected</li>
          <li><i />Price and stock changes tracked</li>
        </ul>
        <div className="al-insight__foot">Example interface · monitoring not active</div>
      </div>
    </div>
  );
}

function InsightDemo() {
  return (
    <div className="al-shotwrap" data-motion="scale">
      <img className="al-shot" src="/images/alerti/packing-orders.jpg" alt="Two people packing a customer order in a small shop" loading="lazy" decoding="async" />
      <span className="al-shot__veil" aria-hidden="true" />
      <div className="al-insight" aria-hidden="true">
        <span className="al-insight__tag">Planned insight</span>
        <strong>3 products changed</strong>
        <ul>
          <li><i />Two listings added to the catalog</li>
          <li><i />One price moved · -12%</li>
          <li><i />One item back in stock</li>
        </ul>
        <div className="al-insight__foot">Summary · illustrative preview</div>
      </div>
    </div>
  );
}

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
        <span><b>In development.</b> Alerti is a concept preview — nothing is monitored or connected.</span>
        <Link to="/alerti/features/products">Read the plan <Icon name="arrow" size={13} /></Link>
      </div>

      {/* nav */}
      <header className="al-nav">
        <Link className="al-brand" to="/alerti">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 7h8M4 12h5M4 17h7" /><circle cx="16" cy="9" r="3.2" /><path d="M13 18a4 4 0 0 1 7 0" /></svg>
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
        <MotionText as="h1" step={46}>A clearer view<br />of every <em>change</em></MotionText>
        <p data-motion="rise" data-delay="90">Monitoring planned for the public Shopify catalogs that matter to you.</p>
        <div className="al-hero__actions" data-motion="rise" data-delay="160">
          <Link to="/alerti/app" className="al-solid al-solid--lg">Explore the workspace <Icon name="arrow" size={14} /></Link>
          <a href="#alerti-features" className="al-soft al-soft--lg">See the plan</a>
        </div>
        <span className="al-hero__note" data-motion="fade" data-delay="230">Frontend preview only · no live monitoring</span>
        <div className="al-wave" aria-hidden="true" data-motion="parallax" data-speed="0.14">
          <svg viewBox="0 0 1440 260" preserveAspectRatio="none" focusable="false">
            <defs>
              <linearGradient id="alWaveBlue" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#2f6fe4" stopOpacity="0" />
                <stop offset=".12" stopColor="#2f6fe4" />
                <stop offset=".42" stopColor="#5b86e0" />
                <stop offset=".58" stopColor="#f2dfa4" />
                <stop offset=".7" stopColor="#e8c778" stopOpacity=".85" />
                <stop offset=".86" stopColor="#f0d890" stopOpacity=".45" />
                <stop offset="1" stopColor="#f0d890" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="alWaveGold" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#f6e7b8" stopOpacity="0" />
                <stop offset=".18" stopColor="#f6e7b8" stopOpacity=".85" />
                <stop offset=".5" stopColor="#fbf3d4" />
                <stop offset=".78" stopColor="#f3dda0" stopOpacity=".8" />
                <stop offset="1" stopColor="#f3dda0" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="alWaveBlue2" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#7ea0ea" stopOpacity="0" />
                <stop offset=".55" stopColor="#7ea0ea" stopOpacity=".5" />
                <stop offset=".8" stopColor="#2f6fe4" />
                <stop offset="1" stopColor="#2f6fe4" stopOpacity="0" />
              </linearGradient>
              <filter id="alWaveSoft" x="-20%" y="-60%" width="140%" height="220%">
                <feGaussianBlur stdDeviation="2.2" />
              </filter>
            </defs>
            <g filter="url(#alWaveSoft)">
              <path d="M-40 168C150 96 330 210 520 150 700 94 830 44 1000 96c170 52 300 96 480 34" fill="none" stroke="url(#alWaveBlue)" strokeWidth="42" strokeLinecap="round" opacity=".9" />
              <path d="M-40 120C160 190 320 60 540 108 720 148 860 196 1050 138c160-49 280-70 430-16" fill="none" stroke="url(#alWaveGold)" strokeWidth="30" strokeLinecap="round" opacity=".95" />
              <path d="M-40 150C170 110 300 176 500 132 690 90 820 108 1010 152c160 37 300 20 470-30" fill="none" stroke="url(#alWaveBlue2)" strokeWidth="14" strokeLinecap="round" opacity=".7" />
            </g>
          </svg>
        </div>
      </section>

      {/* ── the seven, as a logo-style strip ──────────────────────── */}
      <section className="al-strip" aria-label="Planned Alerti features" data-motion="stagger">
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
        <span className="al-panel__tag">Concept preview</span>
        <MotionText as="h2" step={40}>See Alerti in <em>perspective</em></MotionText>
        <p>Let the preview walk you through the intended product.</p>
        <Link to="/alerti/app" className="al-solid">Open the workspace <Icon name="arrow" size={14} /></Link>
      </section>

      {/* ── the journey ───────────────────────────────────────────── */}
      <section className="al-journey" id="alerti-features">
        <div className="al-journey__head" data-motion="rise">
          <MotionText as="h2" step={40}>Four stages of<br />the <em>journey</em></MotionText>
          <p>Most catalog work is full of small blind spots. Alerti is being designed to watch the places you would otherwise have to check by hand — from storefront to alert.</p>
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
            {stage.demo === "summary" ? <InsightDemo /> : <CatalogDemo slug={stage.slug} />}
          </article>
        ))}
      </section>

      {/* ── getting started ───────────────────────────────────────── */}
      <section className="al-steps" id="alerti-how">
        <MotionText as="h2" step={40}>How it’s planned<br />to <em>work</em></MotionText>
        <div className="al-steps__grid" data-motion="rise">
          <ol className="al-steps__list">
            {["Add a public Shopify catalog", "Choose what matters to you", "Review the changes that appear"].map((step, i) => (
              <li key={step}>
                <span>{i + 1}.</span>
                <div><strong>{step}</strong></div>
              </li>
            ))}
            <li className="al-steps__cta"><span /><div><Link to="/alerti/app" className="al-solid">Explore the preview</Link></div></li>
          </ol>
          <div className="al-deploy">
            <div className="al-deploy__side" aria-hidden="true">
              {["Overview", "Stores", "Products", "Alerts", "Insights"].map((item, i) => (
                <span key={item} className={i === 4 ? "is-on" : ""}>{item}</span>
              ))}
            </div>
            <div className="al-deploy__main">
              <span className="al-deploy__kicker">Workspace</span>
              <h4>What is planned</h4>
              <div className="al-deploy__tabs"><b>Monitoring</b><span>Alerts</span></div>
              <p className="al-deploy__label">Stores</p>
              <div className="al-deploy__row"><i /><span>Public catalog</span><small>planned</small></div>
              <p className="al-deploy__label">Integrations</p>
              <div className="al-deploy__row"><i /><span>Email delivery</span><small>planned</small></div>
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
        <MotionText as="h2" step={40}>Scale your attention<br />without growing <em>it</em></MotionText>
        <p>A monitored catalog moves quickly. Alerti is being designed to keep the useful signal in front of you, and to say plainly when it is not happening yet.</p>
        <div className="al-scale__grid" data-motion="rise">
          <div className="al-generate">
            <span className="al-generate__kicker">Quick setup</span>
            <div className="al-orbs" aria-hidden="true"><i /><i /><i /></div>
            <p className="al-generate__note">Add a public competitor storefront to your private Alerti workspace.</p>
            <Link to="/alerti/app/stores" className="al-solid">Add a competitor <Icon name="arrow" size={14} /></Link>
            <p className="al-generate__reply">Storefront verification and live monitoring are being connected for beta.</p>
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
        <span className="al-kicker">What this preview is for</span>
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
        <MotionText as="h2" step={40}>Give every catalog<br />a <em>second look</em></MotionText>
        <p>Set up competitor monitoring in seconds with Alerti agents. Add a public storefront and get a clearer view of the product changes that matter.</p>
        <div className="al-cta__actions">
          <Link to="/alerti/app/stores" className="al-solid">Add a competitor <Icon name="arrow" size={14} /></Link>
          <Link to="/alerti/features/products" className="al-soft">Read the plan</Link>
        </div>
      </section>

      {/* ── footer ────────────────────────────────────────────────── */}
      <footer className="al-footer">
        <div className="al-footer__top">
          <div className="al-footer__brand">
            <Link className="al-brand" to="/alerti" aria-label="Alerti home"><Wordmark round={false} /></Link>
            <p>Alerti (“Alerti”) is a concept preview by Atherva Automations. Planned capabilities are in development; nothing on this site performs live monitoring, sends alerts or processes personal data.</p>
            <p>Photography is illustrative and licensed from Pexels. Illustrations do not depict Alerti customers or product screens.</p>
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
          <span>Concept preview · in development</span>
        </div>
      </footer>

    </div>
  );
}
