import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import Contact from "../components/Contact";
import { Icon } from "../components/Icon";
import { Band, CtaBand, PageHero } from "../components/Layout";
import { COMPANY, SERVICES } from "../lib/site";
import { INSIGHTS, BLUEPRINTS } from "../lib/insights";
import PolicyDocument from "./PolicyDocument";

export function ContactPage() {
  const [params] = useSearchParams();
  const requestedService = SERVICES.find((service) => service.slug === params.get("service"))?.name ?? "Data Analysis";
  return (
    <>
      <PageHero
        eyebrow="CONTACT"
        title={<>Start with one<br />business question.</>}
        lead="Tell us what you want to understand and roughly what data you hold. We will tell you honestly whether it can be answered."
        meta={[{ label: "Working hours", value: COMPANY.hours }, { label: "Email", value: COMPANY.email }, { label: "Based", value: COMPANY.hq }]}
      />

      <Band>
        <div className="pg-contact">
          <div className="pg-contact__form"><Contact key={requestedService} service={requestedService} /></div>
          <aside className="pg-contact__side">
            <div className="pg-spec">
              <h3>What happens next</h3>
              <ol className="pg-mini-steps">
                <li><span>1</span>Send your business question and the kind of data you have.</li>
                <li><span>2</span>We discuss the scope during our working hours, Monday-Saturday, 9 AM-9 PM IST.</li>
                <li><span>3</span>Agree the work, delivery estimates and service terms before any data changes hands.</li>
              </ol>
            </div>
            <div className="pg-spec">
              <h3>Before you send data</h3>
              <p className="pg-spec__note">Do not attach business files to a first enquiry. We agree scope, retention and the transfer method in writing first.</p>
              <Link to="/security" className="pg-inline-link">Read security & data <Icon name="arrow" size={13} /></Link>
            </div>
          </aside>
        </div>
      </Band>

      <CtaBand title="Prefer to explore first?" lead="Walk through the sample dashboard or ask Alyxa about the services." primary={{ label: "See the platform", to: "/platform" }} secondary={{ label: "About Alyxa", to: "/alyxa" }} />
    </>
  );
}

export function AlyxaPage() {
  const { openAlyxa } = useOutletContext<{ openAlyxa: () => void }>();
  return (
    <>
      <PageHero
        eyebrow="ALYXA"
        title={<>Meet Alyxa, your<br />on-site service guide.</>}
        lead="Alyxa answers questions about our services, the demo and how to get started. It runs locally in your browser and has no access to any business system."
        actions={<>
          <button type="button" className="button button-cyan" onClick={openAlyxa}>Open Alyxa <Icon name="bot" size={15} /></button>
          <Link to="/contact" className="button button-ghost">Talk to a human</Link>
        </>}
      />

      <Band title="What Alyxa can help with">
        <div className="pg-pill-grid">
          {["Current service scope and delivery formats", "Project presentation downloads", "Delivery estimates and IST working hours", "Data retention and deletion requests", "Ownership of data and deliverables", "Revision and cancellation terms", "Data collection and sharing rules", "Reaching the team"].map((item) => (
            <span key={item}><Icon name="check" size={13} />{item}</span>
          ))}
        </div>
      </Band>

      <Band tone="raised" title="What Alyxa is not" lead="The honest boundaries, so nobody is misled about what they are talking to.">
        <div className="pg-two">
          <div>
            <ul className="pg-check pg-check--negative">
              <li><Icon name="close" size={14} />Not connected to your accounts or any business system</li>
              <li><Icon name="close" size={14} />Not a general-purpose AI model or a live LLM call</li>
              <li><Icon name="close" size={14} />Not able to see, receive or analyse your data</li>
              <li><Icon name="close" size={14} />Not a replacement for the scoping conversation</li>
            </ul>
          </div>
          <aside className="pg-spec">
            <h3>How it works</h3>
            <dl>
              <div><dt>Model</dt><dd>Fixed local knowledge base</dd></div>
              <div><dt>Data sent</dt><dd>None leaves your browser</dd></div>
              <div><dt>Storage</dt><dd>Session only, cleared on reload</dd></div>
              <div><dt>Escalation</dt><dd>Hands off to the team</dd></div>
            </dl>
          </aside>
        </div>
      </Band>

      <CtaBand title="Ask about our published policies." lead="Alyxa explains the Privacy Policy & Service Terms dated September 8, 2026, with links to the relevant sections. It cannot process requests on your behalf." primary={{ label: "Contact the team", to: "/contact" }} secondary={{ label: "Read the full policy", to: "/privacy" }} />
    </>
  );
}

export function Legal({ kind }: { kind: "privacy" | "terms" }) {
  return <PolicyDocument kind={kind} />;
}

export function Sitemap() {
  const groups = [
    { title: "Products", links: [["Alerti Intelligence", "/alerti"], ["Rolevity", "/rolevity"], ["Syndock", "/syndock"]] },
    { title: "Main", links: [["Home", "/"], ["Services", "/services"], ["Platform", "/platform"], ["Work", "/work"], ["Insights", "/insights"], ["About", "/about"]] },
    { title: "Services", links: SERVICES.map((s) => [s.name, `/services/${s.slug}`] as [string, string]) },
    { title: "Blueprints", links: BLUEPRINTS.map((b) => [b.title, `/work/${b.slug}`] as [string, string]) },
    { title: "Insights", links: INSIGHTS.map((i) => [i.title, `/insights/${i.slug}`] as [string, string]) },
    { title: "Company", links: [["Engagements", "/engagements"], ["Security & data", "/security"], ["Alyxa", "/alyxa"], ["Contact", "/contact"]] },
    { title: "Support", links: [["FAQ", "/faq"], ["Privacy", "/privacy"], ["Terms", "/terms"], ["Sitemap", "/sitemap"]] },
  ];
  return (
    <>
      <PageHero eyebrow="SITEMAP" title="Every page on this site" lead="A complete index of the site, useful for finding a specific detail quickly." />
      <Band>
        <div className="pg-sitemap">
          {groups.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2>{group.title}</h2>
              <ul>{group.links.map(([label, to]) => <li key={to + label}><Link to={to}>{label}</Link></li>)}</ul>
            </nav>
          ))}
        </div>
      </Band>
    </>
  );
}

export default function NotFound() {
  return (
    <>
      <PageHero
        eyebrow="404"
        title="That page does not exist."
        lead="The link may be out of date, or the page may have moved. Everything on the site is listed in the sitemap."
        actions={<>
          <Link to="/" className="button button-cyan">Back to home <Icon name="arrow" size={15} /></Link>
          <Link to="/sitemap" className="button button-ghost">Open the sitemap</Link>
        </>}
      />
      <Band>
        <div className="pg-card-row">
          <Link to="/services/data-analysis" className="pg-mini-card"><span className="pg-mini-card__tag">Popular</span><h3>Data Analysis</h3><p>The service available today, with full scope and process.</p></Link>
          <Link to="/platform" className="pg-mini-card"><span className="pg-mini-card__tag">Demo</span><h3>The platform</h3><p>Explore the interactive sample dashboard.</p></Link>
          <Link to="/contact" className="pg-mini-card"><span className="pg-mini-card__tag">Talk</span><h3>Contact</h3><p>Send one business question and get a straight answer.</p></Link>
        </div>
      </Band>
    </>
  );
}
