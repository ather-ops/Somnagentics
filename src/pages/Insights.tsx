import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Band, Crumbs, CtaBand, PageHero } from "../components/Layout";
import { downloadText } from "../utils/download";
import { INSIGHTS } from "../lib/insights";
import NotFound from "./NotFound";

export function InsightsIndex() {
  const categories = useMemo(() => ["All", ...Array.from(new Set(INSIGHTS.map((i) => i.category)))], []);
  const [active, setActive] = useState("All");
  const list = active === "All" ? INSIGHTS : INSIGHTS.filter((i) => i.category === active);

  return (
    <>
      <PageHero
        eyebrow="INSIGHTS"
        title={<>Field notes on making<br />data actually useful.</>}
        lead="Practical writing for businesses without an analyst on payroll. No vendor pitches, no jargon, no predictions we cannot support."
        meta={[{ label: "Articles", value: `${INSIGHTS.length} published` }, { label: "Cadence", value: "Roughly monthly" }, { label: "Author", value: "Somnagentics team" }]}
      />

      <Band>
        <div className="pg-filters" role="tablist" aria-label="Filter insights by category">
          {categories.map((cat) => (
            <button key={cat} type="button" role="tab" aria-selected={active === cat} className={active === cat ? "is-active" : ""} onClick={() => setActive(cat)}>
              {cat}
            </button>
          ))}
        </div>

        <div className="pg-post-list">
          {list.map((post) => (
            <Link key={post.slug} to={`/insights/${post.slug}`} className="pg-post">
              <div className="pg-post__meta"><span>{post.category}</span><span>{post.date}</span><span>{post.read}</span></div>
              <h2>{post.title}</h2>
              <p>{post.excerpt}</p>
              <span className="pg-service-card__link">Read article <Icon name="arrow" size={14} /></span>
            </Link>
          ))}
        </div>
      </Band>

      <CtaBand title="Want these as they are written?" lead="We prepare an email request for you — no automatic list sign-up, no tracking pixels." primary={{ label: "Request updates", to: "/contact" }} secondary={{ label: "Read the FAQ", to: "/faq" }} />
    </>
  );
}

export function InsightDetail() {
  const { slug } = useParams();
  const index = INSIGHTS.findIndex((i) => i.slug === slug);
  if (index === -1) return <NotFound />;
  const post = INSIGHTS[index];
  const next = INSIGHTS[(index + 1) % INSIGHTS.length];

  return (
    <>
      <div className="pg-crumbs-wrap"><Crumbs trail={[{ label: "Insights", to: "/insights" }, { label: post.category }]} /></div>

      <article className="pg-article">
        <header>
          <span className="section-label">{post.category.toUpperCase()}</span>
          <h1>{post.title}</h1>
          <p className="pg-article__lead">{post.excerpt}</p>
          <div className="pg-article__meta">
            <span><Icon name="clock" size={14} />{post.read} read</span>
            <span>{post.date}</span>
            <button type="button" onClick={() => downloadText(`somnagentics-${post.slug}.txt`, `${post.title}\n\n${post.excerpt}\n\n${post.body.map((b) => (b.heading ? `${b.heading}\n${b.text}` : b.text)).join("\n\n")}`)}>
              <Icon name="download" size={14} />Save as text
            </button>
          </div>
        </header>

        <div className="pg-article__body">
          {post.body.map((block, i) => (
            <div key={i}>
              {block.heading && <h2>{block.heading}</h2>}
              <p>{block.text}</p>
            </div>
          ))}
        </div>

        <aside className="pg-takeaways">
          <h2>Takeaways</h2>
          <ul>{post.takeaways.map((t) => <li key={t}><Icon name="check" size={15} />{t}</li>)}</ul>
        </aside>
      </article>

      <Band>
        <Link to={`/insights/${next.slug}`} className="pg-next"><span>Next article</span><strong>{next.title}</strong><Icon name="arrow" size={18} /></Link>
      </Band>

      <CtaBand title="Turn the idea into an answer." lead="We will tell you whether your own data can support the question this raised." primary={{ label: "Start a project", to: "/contact" }} secondary={{ label: "More insights", to: "/insights" }} />
    </>
  );
}
