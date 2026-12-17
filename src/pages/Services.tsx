import { Link, useParams } from "react-router-dom";
import Reveal from "../components/Reveal";
import { Icon, type IconName } from "../components/Icon";
import { Band, Crumbs, CtaBand, PageHero, StatusPill } from "../components/Layout";
import { SERVICES } from "../lib/site";
import NotFound from "./NotFound";

export function ServicesIndex() {
  return (
    <>
      <PageHero
        eyebrow="SERVICES"
        title={<>Everything we do, and<br />exactly where it stands.</>}
        lead="All eight services are live today, each with a fixed scope, a human-reviewed read-out and - where one exists - a public demo you can open and try right now."
        actions={<>
          <Link to="/services/data-analysis" className="button button-cyan">Explore Data Analysis <Icon name="arrow" size={15} /></Link>
          <Link to="/engagements" className="button button-ghost">How engagements work</Link>
        </>}
        meta={[
          { label: "Available now", value: `${SERVICES.filter((item) => item.status === "live").length} services` },
          { label: "In design", value: `${SERVICES.filter((item) => item.status === "soon").length} services` },
          { label: "Estimates", value: "By data quality and scope" },
        ]}
      />

      <Band>
        <table className="pg-table">
          <caption className="sr-only">Comparison of Somnagentics services and their availability</caption>
          <thead>
            <tr><th scope="col">Service</th><th scope="col">What it answers</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Link</span></th></tr>
          </thead>
          <tbody>
            {SERVICES.map((service) => (
              <tr key={service.slug}>
                <th scope="row"><span className="pg-table__icon"><Icon name={service.icon as IconName} size={16} /></span>{service.name}</th>
                <td>{service.tagline}</td>
                <td><StatusPill status={service.status} /></td>
                <td><Link to={`/services/${service.slug}`} className="pg-inline-link">Details <Icon name="arrow" size={13} /></Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Band>

      <Band tone="raised" title="Service detail" lead="Each service page lists deliverables, process, timings and the limits of what we will claim.">
        <div className="pg-service-grid" data-motion="stagger">
          {SERVICES.map((service, index) => (
            <Reveal key={service.slug} delay={index * 50}>
              <Link to={`/services/${service.slug}`} className={`pg-service-card ${service.status === "live" ? "is-live" : ""}`}>
                <span className="pg-service-card__icon"><Icon name={service.icon as IconName} size={20} /></span>
                <StatusPill status={service.status} />
                <h3>{service.name}</h3>
                <p>{service.summary.slice(0, 132)}…</p>
                <span className="pg-service-card__link">Explore service <Icon name="arrow" size={14} /></span>
              </Link>
            </Reveal>
          ))}
        </div>
      </Band>

      <CtaBand
        title="Not sure which one you need?"
        lead="Most businesses start with a Diagnostic. It is short, bounded and tells you what your data can support."
        primary={{ label: "Talk to the team", to: "/contact" }}
        secondary={{ label: "Compare engagements", to: "/engagements" }}
      />
    </>
  );
}

export function ServiceDetail() {
  const { slug } = useParams();
  const index = SERVICES.findIndex((s) => s.slug === slug);
  if (index === -1) return <NotFound />;
  const service = SERVICES[index];
  const next = SERVICES[(index + 1) % SERVICES.length];

  return (
    <>
      <div className="pg-crumbs-wrap"><Crumbs trail={[{ label: "Services", to: "/services" }, { label: service.short }]} /></div>

      <PageHero
        eyebrow={service.status === "live" ? "AVAILABLE NOW" : "PLANNED SERVICE"}
        title={service.name}
        lead={service.summary}
        actions={<>
          <Link to={`/contact?service=${service.slug}`} className="button button-cyan">
            Start this service <Icon name="arrow" size={15} />
          </Link>
          {service.demoUrl && (
            <a href={service.demoUrl} target="_blank" rel="noopener noreferrer" className="button button-ghost">
              {service.demoLabel ?? "Try live demo"} <Icon name="arrowUp" size={14} />
            </a>
          )}
          <Link to="/services" className="button button-ghost">All services</Link>
        </>}
        meta={service.specs.slice(0, 3).map(([label, value]) => ({ label, value }))}
      />

      {service.status === "soon" && (
        <div className="pg-notice">
          <Icon name="info" size={16} />
          <p><strong>This service is not yet available.</strong> {service.eta}. You can register interest and we will contact you if it launches. Nothing on this page is a commitment to a date or an outcome.</p>
        </div>
      )}

      <Band>
        <div className="pg-two">
          <div>
            <h2 className="pg-h2">{service.tagline}</h2>
            <p className="pg-lead">{service.who}</p>
            <ul className="pg-check">
              {service.outcomes.map((outcome) => <li key={outcome}><Icon name="check" size={15} />{outcome}</li>)}
            </ul>
          </div>
          <aside className="pg-spec">
            <h3>At a glance</h3>
            <dl>
              {service.specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </aside>
        </div>
      </Band>

      <Band tone="raised" title="What you receive" lead="Concrete deliverables, agreed before the engagement starts.">
        <div className="pg-deliverables pg-deliverables--service">
          {service.deliverables.map((item, i) => (
            <article key={item.title}>
              <span className="pg-deliverables__n">{String(i + 1).padStart(2, "0")}</span>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </Band>

      <Band title="How it runs" lead="Scope and timing are discussed before work begins. Revisions, cancellation and retention follow our published service terms.">
        <ol className="pg-timeline">
          {service.process.map((stage) => (
            <li key={stage.step}>
              <span className="pg-timeline__marker">{stage.step}</span>
              <div>
                <span className="pg-timeline__when">{stage.days}</span>
                <h3>{stage.title}</h3>
                <p>{stage.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </Band>

      <Band tone="raised" title="Questions we get asked">
        <div className="pg-faq">
          {service.faqs.map((faq) => (
            <details key={faq.q}>
              <summary>{faq.q}<Icon name="plus" size={16} /></summary>
              <p>{faq.a}</p>
            </details>
          ))}
        </div>
        <Link to="/faq" className="pg-inline-link pg-inline-link--spaced">See all frequently asked questions <Icon name="arrow" size={14} /></Link>
      </Band>

      <Band>
        <Link to={`/services/${next.slug}`} className="pg-next">
          <span>Next service</span>
          <strong>{next.name}</strong>
          <Icon name="arrow" size={18} />
        </Link>
      </Band>

      <CtaBand
        title={service.status === "live" ? "Ready to see your own numbers?" : "Want to hear when this launches?"}
        lead={service.status === "live" ? "Book a scoping call and we will tell you what your data can and cannot answer." : "Register your interest and we will contact you before general availability."}
        primary={{ label: service.status === "live" ? "Start a project" : "Register interest", to: `/contact?service=${service.slug}` }}
        secondary={{ label: "Security & data", to: "/security" }}
      />
    </>
  );
}
