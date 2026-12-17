import { useState } from "react";
import { Link } from "react-router-dom";
import Brand from "../components/Brand";
import { Icon, type IconName } from "../components/Icon";
import "./atherva-preview.css";
import Home from "./Home";

const services: { icon: IconName; title: string; desc: string; to: string; color: string }[] = [
  { icon: "bot", title: "AI agents & systems", desc: "Intelligent agents designed to understand tasks, use tools and execute controlled workflows.", to: "/services/ai-agents", color: "violet" },
  { icon: "network", title: "Business automation", desc: "Connected systems that streamline repetitive processes and bring your applications together.", to: "/contact", color: "blue" },
  { icon: "search", title: "AI assistants & knowledge", desc: "Make information easier to organize, find and use when it matters.", to: "/services/rag-search", color: "pink" },
  { icon: "chart", title: "AI & data intelligence", desc: "Turn data into practical insights for clearer business decisions.", to: "/services/machine-learning", color: "green" },
];
const products = [
  { name: "Alerti", tag: "LIVE BETA", description: "A clearer view of changes in accessible public Shopify catalogs.", image: "/images/branding/alerti-mark-new.png", to: "/alerti", className: "alerti" },
  { name: "Rolevity", tag: "IN DEVELOPMENT", description: "A preview of a more thoughtful career discovery experience.", image: "/images/atlas/atlas-mark.png", to: "/rolevity", className: "atlas" },
  { name: "Syndock", tag: "IN DEVELOPMENT", description: "An open-source vision for connected marketing workflows.", image: "/images/branding/syndock-reference.jpg", to: "/syndock", className: "marketify" },
];

