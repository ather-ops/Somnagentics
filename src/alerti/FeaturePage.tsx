import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ALERTI_TOPICS } from "./topics";
import Wordmark from "./Wordmark";
import { Icon } from "../components/Icon";
import FeatureIllustration from "./FeatureIllustration";
import { useScrollMotion } from "../components/Motion";

/*
 * The seven feature pages, in the portfolio's card language: warm paper,
 * near-black ink, a serif italic accent, a small numeric index and a row of
 * gradient-art cards. Each topic still owns its own copy — nothing here
 * invents capability Alerti does not have.
 */

/* every title carries one italic accent word, exactly as the portfolio's do */
const TITLE: Record<string, [string, string]> = {
  stores: ["A closer view of", "storefronts."],
  products: ["Products, in", "perspective."],
  prices: ["See how prices", "move."],
  stock: ["Know when availability", "changes."],
  insights: ["More context,", "less noise."],
  alerts: ["The update, when it", "matters."],
  schedules: ["Checks that fit", "your rhythm."],
};

export default function FeaturePage() {
  const { slug } = useParams();
  useScrollMotion([slug]);
  const index = ALERTI_TOPICS.findIndex((topic) => topic.slug === slug);
  const topic = index >= 0 ? ALERTI_TOPICS[index] : undefined;
  useEffect(() => { window.scrollTo({ top: 0, behavior: "auto" }); }, [slug]);

  if (!topic) {
    return (
      <main className="alerti-topic-notfound">
        <h1>Page not found.</h1>
        <Link to="/alerti">Return to <Wordmark round={false} /></Link>
      </main>
    );
  }

  const next = ALERTI_TOPICS[(index + 1) % ALERTI_TOPICS.length];
  const [line1, line2] = TITLE[topic.slug] ?? [topic.title, ""];

  return (
    <div className="alerti-topic-page">
      <header className="alerti-topic-nav">
        <Link className="alerti-topic-brand" to="/alerti"><img className="al-logo-mark" src="/images/alerti/alerti-mark.png" alt="" /><span><Wordmark round={false} /><small>BY ATHERVA</small></span></Link>
        <nav aria-label="Alerti navigation">
          <Link to="/alerti#alerti-features">Features</Link>
          <Link to="/alerti/app">Workspace</Link>
        </nav>
        <Link className="alerti-topic-back" to="/">Atherva ↗</Link>
      </header>

      <main>
        {/* ── hero: index, editorial title, lead, actions ───────────── */}
        <section className="alerti-topic-hero">
          <div className="alerti-topic-hero__copy" data-motion="rise">
            <Link to="/alerti#alerti-features" className="alerti-topic-crumb">← ALL FEATURES</Link>
            <p className="alerti-topic-index">
              <span>{String(index + 1).padStart(2, "0")}</span>
              {topic.label} · planned
            </p>
            <h1>
              {line1}{" "}
              <em>{line2}</em>
            </h1>
            <p className="alerti-topic-lead">{topic.summary}</p>
            <div className="alerti-topic-actions">
              <Link to="/alerti/app" className="alerti-topic-button">
                Explore the preview
                <span className="alerti-topic-go" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M12 5l7 7-7 7" /></svg>
                </span>
              </Link>
            </div>
            <p className="alerti-topic-disclaimer">In development · functionality and access depend on workspace configuration.</p>
          </div>

          <FeatureIllustration slug={topic.slug} />
        </section>

        {/* ── the seven features as gradient-art cards ──────────────── */}
        <section className="alerti-topic-board" aria-labelledby="alerti-topic-board-title">
          <div className="alerti-topic-board__head" data-motion="rise">
            <div>
              <span className="alerti-topic-kicker">The Alerti vision · 7 planned features</span>
              <h2 id="alerti-topic-board-title">One product.<br /><em>Every angle.</em></h2>
            </div>
            <p>Seven planned capabilities, each with its own page: what it is, how it is intended to work and what is not connected yet.</p>
          </div>
          <div className="alerti-topic-grid al-feature-grid">
            {ALERTI_TOPICS.map((item, i) => (
              <Link to={`/alerti/features/${item.slug}`} key={item.slug} className={`al-feature-tile al-feature-tile--${i % 4}${item.slug === topic.slug ? " is-current" : ""}`} aria-current={item.slug === topic.slug ? "page" : undefined}>
                <div className="al-feature-tile__top"><span><Icon name={item.icon} size={20} /></span><small>{String(i + 1).padStart(2, "0")} / 07</small></div>
                <div className="al-feature-tile__copy"><p>{item.label}</p><h3>{TITLE[item.slug]?.[0]} <em>{TITLE[item.slug]?.[1]}</em></h3><span>{item.summary}</span></div>
                <div className="al-feature-tile__preview" aria-hidden="true"><i /><span><b>{item.label}</b><small>Illustrative preview</small></span><em>↗</em></div>
                <div className="al-feature-tile__foot"><span>Explore feature</span><b aria-hidden="true">↗</b></div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── the idea ─────────────────────────────────────────────── */}
        <section className="alerti-topic-detail" data-motion="rise">
          <div>
            <span className="alerti-topic-kicker">The idea</span>
            <h2>A little more clarity,<br /><em>by design.</em></h2>
          </div>
          <div>
            <p>{topic.detail}</p>
            <div className="alerti-topic-note">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.6v.6" /></svg>
              <span>Product capabilities, availability and timelines are not yet guaranteed.</span>
            </div>
          </div>
        </section>

        {/* ── how it is meant to work ──────────────────────────────── */}
        <section className="alerti-topic-steps" data-motion="rise">
          <div>
            <span className="alerti-topic-kicker">Looking ahead</span>
            <h2>How it’s intended to work.</h2>
            <p>These steps describe the planned experience, not functionality available today.</p>
          </div>
          <ol>
            {topic.steps.map((step, i) => (
              <li key={step}><span>{String(i + 1).padStart(2, "0")}</span><p>{step}</p></li>
            ))}
          </ol>
        </section>

        {/* ── honesty ──────────────────────────────────────────────── */}
        <section className="alerti-topic-trust" aria-labelledby="alerti-topic-trust-title" data-motion="rise">
          <div>
            <span className="alerti-topic-kicker">Open about the details</span>
            <h2>A clear picture of<br /><em>where things stand.</em></h2>
            <p>Alerti is in development. This page describes an intended experience. Availability and functionality depend on setup and configuration.</p>
          </div>
          <div className="alerti-topic-trust__cards">
            <article>
              <span className="alerti-topic-trust__num">01</span>
              <h3>Public information</h3>
              <p>The intended scope is publicly accessible Shopify product information. What is available will depend on each store.</p>
            </article>
            <article>
              <span className="alerti-topic-trust__num">02</span>
              <h3>Preview, not live data</h3>
              <p>These illustrations use example content, not live data. Workspace capabilities depend on setup and configuration.</p>
            </article>
            <article>
              <span className="alerti-topic-trust__num">03</span>
              <h3>Questions for a person?</h3>
              <p>Availability and implementation details are still being developed. Ask the Atherva team if you need clarification.</p>
              <Link to="/contact" className="alerti-topic-trust__link">Contact the team ↗</Link>
            </article>
          </div>
        </section>

        {/* ── next feature ─────────────────────────────────────────── */}
        <section className="alerti-topic-next" data-motion="rise">
          <div>
            <span className="alerti-topic-kicker">Keep exploring</span>
            <h2>{next.label}.</h2>
            <p>Explore another part of the Alerti vision.</p>
          </div>
          <Link to={`/alerti/features/${next.slug}`}>
            Next feature
            <span className="alerti-topic-go" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M12 5l7 7-7 7" /></svg>
            </span>
          </Link>
        </section>
      </main>

      <footer className="alerti-topic-footer">
        <Link to="/alerti">alerti <span>by Atherva</span></Link>
        <div>
          <Link to="/alerti/app/stores">Competitors</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/">Atherva ↗</Link>
        </div>
      </footer>
    </div>
  );
}
