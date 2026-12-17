import { Link } from "react-router-dom";
import Photo from "../components/Photo";
import { Icon, type IconName } from "../components/Icon";
import { Band, CtaBand, PageHero } from "../components/Layout";
import { COMPANY, ENGAGEMENTS, SECURITY, SITE_FAQS, TIMELINE, VALUES } from "../lib/site";

export function About() {
  return (
    <>
      <PageHero
        eyebrow="COMPANY"
        title={<>A small team with a<br />narrow, useful promise.</>}
        lead="The Somnagentics team exists because most small businesses sit on data they cannot use, and cannot justify hiring someone full-time to fix that."
        meta={[{ label: "Founded", value: COMPANY.founded }, { label: "Based", value: COMPANY.hq }, { label: "Focus", value: "Owner-managed businesses" }]}
      />

      <Band>
        <div className="pg-split">
          <div className="pg-split__media"><Photo name="workspace" /></div>
          <div className="pg-split__body">
            <h2 className="pg-h2">What we believe</h2>
            <p className="pg-lead">Analysis is only worth paying for if it changes a decision. Everything we do is shaped around that test.</p>
            {VALUES.map((value) => (
              <div key={value.title} className="pg-value">
                <span><Icon name={value.icon as IconName} size={18} /></span>
                <div><h3>{value.title}</h3><p>{value.detail}</p></div>
              </div>
            ))}
          </div>
        </div>
      </Band>

      <Band tone="raised" title="How we got here">
        <ol className="pg-timeline">
          {TIMELINE.map((item) => (
            <li key={`${item.year}-${item.title}`}>
              <span className="pg-timeline__marker">{item.year}</span>
              <div><h3>{item.title}</h3><p>{item.detail}</p></div>
            </li>
          ))}
        </ol>
      </Band>

      <Band title="What we will not do" lead="Being clear about the boundaries is part of the service.">
        <div className="pg-pill-grid pg-pill-grid--negative">
          {["Promise a revenue uplift before seeing your data", "Publish client names or figures without permission", "Sell a planned service as if it were live", "State an accuracy figure we have not measured", "Use your business data to train shared models", "Recommend a tool you do not need"].map((item) => (
            <span key={item}><Icon name="close" size={13} />{item}</span>
          ))}
        </div>
      </Band>

      <CtaBand title="Work with us." lead="We take on a small number of engagements at a time, so every client gets the full team." primary={{ label: "Start a project", to: "/contact" }} secondary={{ label: "Explore project presentations", to: "/" }} />
    </>
  );
}

export function Engagements() {
  return (
    <>
      <PageHero
        eyebrow="ENGAGEMENTS"
        title={<>Three ways to work.<br />Zero surprises.</>}
        lead="Every engagement starts with a conversation about your question and your data. Scope, timing and next steps are agreed in writing before anything begins."
        meta={[{ label: "First step", value: "Free scoping call" }, { label: "Based in", value: "India · Estd. 2026" }, { label: "Contact", value: "Email the team" }]}
      />

      <Band>
        <div className="pg-tier-grid pg-tier-grid--no-price">
          {ENGAGEMENTS.map((tier) => (
            <article key={tier.name} className={`pg-tier ${tier.highlight ? "is-featured" : ""}`}>
              {tier.highlight && <span className="pg-tier__flag">Most common</span>}
              <h2>{tier.name}</h2>
              <p className="pg-tier__scope"><Icon name="clock" size={13} />{tier.scope}</p>
              <p className="pg-tier__summary">{tier.summary}</p>
              <ul>{tier.includes.map((inc) => <li key={inc}><Icon name="check" size={14} />{inc}</li>)}</ul>
              <span className="pg-tier__best">Best for: {tier.best}</span>
              <Link to="/contact" className={`button ${tier.highlight ? "button-cyan" : "button-ghost"}`}>Start the conversation</Link>
            </article>
          ))}
        </div>
      </Band>

      <Band tone="raised" title="What shapes the scope" lead="Four things we assess together on the scoping call, so the plan fits your reality.">
        <div className="pg-deliverables">
          {[
            { t: "Data condition", d: "Clean, consistent exports move fast. Three years of inconsistent spreadsheets need more care, and we say so before starting." },
            { t: "Number of sources", d: "One till export is straightforward. Reconciling four systems on a shared key is a different piece of work." },
            { t: "Question complexity", d: "'What sold best?' and 'what is our realised margin by client type?' are not the same job." },
            { t: "Refresh cadence", d: "A one-off analysis differs from a documented monthly process your team runs without us." },
          ].map((item, i) => (
            <article key={item.t}><span className="pg-deliverables__n">{String(i + 1).padStart(2, "0")}</span><h3>{item.t}</h3><p>{item.d}</p></article>
          ))}
        </div>
      </Band>

      <CtaBand title="Tell us your question." lead="Share what you want to understand and roughly what data you hold. The team will review your enquiry." primary={{ label: "Contact the team", to: "/contact" }} secondary={{ label: "Read the FAQ", to: "/faq" }} />
    </>
  );
}

