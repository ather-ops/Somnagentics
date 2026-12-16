import AtlasSection from "../atlas/AtlasSection";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useOutletContext, useSearchParams } from "react-router-dom";
import Reveal from "../components/Reveal";
import ProjectDownload from "../components/ProjectDownload";
import { Icon, type IconName } from "../components/Icon";
import { MiniCover, ReportPreview, ExportPreview } from "../components/StoryVisuals";
import { COMPANY, DEMOS, MESSAGE_TEMPLATES, SITE_FAQS } from "../lib/site";
import { BLUEPRINTS } from "../lib/insights";
import { PROJECT_DEMOS } from "../lib/projectDemos";
import { downloadText } from "../utils/download";
import { FreeTrial, TrustBand } from "../components/TrialTrust";
import { siGooglesheets, siSquare, siCalendly, siGmail, siMeta, siQuickbooks, siN8n, siZapier, siMake, siNotion, siShopify, siPostgresql, siPython, siGithub, siAirtable, siZoom, siHubspot } from "simple-icons";
import MotionText from "../components/MotionText";
import { RepoActivityCard } from "../components/SiteChrome";

const CAPABILITIES: { title: string; text: string; to: string; status: string; icon: IconName }[] = [
  { title: "AI Agents & Agentic Systems", text: "Intelligent agents designed to understand tasks, use tools and execute controlled workflows.", to: "/services/ai-agents", status: "WHAT WE BUILD", icon: "bot" },
  { title: "Business Automation", text: "Connected systems that streamline repetitive processes and integrate applications.", to: "/contact", status: "WHAT WE BUILD", icon: "network" },
  { title: "AI Assistants & Knowledge Systems", text: "Context-aware assistants that help organize information and find relevant knowledge.", to: "/services/rag-search", status: "WHAT WE BUILD", icon: "search" },
  { title: "AI & Data Intelligence", text: "Machine learning, predictive analytics and data-driven insights for practical decisions.", to: "/services/machine-learning", status: "WHAT WE BUILD", icon: "chart" },
];

function QuestionDemo() {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState("");
  const [working, setWorking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!question.trim() || working) return;
    setWorking(true);
    // This is a local demonstration, not a live AI inference or a customer-data query.
    const response = /customer|repeat|return/.test(question.toLowerCase())
      ? "Start by comparing new and returning customers. Review purchase frequency, order value and the time between visits. Those are useful questions for your first analysis."
      : /sale|revenue|grow|product/.test(question.toLowerCase())
        ? "Start with revenue by product, average order value and repeat purchases. Compare equal periods, then explore which changes explain the overall trend."
        : "Start with one measurable question, an agreed time period and the records you already have. An analyst can then check what the data supports and explain the next step.";
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; setResult(response); setWorking(false); }, 450);
  };

  return <div className="question-demo">
    <span className="question-demo__icon"><Icon name="spark" size={26} /></span>
    <h3>Start with a question.</h3>
    <p>No jargon. Just what you want to know.</p>
    <form onSubmit={submit} className="question-demo__form">
      <input required disabled={working} maxLength={240} value={question} onChange={(event) => { setQuestion(event.target.value); setResult(""); }} placeholder="What is driving my sales?" aria-label="Try a sample business question" />
      <button type="submit" disabled={working} aria-label="Show a sample analysis approach"><Icon name={working ? "clock" : "arrow"} size={18} /></button>
    </form>
    <div className="question-demo__suggestions">{["Sales growth", "Repeat customers"].map((item) => <button key={item} type="button" disabled={working} onClick={() => { setQuestion(item); setResult(""); }}><Icon name={item === "Sales growth" ? "chart" : "users"} size={12} />{item}</button>)}</div>
    <div className="question-demo__result" role="status">{result ? <><p>{result}</p><span>Illustrative approach, not an analysis of your data.</span></> : <span>Illustrative preview with preset answers. No business data is uploaded.</span>}</div>
  </div>;
}

