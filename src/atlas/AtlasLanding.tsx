import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import AtlasMotion from "./AtlasMotion";
import { AtlasMark, FIGURES, Figure, Sparkle } from "./art";
import { FAQ, FEATURES, SAMPLE_JOBS, SOURCES, STEPS, clock, countdown, nextDigest } from "./data";

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

function Brand() {
  return <Link to="/rolevity" className="at-brand" aria-label="Rolevity home"><AtlasMark /><span>rolevity</span></Link>;
}

/* ---- mockups: HTML and CSS only, built from sample data ---- */

function DigestMock() {
  const now = useNow();
  const next = nextDigest(now);
  const cols = [
    { time: "06:00", state: "Delivered", jobs: [SAMPLE_JOBS[0], SAMPLE_JOBS[1]] },
    { time: "12:00", state: "Delivered", jobs: [SAMPLE_JOBS[2], SAMPLE_JOBS[3]] },
    { time: "18:00", state: "Scheduled", jobs: [SAMPLE_JOBS[4]] },
  ];
  const parts: [string, number, number][] = [["Skills", 30, 35], ["Experience", 20, 20], ["Role", 17, 20], ["Location", 15, 15], ["Job type", 10, 10]];
  return (
    <div className="at-window" role="img" aria-label="Illustration of an Rolevity digest timeline with sample jobs and a match breakdown">
      <div className="at-window__bar">
        <b>Digest timeline</b><span>Sample data</span>
        <span className="at-window__chip">Every 6 hours</span>
        <span className="at-window__chip">Threshold 80 percent</span>
        <span className="at-window__next">Next digest {clock(next)} in {countdown(next, now)}</span>
      </div>
      <div className="at-window__body">
        <div className="at-window__cols">
          {cols.map(c => (
            <div key={c.time} className="at-col">
              <div className="at-col__head"><b>{c.time}</b><span className={c.state === "Delivered" ? "is-done" : ""}>{c.state}</span></div>
              {c.jobs.map(j => (
                <div key={j.id} className={`at-jobcard at-jobcard--${j.verification === "Example only" ? "ok" : "review"}`}>
                  <span className="at-tag">{j.score} percent</span>
                  <strong>{j.title}</strong>
                  <small>{j.company}, {j.location}</small>
                  <em>{j.verification}</em>
                </div>
              ))}
              {c.time === "18:00" && <div className="at-jobcard at-jobcard--idea"><span className="at-tag at-tag--idea">Next</span><strong>New matches land here</strong></div>}
            </div>
          ))}
        </div>
        <aside className="at-window__side">
          <b>Match breakdown</b>
          <small>AI Engineer Intern, 92 percent</small>
          {parts.map(([label, got, max]) => (
            <div key={label} className="at-bar"><span>{label}</span><i><u style={{ width: `${(got / max) * 100}%` }} /></i><em>{got}/{max}</em></div>
          ))}
        </aside>
      </div>
    </div>
  );
}

function MatchMock() {
  const j = SAMPLE_JOBS[1];
  return (
    <div className="at-panelcard" role="img" aria-label="Illustration of a match explanation for a sample job">
      <div className="at-panelcard__top"><b>Match explanation</b><span>Sample data</span></div>
      <h4>{j.title}</h4>
      <small>{j.company}, {j.location}</small>
      <div className="at-score"><strong>{j.score}</strong><span>percent<br />Strong match</span></div>
      <p className="at-label">Matching</p>
      <div className="at-pills">{j.matching.map(m => <span key={m} className="at-pill at-pill--good">{m}</span>)}</div>
      <p className="at-label">Possible gaps</p>
      <div className="at-pills">{j.gaps.map(m => <span key={m} className="at-pill at-pill--gap">{m}</span>)}</div>
      <p className="at-why">{j.why}</p>
    </div>
  );
}

function AgentMock() {
  return (
    <div className="at-chatmock" role="img" aria-label="Illustration of the Rolevity setup agent chat">
      <div className="at-chatmock__bar"><AtlasMark size={18} /><b>Rolevity agent</b><span>Setup</span></div>
      <div className="at-bubble at-bubble--agent">Which roles are you targeting?</div>
      <div className="at-bubble at-bubble--user">AI Engineer, Data Analyst</div>
      <div className="at-bubble at-bubble--agent">Which cities? You can include Remote.</div>
      <div className="at-bubble at-bubble--user">Bengaluru, Remote</div>
      <div className="at-bubble at-bubble--agent">Here is your profile. Nothing is saved until you confirm.</div>
      <div className="at-chatmock__confirm"><span>Confirm and activate</span></div>
    </div>
  );
}

