import { useState, type FormEvent } from "react";
import { Icon } from "./Icon";
import { Link } from "react-router-dom";
import { ORGANIZATION, TRIAL } from "../lib/organization";
import { DEMOS } from "../lib/site";
import Reveal from "./Reveal";

export function FreeTrial() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [business, setBusiness] = useState("");
  const [source, setSource] = useState("Spreadsheets / exports");
  const [prepared, setPrepared] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setPrepared(
      `Hello Somnagentics team,\n\nI'd like to start the free ${TRIAL.length} trial.\n\nName: ${name.trim()}\nEmail: ${email.trim()}\nBusiness: ${business.trim() || "Not specified"}\nMain data source: ${source}\n\nPlease set up my trial and send next steps.`,
    );
  };

  return (
    <section className="g-trial" id="trial" aria-labelledby="trial-title">
      <div className="g-container g-trial__inner">
        <Reveal>
          <div>
            <span className="g-trial__badge"><i />{TRIAL.length} free trial · no card required</span>
            <h2 id="trial-title">{TRIAL.headline.split("free")[0]}<em>free</em>{TRIAL.headline.split("free")[1]}</h2>
            <p className="g-trial__promise">{TRIAL.promise}</p>
            <ul className="g-trial__includes">
              {TRIAL.includes.map((item) => (
                <li key={item}><Icon name="check" size={15} />{item}</li>
              ))}
            </ul>
            <p className="g-trial__terms">{TRIAL.terms}</p>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <div className="g-trial__form">
            {prepared ? (
              <div className="g-trial__ready" role="status">
                <h3>Your trial request is ready.</h3>
                <p>We'll connect one data source and build your first dashboard within {TRIAL.length}. Open your email app, review the message and send it to {ORGANIZATION.email}.</p>
                <a className="button button-primary" href={`mailto:${ORGANIZATION.email}?subject=${encodeURIComponent(`Free ${TRIAL.length} trial - ${business.trim() || "new business"}`)}&body=${encodeURIComponent(prepared)}`}>
                  <Icon name="mail" size={15} /> Open email to send
                </a>
                <p className="g-trial__fine">Nothing is sent until you press send.</p>
              </div>
            ) : (
              <form onSubmit={submit}>
                <h3>Start your free trial</h3>
                <p>Prepare an enquiry and send it using your email app.</p>
                <div className="g-trial__fields">
                  <div className="row2">
                    <label>Your name<input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} placeholder="Your name" /></label>
                    <label>Work email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} placeholder="you@business.com" /></label>
                  </div>
                  <label>Business name<input value={business} onChange={(e) => setBusiness(e.target.value)} autoComplete="organization" maxLength={120} placeholder="Your business" /></label>
                  <label>Where is your data today?
                    <select value={source} onChange={(e) => setSource(e.target.value)}>
                      <option>Spreadsheets / exports</option>
                      <option>POS / till system</option>
                      <option>Booking or CRM tool</option>
                      <option>A database (SQL)</option>
                      <option>Not sure yet</option>
                    </select>
                  </label>
                </div>
                <button type="submit" className="button button-primary">Claim my free trial <Icon name="arrow" size={15} /></button>
                <p className="g-trial__fine">{TRIAL.terms} Read our <Link to="/privacy">Privacy Policy</Link> and <Link to="/terms">Service Terms</Link>.</p>
              </form>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function TrustBand() {
  const trust = [
    { icon: "shield", title: "Your data stays yours", detail: "Exports only - we never ask for passwords. Data is deleted 90 days after an engagement ends, on request or automatically." },
    { icon: "users", title: "Human-reviewed, always", detail: "Every read-out is checked by a person before it reaches you. AI assists; people take responsibility." },
    { icon: "check", title: "Free revision in 3 days", detail: "Not right? Tell us within three days and we revise at no cost. Completed work is yours to keep." },
    { icon: "document", title: "Everything in writing", detail: "Scope, timelines, retention and deletion agreed in writing before a single file changes hands." },
    { icon: "clock", title: "Honest timelines", detail: "Clean data: 1-3 days. Noisy data: 3-7. We say so up front and update you if that changes." },
    { icon: "spark", title: "Work you can explore", detail: "Four project presentations are available to open on MediaFire." },
  ] as const;

  return (
    <section className="g-trust" id="trust" aria-labelledby="trust-title">
      <div className="g-container">
        <Reveal>
          <div style={{ textAlign: "center", marginBottom: 34 }}>
            <span className="g-trial__badge" style={{ background: "#1552bd14", color: "#1552bd" }}><i style={{ background: "#1552bd" }} />Why teams trust Somnagentics</span>
            <h2 id="trust-title" style={{ marginTop: 16, fontSize: "clamp(28px, 3.4vw, 42px)", fontWeight: 750, letterSpacing: "-.05em", color: "var(--navy)" }}>
              Built to be trusted, not just admired.
            </h2>
          </div>
        </Reveal>

        <div className="g-trust__stats">
          {[
            ["3-7", "day free trial"],
            ["4", "project presentations"],
            ["90", "days retention, then deleted"],
            ["100%", "human-reviewed output"],
          ].map(([v, l], i) => (
            <Reveal key={l} delay={i * 70}>
              <div className="g-trust__stat"><strong>{v}</strong><span>{l}</span></div>
            </Reveal>
          ))}
        </div>

        <div className="g-trust__grid">
          {trust.map((card, i) => {
            const Glyph = ({ className }: { className?: string }) => <Icon name={card.icon} className={className} />;
            return (
              <Reveal key={card.title} delay={i * 60}>
                <div className="g-trust__card">
                  <Glyph className="h-5 w-5" />
                  <h3>{card.title}</h3>
                  <p>{card.detail}</p>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal delay={120}>
          <div style={{ marginTop: 30, display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
            {DEMOS.map((demo) => (
              <a key={demo.url} href={demo.url} target="_blank" rel="noopener noreferrer" className="btn btn-white" style={{ fontSize: 11 }}>
                {demo.title} · PowerPoint <Icon name="arrowUp" size={12} />
              </a>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