function Faq() {
  return <section className="g-faq g-container" id="questions">
    <div className="g-faq__intro" data-motion="rise"><MotionText as="h2" step={38}>Frequently asked<br />questions</MotionText><p>Something else on your mind?<br />We're at <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.</p></div>
    <div className="g-faq__list" data-motion="stagger">{SITE_FAQS.slice(0, 8).map((faq) => <details className="g-faq__item" key={faq.q}><summary>{faq.q}<Icon name="chevron" size={16} /></summary><div className="g-faq__answer"><p>{faq.a}</p></div></details>)}</div>
  </section>;
}

function GalacticBand() {
  const stats = [
    { value: "2026", label: "Founded in India" },
    { value: "Human", label: "Team-led communication" },
    { value: "100%", label: "Human-reviewed read-outs" },
    { value: "0", label: "Logins your team must learn" },
  ];
  return (
    <section className="g-galaxy" aria-label="Why businesses choose Atherva Automations">
      <div className="g-galaxy__stars" aria-hidden="true" />
      <div className="g-galaxy__orb g-galaxy__orb--a" aria-hidden="true" />
      <div className="g-galaxy__orb g-galaxy__orb--b" aria-hidden="true" />
      <div className="g-container g-galaxy__inner">
        <Reveal>
          <p className="g-galaxy__eyebrow">From India to everywhere</p>
          <MotionText as="h2" step={40}>A galactic view<br />of your business.</MotionText>
          <p className="g-galaxy__lede">One clear picture built from everything you already collect — then a written read-out that says what it means and what to do next.</p>
        </Reveal>
        <div className="g-galaxy__stats" data-motion="stagger">
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 70}>
              <div className="g-galaxy__stat">
                <strong>{s.value}</strong>
                <span>{s.label}</span>
              </div>
            </Reveal>
          ))}
        </div>
        <div className="g-galaxy__chips">
          {["You own your data", "Every step logged", "Plain English, always"].map((chip) => (
            <span key={chip}><Icon name="check" size={13} />{chip}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

function ContactChannels({ onAsk }: { onAsk: () => void }) {
  const [copied, setCopied] = useState(false);
  const template = MESSAGE_TEMPLATES[0];
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(COMPANY.email);
    } catch {
      /* clipboard unavailable — the address is visible to copy manually */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <section className="g-channels g-container" aria-label="Ways to reach the team">
      <Reveal>
        <MotionText as="h2" step={38}>Talk to a human<br />in one tap.</MotionText>
        <p className="g-channels__intro">No forms that vanish, no sales maze. Pick a channel — the message is already written for you.</p>
      </Reveal>
      <div className="g-channels__grid g-channels__grid--two" data-motion="stagger">
        <Reveal delay={0}>
          <article className="g-channel">
            <span className="g-channel__icon"><Icon name="mail" size={19} /></span>
            <h3>Email us</h3>
            <p className="g-channel__meta">{COMPANY.email} · contact the team</p>
            <p className="g-channel__template">“{template.body}”</p>
            <div className="g-channel__row">
              <a className="button button-primary" href={`mailto:${COMPANY.email}?subject=${encodeURIComponent(template.subject)}&body=${encodeURIComponent(template.body)}`}>Write an email</a>
              <button type="button" className="g-channel__copy" onClick={copyEmail}>{copied ? "Copied" : "Copy address"}</button>
            </div>
          </article>
        </Reveal>
        <Reveal delay={90}>
          <article className="g-channel">
            <span className="g-channel__icon"><Icon name="bot" size={19} /></span>
            <h3>Alyxa, on this site</h3>
            <p className="g-channel__meta">Instant answers · stays in your browser</p>
            <p className="g-channel__template">Ask about our services, delivery times, revisions or privacy terms. Alyxa explains our published policy and points you to a person when needed.</p>
            <button type="button" className="button button-outline" onClick={onAsk}>Ask Alyxa <Icon name="arrow" size={14} /></button>
          </article>
        </Reveal>
      </div>
    </section>
  );
}

export default function Home({ embedded = false }: { embedded?: boolean } = {}) {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  const { openAlyxa } = useOutletContext<{ openAlyxa: () => void }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProject = PROJECT_DEMOS.find((project) => project.id === searchParams.get("demo"));
  const selectProject = (id: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    next.set("demo", id);
    return next;
  }, { replace: true });
  const closeDownload = () => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    next.delete("demo");
    return next;
  }, { replace: true });
  const [period, setPeriod] = useState(0);
  const [downloaded, setDownloaded] = useState(false);
  const [story, setStory] = useState(0);
  const current = BLUEPRINTS[story];
  const exportSample = () => {
    downloadText("atherva-sample-analysis.csv", "Source,Illustrative sample data only\nMonth,Revenue\nJanuary,28400\nFebruary,31200\nMarch,30800\nApril,37600\nMay,42100\nJune,48210", "text/csv;charset=utf-8");
    setDownloaded(true);
  };

  return <>
    <section className="g-hero" aria-labelledby="g-hero-title">
      {!embedded && <div className="g-hero__visual" aria-hidden="true"><img src="/images/sky-garden.svg" width="1200" height="1040" fetchPriority="high" alt="" /><div className="g-hero__art-title">The art<br />of growing.</div></div>}
      <div className="g-container g-hero__inner">
        <RepoActivityCard />
        <div className="g-hero__copy">
          <span className="hero-eyebrow">INTELLIGENCE, MADE PRACTICAL</span>
          <h1 id="g-hero-title"><span className="g-hero__name">Atherva Automations</span><span className="hero-line hero-line--first">Beyond <em>Automation.</em></span><span className="hero-line hero-line--second">Into <em>Intelligent</em> Execution.</span></h1>
          <p>We build AI agents, intelligent automation systems and connected digital solutions that help businesses, startups and individuals simplify complex processes and get more done.</p>
          <div className="hero-ask"><span>Have a question? Ask Alyxa.</span><button type="button" onClick={openAlyxa} aria-label="Open Alyxa assistant"><Icon name="arrow" size={17} /></button></div><div className="g-hero__actions"><button className="button button-primary" type="button" onClick={() => document.getElementById("trial")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>Start 3-7 day free trial <Icon name="arrow" size={14} /></button><button className="button button-outline" type="button" onClick={() => selectProject(PROJECT_DEMOS[0].id)}><Icon name="download" size={15} />Download project demos</button></div>
          <div className="g-hero__project-links" aria-label="Choose a project presentation">{PROJECT_DEMOS.map((project) => <button type="button" key={project.id} onClick={() => selectProject(project.id)}>{project.title}<span>PPTX</span></button>)}</div>
        </div>
      </div>
    </section>

    <section className="g-capabilities" id="capabilities" aria-label="Our services and capabilities">
      <div className="g-container">
        <div className="g-capabilities__heading"><p>What we build. Intelligence that gets to work.</p><Link to="/services">Explore our services <Icon name="arrow" size={15} /></Link></div>
        <div className="g-capabilities__grid">{CAPABILITIES.map((item, index) => <Reveal key={item.title} delay={(index % 2) * 70}><article className="capability-link"><span className="capability-link__cover"><MiniCover variant={index} /></span><div className="capability-link__copy"><span className="capability-link__status">{item.status}</span><h2>{item.title}</h2><p>{item.text}</p><Link to={item.to} className="capability-link__more">Learn more <Icon className="capability-link__arrow" name="arrowUp" size={16} /></Link></div></article></Reveal>)}</div>
      </div>
    </section>

    <div className="capabilities-dots" aria-hidden="true" />

    <section className="g-demos" id="demos" aria-label="Project presentations by the Atherva Automations team">
      <div className="g-container">
        <Reveal>
          <div className="g-demos__head">
            <div>
              <MotionText as="h2" step={34}>Project presentations, built by our team.</MotionText>
              <p>Explore four PowerPoint presentations of our work, hosted on MediaFire.</p>
            </div>
            <span className="g-demos__live"><i />4 project presentations</span>
          </div>
        </Reveal>
        <div className="g-demos__grid">
          {DEMOS.map((demo, i) => {
            const Glyph = ({ className }: { className?: string }) => <Icon name={demo.icon as IconName} className={className} />;
            return (
              <Reveal key={demo.url} delay={(i % 2) * 80}>
                <a className="demo-card" href={demo.url} target="_blank" rel="noopener noreferrer">
                  <div className="demo-card__top">
                    <span className="demo-card__icon"><Glyph className="h-5 w-5" /></span>
                    <span className="demo-card__tag">{demo.tag}</span>
                  </div>
                  <h3>{demo.title}</h3>
                  <p>{demo.desc}</p>
                  <div className="demo-card__foot">
                    <span>{demo.host}</span>
                    <span className="demo-card__open">Open presentation <Icon name="arrowUp" size={12} /></span>
                  </div>
                </a>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>

    <ProductShowcase />

    <AlertiSection />

    <AtlasSection />

    <MarketifySection />

    <ToolsSection />

    <ApproachSection />

    <section className="g-process g-container" id="how-it-works">
      <div className="g-process__row">
        <Reveal className="g-process__visual g-process__visual--question"><QuestionDemo /></Reveal>
        <Reveal className="g-process__copy"><span className="g-stage-label"><Icon name="spark" size={13} />DISCOVER</span><MotionText as="h2" step={36}>Skip the spreadsheet maze.<br />Find your starting point.</MotionText><ul><li><Icon name="sheet" size={17} />Start with the data you already have</li><li><Icon name="target" size={17} />Focus on one question that matters</li><li><Icon name="users" size={17} />A real analyst, not another tool to learn</li></ul><Link to="/services/data-analysis" className="button button-primary">Explore Data Analysis <Icon name="arrow" size={14} /></Link></Reveal>
      </div>

      <div className="g-process__row g-process__row--reverse">
        <Reveal className="g-process__copy"><span className="g-stage-label g-stage-label--orange"><Icon name="chart" size={13} />UNDERSTAND</span><MotionText as="h2" step={36}>A clearer view,<br />in every direction.</MotionText><p>Not just more charts. The right ones, with the story behind them.</p><ul><li><Icon name="chart" size={17} />Explore trends, customers and performance</li><li><Icon name="document" size={17} />Get findings explained in plain English</li><li><Icon name="shield" size={17} />Know the limits as well as the opportunities</li></ul><Link to="/platform" className="button button-orange">See the dashboard <Icon name="arrow" size={14} /></Link></Reveal>
        <Reveal className="g-process__visual g-process__visual--report"><div className="report-period" role="group" aria-label="Sample report period">{["This month", "This quarter"].map((label, index) => <button key={label} aria-pressed={period === index} type="button" onClick={() => setPeriod(index)}>{label}</button>)}</div><ReportPreview period={period} abstract={embedded} /></Reveal>
      </div>

      <div className="g-process__row">
        <Reveal className="g-process__visual g-process__visual--export"><ExportPreview downloaded={downloaded} onDownload={exportSample} /></Reveal>
        <Reveal className="g-process__copy"><span className="g-stage-label g-stage-label--pink"><Icon name="send" size={13} />PUT IT TO WORK</span><MotionText as="h2" step={36}>Useful answers.<br />Wherever you need them.</MotionText><ul><li><Icon name="download" size={17} />A dashboard and read-out you can keep</li><li><Icon name="users" size={17} />A walkthrough for you and your team</li><li><Icon name="document" size={17} />A documented process, not a black box</li></ul><button type="button" className="button button-pink" onClick={exportSample}>{downloaded ? "Download again" : "Try a sample export"}<Icon name={downloaded ? "check" : "download"} size={14} /></button></Reveal>
      </div>
    </section>

    <GalacticBand />

    <section className="g-perspectives">
      <div className="g-perspectives__wordmark" aria-hidden="true">Atherva Automations</div>
      <div className="g-container"><Reveal><MotionText as="h2" step={38}>Every business has a story.<br />Let's understand yours.</MotionText><p className="g-perspectives__intro">Explore an engagement blueprint, not a made-up success story.</p></Reveal>
        <div className="blueprint-slide" key={current.slug} aria-live="polite"><div className="blueprint-slide__cover" aria-hidden="true"><MiniCover variant={story} /></div><div className="blueprint-slide__copy"><span className="g-stage-label">ILLUSTRATIVE BLUEPRINT / {current.sector.toUpperCase()}</span><h3>{current.title}</h3><p>{current.situation}</p><Link to={`/work/${current.slug}`} className="g-text-link">Explore this blueprint <Icon name="arrow" size={15} /></Link></div></div>
        <div className="blueprint-controls"><button type="button" onClick={() => setStory((value) => (value + BLUEPRINTS.length - 1) % BLUEPRINTS.length)} aria-label="Previous business blueprint"><Icon name="left" size={17} /></button><span>{String(story + 1).padStart(2, "0")} / {String(BLUEPRINTS.length).padStart(2, "0")}</span><button type="button" onClick={() => setStory((value) => (value + 1) % BLUEPRINTS.length)} aria-label="Next business blueprint"><Icon name="arrow" size={17} /></button></div>
      </div>
    </section>

    <TrustBand />

    <FreeTrial />

    <ContactChannels onAsk={openAlyxa} />

    <Faq />

    <section className="g-final">
      <div className="g-final__inner"><MotionText as="h2" step={38}>Let’s build<br />something intelligent.</MotionText><p>Bring us the problem. Together, we’ll explore what’s possible.</p><Link to="/contact" className="button button-white">Let's find out <Icon name="arrow" size={15} /></Link><button type="button" className="g-final__alyxa" onClick={openAlyxa}><Icon name="bot" size={17} />Or ask Alyxa where to start</button></div>
    </section>
    {selectedProject && <ProjectDownload key={selectedProject.id} project={selectedProject} onSelect={selectProject} onClose={closeDownload} />}
  </>;
}

const MARKETIFY_AGENTS = [
  ["01", "Marketing manager", "Coordinates tasks, agents and approvals around a shared objective."],
  ["02", "Research & strategy", "Explore the market, audience and competitors, then shape a campaign plan."],
  ["03", "Content creation", "Develop brand-aware posts, newsletters and content calendars."],
  ["04", "Social & email", "Plan approved publishing and newsletters through supported integrations."],
  ["05", "Campaign management", "Bring channels, tasks and schedules together in one workflow."],
  ["06", "Analytics", "Learn from available performance data and suggest improvements."],
];

const showcaseProducts = [
  { name: "Alerti", status: "Live beta", image: "/images/alerti/alerti-mark.png", to: "/alerti", description: "A beta workspace for monitoring changes in accessible public Shopify catalogs. Features and delivery depend on configuration." },
  { name: "Atlas", status: "In development", image: "/images/atlas/atlas-mark.png", to: "/atlas", description: "A preview of a career intelligence experience, currently using sample jobs and local browser storage." },
  { name: "Marketify", status: "In development", image: "/images/marketify-blue-transparent.png", to: "/marketify", description: "Our planned open-source project for coordinating marketing research, strategy and content workflows." },
];

function ProductShowcase() {
  return <section className="product-showcase" aria-labelledby="product-showcase-title">
    <div className="product-showcase__inner">
      <div className="product-showcase__heading"><span>BUILT BY ATHERVA</span><h2 id="product-showcase-title">Ideas in motion.<br /><em>Products with purpose.</em></h2><p>Meet the products we’re building to make complex work feel a little clearer.</p></div>
      <div className="product-showcase__motion" aria-hidden="true"><div className="product-showcase__track">
        {[0, 1].map(copy => <div className="product-showcase__line" key={copy}>{showcaseProducts.map(product => <div className="product-showcase__logo" key={product.name}><img src={product.image} alt="" /><span>{product.name}</span><i>✳</i></div>)}</div>)}
      </div></div>
      <div className="product-showcase__details">{showcaseProducts.map(product => <article key={product.name}>
        <div className="product-showcase__detail-top"><img src={product.image} alt="" /><span className={product.status === "Live beta" ? "is-live" : ""}>{product.status}</span></div>
        <h3>{product.name}</h3><p>{product.description}</p><Link to={product.to}>Explore {product.name} <Icon name="arrow" size={14} /></Link>
      </article>)}</div>
    </div>
  </section>;
}

export function MarketifySection() {
  return <section className="marketify-story" id="marketify" aria-labelledby="marketify-story-title">
    <div className="marketify-story__inner">
      <div className="marketify-story__hero">
        <div><span className="marketify-story__eyebrow"><i /> PLANNED OPEN-SOURCE PROJECT · IN DEVELOPMENT</span><h2 id="marketify-story-title">Meet Marketify<span>.</span><br />Marketing, working together.</h2><p>Marketify is Atherva Automations’ vision for an open-source, multi-agent AI marketing platform. The goal: bring research, strategy, content, campaigns and insights into one coordinated workflow.</p><button type="button" onClick={() => window.dispatchEvent(new Event("marketify:open"))}>Help shape Marketify <Icon name="arrow" size={16} /></button> <Link className="product-detail-link" to="/marketify">Marketify details <Icon name="arrow" size={14} /></Link></div>
        <div className="marketify-story__mark"><img src="/images/marketify-blue-transparent.png" alt="Marketify M logo" /><span>MARKETIFY<br /><small>BY ATHERVA AUTOMATIONS</small></span></div>
      </div>
      <div className="marketify-story__intro"><span>THE IDEA</span><h3>Less busywork.<br />More room for big ideas.</h3><p>Share your brand, audience, goals and voice. Marketify is being designed to coordinate specialized agents around the repetitive work of digital marketing—with people reviewing and approving content before execution.</p></div>
      <div className="marketify-story__agents">{MARKETIFY_AGENTS.map(([number, title, text]) => <article key={number}><span>{number}</span><h4>{title}</h4><p>{text}</p></article>)}</div>
      <div className="marketify-story__workflow"><div><span>THE PLANNED WORKFLOW</span><h3>From a brief to better decisions.</h3><p>Start with a goal. Research and plan, create content, review and approve, then execute through connected tools and learn from real results.</p></div><div className="marketify-story__steps" aria-label="Planned workflow">{["Brief", "Research", "Strategy", "Create", "Approve", "Execute", "Learn"].map((step, i) => <span key={step}><small>{String(i + 1).padStart(2, "0")}</small>{step}</span>)}</div></div>
      <div className="marketify-story__details"><div><span>WHAT IT'S FOR</span><h3>Built for marketing operations.</h3><p>The vision includes brand profiles, content calendars, campaign coordination and performance reporting, with a modular, customizable open-source approach.</p></div><div><span>IMPORTANT BOUNDARIES</span><h3>Human judgment stays in the loop.</h3><p>Marketify is not intended as a CRM, lead-generation or mass-email tool. Publishing and analytics depend on platform permissions and integrations; emails are for opted-in audiences.</p></div><div><span>THE ROAD AHEAD</span><h3>Designed to grow openly.</h3><p>The proposed stack includes Python, FastAPI and PostgreSQL, with agent tools, retrieval and additional integrations planned as needed. Features, supported platforms and timelines are not yet guaranteed.</p></div></div>
      <p className="marketify-story__note">Marketify is in development. Agent workflows, integrations and dashboard capabilities described here are plans, not claims of a currently available product.</p>
    </div>
  </section>;
}


const BRAND_TOOLS = [
  { name: "Google Sheets", logo: siGooglesheets }, { name: "Square", logo: siSquare },
  { name: "Calendly", logo: siCalendly }, { name: "Gmail", logo: siGmail },
  { name: "Meta Ads", logo: siMeta }, { name: "QuickBooks", logo: siQuickbooks },
  { name: "n8n", logo: siN8n }, { name: "Zapier", logo: siZapier }, { name: "Make", logo: siMake },
  { name: "Notion", logo: siNotion }, { name: "Shopify", logo: siShopify }, { name: "PostgreSQL", logo: siPostgresql },
  { name: "Python", logo: siPython }, { name: "GitHub", logo: siGithub }, { name: "Airtable", logo: siAirtable },
  { name: "Zoom", logo: siZoom }, { name: "HubSpot", logo: siHubspot },
];
function ToolsSection() {
  const [moving, setMoving] = useState(true);
  return <section className="tool-wall" aria-labelledby="tool-wall-title"><div className="g-container">
    <div className="tool-wall__head"><div><span>THE TOOLS BEHIND THE WORK</span><h2 id="tool-wall-title">Tools we work with,<br />built around your workflow.</h2></div><p>We design around your workflow, choosing the right tools and integrations for the work. Availability and access depend on your project and each platform.</p></div>
    <div className="tool-marquee" data-moving={moving ? "true" : "false"} aria-label="Tools we work with">
      <div className="tool-marquee__track">{[0, 1].map(copy => <div className="tool-marquee__line" key={copy} aria-hidden={copy === 1 ? true : undefined}>{BRAND_TOOLS.map(({name, logo}) => <div className="tool-marquee__item" key={name}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ color: `#${logo.hex}` }}><path d={logo.path} /></svg><span>{name}</span></div>)}</div>)}</div>
    </div>
    <button type="button" className="tool-marquee__control" onClick={() => setMoving(value => !value)} aria-label={moving ? "Pause tools motion" : "Play tools motion"}>{moving ? "Pause motion" : "Play motion"}</button>
    <div className="tool-wall__footer"><p>Examples of technologies we can work with; availability depends on project requirements and access. No partnership or endorsement is implied.</p><span>Agentic AI · FAISS · Code agents · Multi-agent systems</span></div>
  </div></section>;
}
const ALERTI_FEATURES: {title: string; text: string; icon: IconName}[] = [
  { title: "Price monitoring", text: "Spot product price increases and decreases.", icon: "chart" },
  { title: "New product detection", text: "Identify newly discovered products in monitored catalogs.", icon: "plus" },
  { title: "Stock monitoring", text: "Detect out-of-stock and back-in-stock changes.", icon: "box" },
  { title: "Competitor tracking", text: "Monitor publicly accessible Shopify product catalogs.", icon: "search" },
  { title: "Telegram alerts", text: "Receive notifications about detected changes.", icon: "send" },
  { title: "Change summaries", text: "Review concise product and pricing updates.", icon: "document" },
  { title: "Scheduled monitoring", text: "Run monitoring at configured intervals.", icon: "clock" },
];
export function AlertiSection() {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [headingVisible, setHeadingVisible] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setHeadingVisible(true); observer.disconnect(); }
    }, { threshold: 0.1 });
    if (heading.current) observer.observe(heading.current);
    return () => observer.disconnect();
  }, []);
  return <section className="alerti" id="alerti" aria-labelledby="alerti-title"><div className="g-container">
    <div className="alerti__head"><div><span className="alerti__eyebrow"><i /> OUR FIRST PRODUCT · LIVE BETA</span><h2 id="alerti-title" ref={heading} className={headingVisible ? "alerti-heading--animate" : ""}><span className="alerti-heading__first">Meet Alerti</span><em className="alerti-heading__second">Intelligence.</em></h2><p className="alerti__sub">Our first product is live in beta.</p><p>Alerti helps businesses monitor changes across accessible public Shopify product catalogs—without manually checking competitor stores.</p><div className="alerti__actions"><Link className="alerti__contact" to="/alerti">Product details <Icon name="arrow" size={15} /></Link><button type="button" className="alerti__cta" onClick={() => dialog.current?.showModal()}>Explore Alerti <Icon name="arrow" size={15} /></button><Link to="/contact" className="alerti__contact">Ask about Alerti <Icon name="arrow" size={15} /></Link></div></div><div className="alerti__visual" aria-hidden="true"><div className="alerti__orb"><img src="/images/alerti-clock-transparent.png" alt="" /></div><span>PRODUCT INTELLIGENCE</span><strong>Stay informed.<br />Stay focused.</strong><small>Designed for useful change alerts.</small></div></div>
    <div className="alerti__section-head"><div><span>THE BETA</span><h3>What Alerti helps you do.</h3></div><p>Alerti is live in beta. Features and delivery depend on your workspace configuration and public storefront access.</p></div>
    <div className="alerti__grid">{ALERTI_FEATURES.map((f,i) => <article className="alerti-feature" key={f.title}><div className="alerti-feature__top"><span><Icon name={f.icon} size={19} /></span><small>{String(i+1).padStart(2,"0")}</small></div><h4>{f.title}</h4><p>{f.text}</p></article>)}</div>
    <p className="alerti__note">Alerti Intelligence is the first step toward a broader ecosystem of intelligent business and competitive intelligence tools. The beta workspace is available to explore.</p>
    <dialog ref={dialog} className="alerti-popup" aria-labelledby="alerti-popup-title" onClick={(event) => { if (event.target !== event.currentTarget) return; const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current?.close(); }}>
      <button type="button" className="alerti-popup__close" aria-label="Close Alerti popup" onClick={() => dialog.current?.close()}><Icon name="close" size={19} /></button>
      <img src="/images/alerti-clock-transparent.png" alt="" className="alerti-popup__logo" />
      <span className="alerti-popup__eyebrow">OUR FIRST PRODUCT · LIVE BETA</span>
      <h2 id="alerti-popup-title">Meet Alerti Intelligence.</h2>
      <p>Alerti is live in beta to help you monitor changes in publicly accessible Shopify product catalogs.</p>
      <ul><li>Price, product and stock monitoring</li><li>Scheduled checks and concise summaries, where configured</li><li>Planned Telegram alerts</li></ul>
      <p className="alerti-popup__note">Beta features and delivery depend on configuration and availability.</p>
      <Link to="/contact" className="alerti__cta" onClick={() => dialog.current?.close()}>Ask about Alerti <Icon name="arrow" size={15} /></Link>
    </dialog>
  </div></section>;
}
const APPROACH = [["Discover", "Understand the problem and identify opportunities."], ["Design", "Plan a practical and scalable solution."], ["Build", "Develop intelligent systems and automation workflows."], ["Integrate", "Connect tools, platforms, APIs and business processes."], ["Test & Validate", "Evaluate reliability, performance and real-world usefulness."], ["Improve", "Maintain, refine and evolve the solution."]];
function ApproachSection() {
  return <section className="execution" aria-labelledby="execution-title"><div className="g-container">
    <div className="execution__intro"><div><span>FROM IDEAS TO INTELLIGENT SYSTEMS</span><h2 id="execution-title">Built for real-world work.</h2></div><p>Every business has processes that can work better. We design practical solutions around real needs—going beyond isolated chatbots and automations to connected systems that use tools and perform useful work with appropriate controls.</p></div>
    <div className="execution__heading"><span>OUR APPROACH</span><h3>Thoughtful from start to finish.</h3></div>
    <div className="execution__grid">{APPROACH.map(([title,text],i) => <article className="approach-step" key={title}><span>{String(i+1).padStart(2,"0")}</span><h4>{title}</h4><p>{text}</p></article>)}</div>
    <div className="execution__end"><div><span>WHO WE BUILD FOR</span><h3>Technology made practical.</h3><p>We work with businesses, startups, entrepreneurs and individuals to turn complex ideas into useful solutions.</p></div><div><span>BUILDING BEYOND SERVICES</span><h3>Products with a purpose.</h3><p>Alongside project work, we aim to build useful products, reusable systems and intelligent tools. Alerti is our first step in that direction.</p></div></div>
  </div></section>;
}