function FeatureMini({ index }: { index: number }) {
  if (index === 0) return (
    <div className="at-mini">
      <b>Sources read on each run</b>
      {SOURCES.slice(0, 4).map((s, i) => <div key={s} className="at-mini__row"><span>{s}</span><em>{[14, 9, 22, 6][i]} boards</em></div>)}
      <small>Sample figures</small>
    </div>
  );
  if (index === 1) return (
    <div className="at-mini">
      <b>Verification states</b>
      {["Source confirmed", "Needs review", "Suspicious, removed", "Duplicate, merged"].map((s, i) => <div key={s} className="at-mini__row"><span>{s}</span><i className={`at-dot at-dot--${["ok", "warn", "bad", "ok"][i]}`} /></div>)}
      <small>Illustrative labels</small>
    </div>
  );
  if (index === 2) return (
    <div className="at-mini">
      <b>Backend Engineer, Entry Level</b>
      <div className="at-bar at-bar--big"><span>Score</span><i><u style={{ width: "84%" }} /></i><em>84</em></div>
      <div className="at-mini__row"><span>Matching</span><em>Python, FastAPI</em></div>
      <div className="at-mini__row"><span>Gaps</span><em>Kafka</em></div>
      <small>Sample match</small>
    </div>
  );
  return (
    <div className="at-mini">
      <b>Rolevity digest, 06:00</b>
      {SAMPLE_JOBS.slice(0, 3).map(j => <div key={j.id} className="at-mini__row"><span>{j.title}</span><em>{j.score}</em></div>)}
      <span className="at-mini__btn" aria-hidden="true">Open digest</span>
      <small>Sample email · illustration only</small>
    </div>
  );
}

const DREAM_COMPANIES = [
  { name: "Amazon", logo: "amazon", url: "https://www.amazon.jobs/" },
  { name: "Google", logo: "google", url: "https://www.google.com/about/careers/applications/" },
  { name: "Meta", logo: "meta", url: "https://www.metacareers.com/" },
  { name: "Microsoft", logo: "microsoft", url: "https://careers.microsoft.com/" },
  { name: "Accenture", logo: "accenture", url: "https://www.accenture.com/careers" },
  { name: "Deloitte", logo: "deloitte", url: "https://www.deloitte.com/global/en/careers.html" },
  { name: "Apple", logo: "apple", url: "https://jobs.apple.com/" },
  { name: "Intel", logo: "intel", url: "https://jobs.intel.com/" },
  { name: "Samsung", logo: "samsung", url: "https://www.samsung.com/us/careers/" },
  { name: "Cisco", logo: "cisco", url: "https://jobs.cisco.com/" },
  { name: "NVIDIA", logo: "nvidia", url: "https://www.nvidia.com/en-us/about-nvidia/careers/" },
  { name: "Netflix", logo: "netflix", url: "https://jobs.netflix.com/" },
  { name: "Spotify", logo: "spotify", url: "https://www.lifeatspotify.com/jobs" },
  { name: "Uber", logo: "uber", url: "https://www.uber.com/global/en/careers/" },
  { name: "Airbnb", logo: "airbnb", url: "https://careers.airbnb.com/" },
  { name: "PayPal", logo: "paypal", url: "https://careers.pypl.com/" },
  { name: "Stripe", logo: "stripe", url: "https://stripe.com/jobs" },
  { name: "Dell", logo: "dell", url: "https://jobs.dell.com/" },
  { name: "SAP", logo: "sap", url: "https://jobs.sap.com/" },
];

