import { Link, useParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { SERVICES } from "../lib/site";
import NotFound from "./NotFound";

export function ServicesIndex() {
  return <div className="service-page" aria-labelledby="services-title">
    <header className="service-page__hero">
      <p className="service-page__eyebrow">SERVICES</p>
      <h1 id="services-title">What we provide.</h1>
      <p>Practical services for understanding your data, building useful systems and simplifying your work.</p>
    </header>
    <section className="service-page__section" aria-label="Available services">
      <div className="service-page__list">
        {SERVICES.map((service, index) => <Link key={service.slug} to={`/services/${service.slug}`} className="service-page__item">
          <span className="service-page__number">{String(index + 1).padStart(2, "0")}</span>
          <span className="service-page__item-body"><strong>{service.name}</strong><span>{service.summary}</span><small>{service.status === "live" ? "Available now" : "Coming soon"}</small></span>
          <Icon name="arrowUp" size={17} />
        </Link>)}
      </div>
    </section>
    <section className="service-page__section service-page__closing">
      <h2>Not sure where to start?</h2>
      <p>Tell us what you want to understand and we can discuss the right approach.</p>
      <Link className="service-page__action" to="/contact">Start a project <Icon name="arrow" size={15} /></Link>
    </section>
  </div>;
}

export function ServiceDetail() {
  const { slug } = useParams();
  const index = SERVICES.findIndex((s) => s.slug === slug);
  if (index === -1) return <NotFound />;
  const service = SERVICES[index];
  const next = SERVICES[(index + 1) % SERVICES.length];

  return <div className="service-page" aria-labelledby="service-title">
    <nav className="service-page__breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">/</span><Link to="/services">Services</Link><span aria-hidden="true">/</span><span aria-current="page">{service.short}</span></nav>
    <header className="service-page__hero">
      <p className="service-page__eyebrow">{service.status === "live" ? "AVAILABLE NOW" : "PLANNED SERVICE"}</p>
      <h1 id="service-title">{service.name}</h1>
      <p>{service.summary}</p>
      <div className="service-page__actions"><Link to={`/contact?service=${service.slug}`} className="service-page__action">Start this service <Icon name="arrow" size={15} /></Link>{service.demoUrl && <a href={service.demoUrl} target="_blank" rel="noopener noreferrer" className="service-page__link">{service.demoLabel ?? "Try live demo"} <Icon name="arrowUp" size={14} /></a>}<Link to="/services" className="service-page__link">All services</Link></div>
      {service.status === "soon" && <p className="service-page__note"><strong>This service is not yet available.</strong> {service.eta}. You can register interest; a launch date or outcome is not guaranteed.</p>}
    </header>
    <section className="service-page__section">
      <h2>{service.tagline}</h2><p>{service.who}</p>
      <ul className="service-page__outcomes">{service.outcomes.map(outcome => <li key={outcome}>{outcome}</li>)}</ul>
      <h3>At a glance</h3><dl className="service-page__specs">{service.specs.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
    <section className="service-page__section">
      <h2>What you receive</h2><p>Concrete deliverables, agreed before the engagement starts.</p>
      <ol className="service-page__steps">{service.deliverables.map(item => <li key={item.title}><h3>{item.title}</h3><p>{item.detail}</p></li>)}</ol>
    </section>
    <section className="service-page__section">
      <h2>How it runs</h2><p>Scope and timing are discussed before work begins. Revisions, cancellation and retention follow our published service terms.</p>
      <ol className="service-page__steps">{service.process.map(stage => <li key={stage.step}><small>{stage.days}</small><h3>{stage.title}</h3><p>{stage.detail}</p></li>)}</ol>
    </section>
    <section className="service-page__section">
      <h2>Questions we get asked</h2><div className="service-page__faq">{service.faqs.map(faq => <details key={faq.q}><summary>{faq.q}</summary><p>{faq.a}</p></details>)}</div>
      <Link to="/faq" className="service-page__link">See all frequently asked questions <Icon name="arrow" size={14} /></Link>
    </section>
    <section className="service-page__section service-page__closing">
      <h2>{service.status === "live" ? "Ready to start?" : "Interested in this service?"}</h2><p>{service.status === "live" ? "Tell us your question and we can discuss the scope together." : "Share your interest and we can discuss the current status."}</p>
      <div className="service-page__actions"><Link className="service-page__action" to={`/contact?service=${service.slug}`}>{service.status === "live" ? "Start a project" : "Register interest"} <Icon name="arrow" size={15} /></Link><Link className="service-page__link" to="/security">Security &amp; data</Link></div>
      <Link to={`/services/${next.slug}`} className="service-page__next">Next service: {next.name} <Icon name="arrow" size={14} /></Link>
    </section>
  </div>;
}
