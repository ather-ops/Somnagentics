import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ALERTI_TOPICS } from "./topics";

export default function FeaturePage() {
  const { slug } = useParams();
  const index = ALERTI_TOPICS.findIndex(topic => topic.slug === slug);
  const topic = ALERTI_TOPICS[index];
  useEffect(() => { window.scrollTo(0, 0); }, [slug]);
  if (!topic) return <main className="product-page product-section"><div className="product-wrap"><h1>Page not found.</h1><Link className="product-link" to="/alerti">Return to alerti</Link></div></main>;
  const next = ALERTI_TOPICS[(index + 1) % ALERTI_TOPICS.length];
  return <div className="product-page">
    <header className="product-nav"><Link className="product-nav__brand" to="/alerti"><img src="/images/branding/alerti-logo-new.png" alt="alerti" /></Link><nav aria-label="Alerti navigation"><Link to="/alerti#product-features">Features</Link><Link to="/alerti/app">Workspace</Link><Link to="/">Somnagentics</Link></nav><Link className="product-nav__action" to="/alerti/app">Open workspace</Link></header>
    <main>
      <section className="product-hero"><div className="product-wrap"><Link className="product-link" to="/alerti#product-features">All features</Link><p className="product-kicker">{String(index + 1).padStart(2, "0")} · {topic.label} · LIVE BETA</p><h1>{topic.title}</h1><p>{topic.summary}</p><div className="product-actions"><Link className="product-primary" to="/alerti/app">Explore the workspace</Link></div><p className="product-note">Live beta. Functionality and access depend on workspace configuration and availability.</p></div></section>
      <section className="product-section"><div className="product-wrap"><div className="product-heading"><div><p className="product-kicker">THE IDEA</p><h2>A clearer view.</h2></div><p>{topic.detail}</p></div><div className="product-rows">{topic.steps.map((step, i) => <div className="product-row" key={step}><span className="product-number">{String(i + 1).padStart(2, "0")}</span><span><strong>{step}</strong></span></div>)}</div><p className="product-note">This describes the intended workflow. Availability depends on workspace configuration and public storefront access; capabilities and timelines are not guaranteed.</p></div></section>
      <section className="product-section"><div className="product-wrap"><div className="product-heading"><div><p className="product-kicker">EXPLORE ALERTI</p><h2>Every angle.</h2></div><p>Explore the features and what affects their availability.</p></div><div className="product-rows">{ALERTI_TOPICS.map((item, i) => <Link className="product-row" to={`/alerti/features/${item.slug}`} key={item.slug} aria-current={item.slug === topic.slug ? "page" : undefined}><span className="product-number">{String(i + 1).padStart(2, "0")}</span><span><strong>{item.label}</strong><small>{item.summary}</small></span><span aria-hidden="true">→</span></Link>)}</div><p className="product-note">The intended scope is publicly accessible Shopify product information. Workspace capabilities depend on setup. Questions? <Link to="/contact">Contact the team</Link>.</p><Link className="product-link" to={`/alerti/features/${next.slug}`}>Next: {next.label} →</Link></div></section>
    </main><footer className="product-footer"><div><Link to="/alerti">alerti by Somnagentics</Link><nav aria-label="Product footer"><Link to="/alerti/app/stores">Competitors</Link><Link to="/contact">Contact</Link><Link to="/">Somnagentics</Link></nav></div></footer>
  </div>;
}