function DreamCompanies() {
  const [moving, setMoving] = useState(true);
  return <section className="atlas-dream" aria-labelledby="atlas-dream-title">
    <div className="atlas-dream__copy">
      <span className="at-chip at-chip--yellow">#DreamCompanies</span>
      <h2 id="atlas-dream-title">Your dream company.<br />Your next opportunity.</h2>
      <p>Rolevity is being designed to help you discover openings from companies you care about and keep you informed when a fitting opportunity appears.</p>
      <span className="atlas-dream__status"><i /> COMPANY NOTIFICATIONS · PLANNED</span>
    </div>
    <div className="atlas-dream__ticker" data-moving={moving ? "true" : "false"} aria-label="Explore example company career sites">
      <div className="atlas-dream__track">
        {[0, 1].map(copy => <div className="atlas-dream__line" key={copy} aria-hidden={copy === 1 ? true : undefined}>
          {DREAM_COMPANIES.map(company => <a className="atlas-dream__company" key={company.name} href={company.url} target="_blank" rel="noopener noreferrer" tabIndex={copy === 1 ? -1 : undefined} aria-label={`${company.name} careers (opens in a new tab)`}>
            <img className={company.logo === "deloitte" ? "atlas-dream__wordmark" : "atlas-dream__icon"} src={`/images/atlas/companies/${company.logo}.svg`} alt="" loading="lazy" />
            {company.logo !== "deloitte" && <span>{company.name}</span>}
          </a>)}
        </div>)}
      </div>
    </div>
    <button type="button" className="atlas-dream__motion-control" onClick={() => setMoving(value => !value)} aria-label={moving ? "Pause company logos" : "Play company logos"}>{moving ? "Pause motion" : "Play motion"}</button>
    <p className="atlas-dream__disclaimer">Career links are examples, not partnerships. Rolevity notifications aren’t active yet.</p>
  </section>;
}