export function Security() {
  return (
    <>
      <PageHero
        eyebrow="SECURITY & DATA"
        title={<>Your data stays<br />under your control.</>}
        lead="The standard engagement needs no credentials, no always-on connection and no access to your live systems. You send exports; we return analysis."
        meta={[{ label: "Credentials collected", value: "None" }, { label: "Data transmission", value: "TLS/SSL" }, { label: "Retention", value: "Engagement + 90 days" }]}
      />

      <Band>
        <div className="pg-deliverables">
          {SECURITY.map((item) => (
            <article key={item.title}>
              <span className="pg-deliverables__n"><Icon name={item.icon as IconName} size={17} /></span>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </Band>

      <Band tone="raised" title="What this website does" lead="Being precise about the site itself, not just the service.">
        <div className="pg-two">
          <div>
            <ul className="pg-check">
              <li><Icon name="check" size={15} />The dashboard runs on sample data generated for the demo</li>
              <li><Icon name="check" size={15} />Alyxa answers from a fixed local knowledge base in your browser</li>
              <li><Icon name="check" size={15} />Chat messages are not sent to an AI provider or stored on a server</li>
              <li><Icon name="check" size={15} />Contact forms prepare an email; nothing sends until you send it</li>
              <li><Icon name="check" size={15} />Project presentations open on MediaFire without collecting your email</li>
            </ul>
          </div>
          <aside className="pg-spec">
            <h3>Third-party requests</h3>
            <p className="pg-spec__note">For transparency, the page requests these external resources.</p>
            <dl>
              <div><dt>Google Fonts</dt><dd>Typeface delivery</dd></div>
              <div><dt>Pexels</dt><dd>Photography, with local fallbacks</dd></div>
              <div><dt>MediaFire</dt><dd>Project presentations, opened on request</dd></div>
              <div><dt>Analytics</dt><dd>None on this site</dd></div>
            </dl>
          </aside>
        </div>
      </Band>

      <div className="pg-notice">
        <Icon name="info" size={16} />
        <p><strong>Not a certification claim.</strong> This page describes our working practices. It is not an ISO, SOC 2 or equivalent attestation, and we do not hold one at this time.</p>
      </div>

      <CtaBand title="Questions about handling your data?" lead="Ask before you send anything. We will put the scope, retention and deletion terms in writing." primary={{ label: "Contact the team", to: "/contact" }} secondary={{ label: "Read the privacy notice", to: "/privacy" }} />
    </>
  );
}

export function Faq() {
  return (
    <>
      <PageHero
        eyebrow="FAQ"
        title={<>Straight answers to<br />the common questions.</>}
        lead="Our current services, delivery estimates, data handling and revision terms, explained clearly."
      />
      <Band>
        <div className="pg-faq pg-faq--wide">
          {SITE_FAQS.map((faq) => (
            <details key={faq.q}>
              <summary>{faq.q}<Icon name="plus" size={16} /></summary>
              <p>{faq.a}</p>
            </details>
          ))}
        </div>
      </Band>
      <CtaBand title="Still unanswered?" lead="Ask Alyxa for a quick answer, or send the question to a human." primary={{ label: "Contact the team", to: "/contact" }} secondary={{ label: "About Alyxa", to: "/alyxa" }} />
    </>
  );
}