export default function AthervaPreview() {
  const [menu, setMenu] = useState(false);
  return <div className="ap">
    <a className="ap-skip" href="#ap-main">Skip to content</a>
    <header className="ap-nav"><div className="ap-nav__inner">
      <Link to="/" className="ap-brand" aria-label="Somnagentics preview home"><Brand /></Link>
      <nav className={menu ? "ap-nav__links is-open" : "ap-nav__links"} aria-label="Main navigation" onClick={() => setMenu(false)}>
        <Link to="/services">Services</Link><a href="#ap-products">Products</a><a href="#ap-approach">How we work</a><Link to="/work">Solutions</Link><Link to="/insights">Insights</Link><Link to="/about">About</Link><Link to="/contact" className="ap-nav__mobile-contact">Contact</Link>
      </nav>
      <div className="ap-nav__actions"><Link to="/alyxa">Ask Alyxa</Link><Link to="/contact" className="ap-outline">Start a project <span>↗</span></Link></div>
      <button className="ap-menu" type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={menu ? "Close menu" : "Open menu"}><Icon name={menu ? "close" : "menu"} size={22} /></button>
    </div></header>
    <main id="ap-main">
      <section className="ap-hero"><div className="ap-hero__glow" aria-hidden="true" /><div className="ap-container ap-hero__inner">
        <div className="ap-hero__copy"><span className="ap-kicker"><i /> INTELLIGENCE, MADE PRACTICAL</span><h1>Build what<br /><span>moves you</span><br />forward<span className="ap-dot">.</span></h1><p>AI agents, intelligent automation and connected digital solutions—made for the work you want to do next.</p><div className="ap-hero__actions"><Link to="/contact" className="ap-primary">Start a conversation <Icon name="arrow" size={16} /></Link><Link to="/services" className="ap-secondary">Explore our services <Icon name="arrow" size={16} /></Link></div><div className="ap-hero__note"><span>✳</span> Thoughtful technology. Built around people.</div></div>
        <div className="ap-visual" aria-label="Illustration of a connected workflow" role="img"><div className="ap-visual__grid" /><div className="ap-visual__orbit ap-visual__orbit--one" /><div className="ap-visual__orbit ap-visual__orbit--two" /><div className="ap-visual__beam" /><div className="ap-visual__core"><Brand markOnly /></div><div className="ap-visual__label ap-visual__label--one"><i /> INSIGHT <span>↗</span></div><div className="ap-visual__label ap-visual__label--two"><i /> AUTOMATION <span>↗</span></div><div className="ap-visual__label ap-visual__label--three"><i /> INTELLIGENCE <span>↗</span></div><span className="ap-visual__caption">CONNECTED BY DESIGN <b>✳</b></span></div>
      </div><div className="ap-hero__bottom ap-container"><span>SOMNAGENTICS <b>©</b></span><span>MORE CLARITY. LESS BUSYWORK.</span><span>SCROLL TO EXPLORE ↓</span></div></section>
      <section className="ap-section ap-services" id="ap-services"><div className="ap-container ap-section__inner"><div className="ap-rail ap-rail--violet" aria-hidden="true"><i /></div><div className="ap-section__heading"><span className="ap-section__eyebrow">01 / WHAT WE DO</span><h2>Good ideas deserve<br /><em>better systems.</em></h2><p>From the first question to the final workflow, we bring intelligence and intention to the way you work.</p></div><div className="ap-service-grid">{services.map((item, index) => <Link to={item.to} key={item.title} className={`ap-service-card ap-service-card--${item.color}`}><div className="ap-service-card__top"><span><Icon name={item.icon} size={21} /></span><small>0{index + 1} / WHAT WE BUILD</small><b>↗</b></div><div><h3>{item.title}</h3><p>{item.desc}</p></div><span className="ap-card-link">Explore service <span>→</span></span></Link>)}</div><Link to="/services" className="ap-text-link">Explore all services <span>↗</span></Link></div></section>
      <section className="ap-section ap-products" id="ap-products"><div className="ap-container ap-section__inner"><div className="ap-rail ap-rail--blue" aria-hidden="true"><i /></div><div className="ap-section__heading ap-section__heading--row"><div><span className="ap-section__eyebrow">02 / OUR PRODUCTS</span><h2>Ideas, in motion<span className="ap-dot">.</span></h2></div><p>Tools and ideas from Somnagentics, built to make complex work feel a little clearer.</p></div><div className="ap-product-grid">{products.map(product => <Link to={product.to} className={`ap-product ap-product--${product.className}`} key={product.name}><div className="ap-product__head"><img src={product.image} alt="" /><span>{product.tag}</span></div><div className="ap-product__art" aria-hidden="true"><div className="ap-product__mini"><i /><i /><i /><strong>{product.name.toLowerCase()}</strong><span>THOUGHTFULLY CONNECTED</span><div /><div /><div /></div></div><div className="ap-product__bottom"><div><h3>{product.name}</h3><p>{product.description}</p></div><span>↗</span></div></Link>)}</div><p className="ap-product-note">Alerti functionality depends on configuration and availability. Rolevity is a preview with sample data; Syndock is in development.</p></div></section>
      <section className="ap-section ap-approach" id="ap-approach"><div className="ap-container ap-section__inner"><div className="ap-rail ap-rail--green" aria-hidden="true"><i /></div><div className="ap-approach__layout"><div className="ap-section__heading"><span className="ap-section__eyebrow">03 / OUR APPROACH</span><h2>Less noise.<br /><em>More possibility.</em></h2><p>We start with your challenge, make sense of the details, and build a practical path forward—together.</p><Link to="/about" className="ap-text-link">Meet Somnagentics <span>↗</span></Link></div><div className="ap-steps">{[['01','Discover','Start with the question that matters.'],['02','Understand','Find the useful signal in the detail.'],['03','Build','Create a solution around real work.']].map(step => <div className="ap-step" key={step[0]}><span>{step[0]}</span><div><h3>{step[1]}</h3><p>{step[2]}</p></div><b>↗</b></div>)}</div></div></div></section>
      <section className="ap-cta"><div className="ap-container"><span className="ap-section__eyebrow">LET’S BUILD SOMETHING USEFUL</span><h2>Your next idea<br /><em>starts here.</em></h2><p>Have a challenge in mind? Let’s explore what’s possible.</p><Link to="/contact" className="ap-primary">Start a project <Icon name="arrow" size={16} /></Link></div></section>
    </main>
    <div className="ap-full-site"><div className="ap-full-site__intro"><span>EXPLORE SOMNAGENTICS</span><h2>More of what we do<span>.</span></h2><p>Explore the full Somnagentics experience, including our projects, products, process and ways to get in touch.</p></div><Home /></div>
    <footer className="ap-footer"><div className="ap-container ap-footer__inner"><div><Link to="/" className="ap-brand"><Brand /></Link><p>Intelligence, made practical.</p></div><div className="ap-footer__links"><Link to="/services">Services</Link><Link to="/alerti">Alerti</Link><Link to="/rolevity">Rolevity</Link><Link to="/syndock">Syndock</Link><Link to="/contact">Contact</Link><Link to="/privacy">Privacy</Link></div><small>© {new Date().getFullYear()} Somnagentics</small></div></footer>
  </div>;
}