export default function AtlasLanding() {
  const [open, setOpen] = useState<number | null>(0);
  useEffect(() => { document.title = "Rolevity | Somnagentics"; window.scrollTo({ top: 0, behavior: "auto" }); }, []);

  return (
    <div className="atlas-page">
      <AtlasMotion />
      <div className="at-banner"><span><b>Frontend preview.</b> Sample data only. The Rolevity backend connects next, so no job search or email is running yet.</span><Link to="/">Somnagentics</Link></div>

      <header className="at-nav">
        <Brand />
        <nav className="at-nav__links" aria-label="Rolevity">
          <a href="#at-features">Features</a>
          <a href="#at-agent">Setup agent</a>
          <a href="#at-how">How it works</a>
          <a href="#at-faq">FAQ</a>
        </nav>
        <div className="at-nav__actions">
          <Link className="at-link" to="/rolevity/app">Workspace</Link>
          <Link className="at-btn at-btn--line" to="/rolevity/app/agent">Set up with the agent</Link>
        </div>
      </header>

      <section className="at-hero">
        <div className="at-fig at-fig--a">{<Figure {...FIGURES[0]} size={132} />}</div>
        <div className="at-fig at-fig--b">{<Figure {...FIGURES[1]} size={140} />}</div>
        <div className="at-fig at-fig--c">{<Figure {...FIGURES[2]} size={140} />}</div>
        <div className="at-fig at-fig--d">{<Figure {...FIGURES[3]} size={128} />}</div>
        <h1>Discover Jobs That Fit<br />with <span className="at-hl">#Automated</span><br />Career Intelligence</h1>
        <p>Rolevity is being designed to find openings, check links, score matches and email digests every 6 hours. This preview uses sample data only.</p>
        <div className="at-hero__actions">
          <Link to="/rolevity/app/agent" className="at-btn at-btn--dark">Set up with the agent</Link>
          <Link to="/rolevity/app" className="at-btn at-btn--line">Preview the workspace</Link>
        </div>
        <DigestMock />
      </section>

      <section className="at-split" id="at-features">
        <div className="at-split__copy">
          <span className="at-chip at-chip--purple">#Matching</span>
          <h2>Know why a job fits, or why it does not</h2>
          <p>Hard filters for job type, location and seniority run first. Then a weighted score covers skills, experience, role and location. A language model only writes the explanation, never the score.</p>
          <Link to="/rolevity/app/matches" className="at-btn at-btn--line">See sample matches</Link>
        </div>
        <div className="at-split__panel at-split__panel--purple"><MatchMock /></div>
      </section>

      <section className="at-sources" aria-label="Sources Rolevity is designed to read">
        <span>Designed to read</span>
        {SOURCES.map(s => <b key={s}>{s}</b>)}
      </section>

      <DreamCompanies />

      <section className="at-solutions">
        <div className="at-solutions__head">
          <span className="at-chip at-chip--yellow">#Pipeline</span>
          <h2>Explore what Rolevity does</h2>
          <p>Four planned steps, one clearer path to opportunities. Explore the sample workflow below.</p>
        </div>
        {FEATURES.map((f, i) => (
          <article key={f.tag} className={`atlas-feature-card atlas-feature-card--${f.tone}`}><div className="atlas-feature-card__number" aria-hidden="true">0{i + 1}</div>
            <div className="atlas-feature-card__copy">
              <span className="atlas-feature-card__icon"><Icon name={(["search", "shield", "target", "mail"] as const)[i]} size={18} /></span>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
              <span className="atlas-feature-card__tag">{f.tag}</span>
            </div>
            <div className="atlas-feature-card__visual"><FeatureMini index={i} /></div>
          </article>
        ))}
      </section>

      <section className="at-split at-split--flip" id="at-agent">
        <div className="at-split__panel at-split__panel--blue"><AgentMock /></div>
        <div className="at-split__copy">
          <span className="at-chip at-chip--blue">#Agent</span>
          <h2>Tell the agent. It sets up the rest</h2>
          <p>Explore a guided setup using sample details. In this preview, resumes are not uploaded or read, and the profile is stored only in this browser.</p>
          <Link to="/rolevity/app/agent" className="at-btn at-btn--dark">Try the setup agent</Link>
        </div>
      </section>

      <section className="at-how" id="at-how">
        <span className="at-chip at-chip--pink">#Workflow</span>
        <h2>From resume to inbox in four steps</h2>
        <ol>
          {STEPS.map((s, i) => (
            <li key={s.title}><span>{String(i + 1).padStart(2, "0")}</span><div><h3>{s.title}</h3><p>{s.body}</p></div></li>
          ))}
        </ol>
      </section>

      <section className="at-bounds">
        <div className="at-bounds__head"><span className="at-chip at-chip--green">#Boundaries</span><h2>Built to be honest with you</h2></div>
        <div className="at-bounds__grid">
          {[
            ["No applications sent for you", "Rolevity discovers and explains. You apply yourself, on the employer's own site."],
            ["Scores are estimates", "A match is an automated estimate with its reasons shown. It is not a promise of eligibility."],
            ["Email is opt-in", "Digests are sent only to people who set them up, with an unsubscribe link and a way to delete data."],
          ].map(([t, b]) => <article key={t}><Sparkle className="at-bounds__spark" /><h3>{t}</h3><p>{b}</p></article>)}
        </div>
      </section>

      <section className="at-faq" id="at-faq">
        <h2>Questions, answered plainly</h2>
        <div className="at-faq__list">
          {FAQ.map((item, i) => (
            <div key={item.q} className={`at-faq__item ${open === i ? "is-open" : ""}`}>
              <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                <span>{item.q}</span><i aria-hidden="true"><Icon name={open === i ? "close" : "plus"} size={14} /></i>
              </button>
              {open === i && <p>{item.a}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="at-cta">
        <div className="at-cta__figs" aria-hidden="true"><Figure {...FIGURES[2]} size={96} /><Figure {...FIGURES[0]} size={96} /><Figure {...FIGURES[3]} size={96} /></div>
        <h2>Let your next opportunity <span className="at-hl">#Find You</span></h2>
        <p>Start with the setup agent. It takes a few minutes and you review everything before it is saved.</p>
        <div className="at-hero__actions">
          <Link to="/rolevity/app/agent" className="at-btn at-btn--dark">Set up with the agent</Link>
          <Link to="/contact" className="at-btn at-btn--line">Ask about Rolevity</Link>
        </div>
      </section>

      <footer className="at-footer">
        <div><Brand /><p>Rolevity is a product preview by Somnagentics. Sample jobs and companies are fictional. Illustrations are original and decorative.</p></div>
        <nav aria-label="Rolevity footer">
          <strong>Product</strong>
          <a href="#at-features">Features</a>
          <Link to="/rolevity/app">Workspace</Link>
          <Link to="/rolevity/app/agent">Setup agent</Link>
        </nav>
        <nav aria-label="Company footer">
          <strong>Company</strong>
          <Link to="/">Somnagentics</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/privacy">Privacy</Link>
        </nav>
        <span className="at-footer__legal">&copy; {new Date().getFullYear()} Somnagentics. Frontend preview, not yet live.</span>
      </footer>
    </div>
  );
}
