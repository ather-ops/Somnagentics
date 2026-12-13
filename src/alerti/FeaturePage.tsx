import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ALERTI_TOPICS } from "./topics";
import MotionText from "../components/MotionText";
import Wordmark from "./Wordmark";
import { useScrollMotion } from "../components/Motion";

/*
 * The seven feature pages, in the portfolio's card language: warm paper,
 * near-black ink, a serif italic accent, a small numeric index and a row of
 * gradient-art cards. Each topic still owns its own copy — nothing here
 * invents capability Alerti does not have.
 */

const PHOTOS: Record<string, { src: string; alt: string; credit: string; source: string }> = {
  stores: { src: "/images/alerti/packing-orders.jpg", alt: "Two people packing an online order in a small business workspace", credit: "Kampus Production", source: "https://www.pexels.com/photo/couple-packing-products-together-7289732/" },
  products: { src: "/images/alerti/product-shelves.jpg", alt: "An assortment of products displayed on shop shelves", credit: "Polina Tankilevitch", source: "https://www.pexels.com/photo/beauty-products-on-shelves-3735625/" },
  prices: { src: "/images/alerti/laptop-notebook.jpg", alt: "A laptop showing charts beside a notebook", credit: "Nataliya Vaitkevich", source: "https://www.pexels.com/photo/a-notebook-beside-a-laptop-with-graphs-6120209/" },
  stock: { src: "/images/alerti/product-shelves.jpg", alt: "An assortment of products displayed on shop shelves", credit: "Polina Tankilevitch", source: "https://www.pexels.com/photo/beauty-products-on-shelves-3735625/" },
  insights: { src: "/images/alerti/laptop-notebook.jpg", alt: "A laptop showing charts beside a notebook", credit: "Nataliya Vaitkevich", source: "https://www.pexels.com/photo/a-notebook-beside-a-laptop-with-graphs-6120209/" },
  alerts: { src: "/images/alerti/online-order.jpg", alt: "People preparing an online order beside a laptop", credit: "Kampus Production", source: "https://www.pexels.com/photo/woman-sitting-at-the-table-and-packing-orders-7857532/" },
  schedules: { src: "/images/alerti/laptop-notebook.jpg", alt: "A laptop showing charts beside a notebook", credit: "Nataliya Vaitkevich", source: "https://www.pexels.com/photo/a-notebook-beside-a-laptop-with-graphs-6120209/" },
};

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

/* a real photograph per card — sharp, on-topic, and never repeated */
const CARD_PHOTO: Record<string, { src: string; alt: string }> = {
  stores: { src: "/images/owner-laptop.jpg", alt: "A shop owner reading her sales dashboard" },
  products: { src: "/images/alerti/product-shelves.jpg", alt: "Products arranged on shop shelves" },
  prices: { src: "/images/alerti/laptop-notebook.jpg", alt: "A laptop showing a price chart" },
  stock: { src: "/images/owner-cafe.jpg", alt: "A shop owner standing behind her counter" },
  insights: { src: "/images/alerti/packing-orders.jpg", alt: "Two people packing a customer order" },
  alerts: { src: "/images/alerti/online-order.jpg", alt: "Someone preparing an online order" },
  schedules: { src: "/images/art-direction.jpg", alt: "A shop owner reviewing her store on a tablet" },
};

/* the reference board's fan: pink at the foot, climbing to electric blue, then mint */
function Scene({ slug }: { slug: string }) {
  const photo = CARD_PHOTO[slug];
  return (
    <span className="at-art at-art--photo" aria-hidden="true">
      <img src={photo.src} alt="" loading="lazy" decoding="async" />
    </span>
  );
}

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
  const photo = PHOTOS[topic.slug];
  const [line1, line2] = TITLE[topic.slug] ?? [topic.title, ""];

  return (
    <div className="alerti-topic-page">
      <header className="alerti-topic-nav">
        <Link className="alerti-topic-brand" to="/alerti"><Wordmark round={false} /> <small>BY ATHERVA</small></Link>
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
            <MotionText as="h1" step={44}>
              {line1}{" "}
              <em>{line2}</em>
            </MotionText>
            <p className="alerti-topic-lead">{topic.summary}</p>
            <div className="alerti-topic-actions">
              <Link to="/alerti/app" className="alerti-topic-button">
                Explore the preview
                <span className="alerti-topic-go" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M12 5l7 7-7 7" /></svg>
                </span>
              </Link>
              <Link to="/alerti/app/crew" className="alerti-topic-quiet">Ask crew ↗</Link>
            </div>
            <p className="alerti-topic-disclaimer">In development · no live monitoring or actions are connected.</p>
          </div>

          <figure className="alerti-topic-photo" data-motion="scale">
            <img src={photo.src} alt={photo.alt} />
            <figcaption>Illustrative stock photo · <a href={photo.source} target="_blank" rel="noreferrer">{photo.credit} / Pexels ↗</a></figcaption>
          </figure>
        </section>

        {/* ── the seven features as gradient-art cards ──────────────── */}
        <section className="alerti-topic-board" aria-labelledby="alerti-topic-board-title">
          <div className="alerti-topic-board__head" data-motion="rise">
            <div>
              <span className="alerti-topic-kicker">The Alerti vision · 7 planned features</span>
              <MotionText as="h2" step={40}>One product.<br /><em>Every angle.</em></MotionText>
            </div>
            <p>Seven planned capabilities, each with its own page: what it is, how it is intended to work and what is not connected yet.</p>
          </div>
          <div className="alerti-topic-grid" data-motion="stagger">
            {ALERTI_TOPICS.map((item, i) => (
              <Link
                to={`/alerti/features/${item.slug}`}
                key={item.slug}
                className={`at-card${item.slug === topic.slug ? " is-current" : ""}`}
                aria-current={item.slug === topic.slug ? "page" : undefined}
              >
                <Scene slug={item.slug} />
                <div className="at-card__body">
                  <span className="at-card__index">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="at-card__title">{TITLE[item.slug]?.[0]} <em>{TITLE[item.slug]?.[1]}</em></h3>
                  <p className="at-card__sum">{item.summary}</p>
                  <span className="at-card__go" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M12 5l7 7-7 7" /></svg>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── the idea ─────────────────────────────────────────────── */}
        <section className="alerti-topic-detail" data-motion="rise">
          <div>
            <span className="alerti-topic-kicker">The idea</span>
            <MotionText as="h2" step={40}>A little more clarity,<br /><em>by design.</em></MotionText>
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
            <MotionText as="h2" step={36}>How it’s intended to work.</MotionText>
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
            <MotionText as="h2" step={40}>A clear picture of<br /><em>where things stand.</em></MotionText>
            <p>Alerti is in development. This page describes an intended experience, not a service that is already monitoring stores.</p>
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
              <p>No stores, schedules or alerts are connected here. Photos are illustrative and do not depict Alerti customers or product screens.</p>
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
          <Link to="/alerti/app/crew">Meet crew</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/">Atherva ↗</Link>
        </div>
      </footer>
    </div>
  );
}
