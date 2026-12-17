import { useEffect } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { ORGANIZATION } from "../lib/organization";
import { POLICY_DATE, POLICY_SECTIONS, WEBSITE_PRIVACY_NOTE, policyAsText } from "../lib/policy";
import { downloadText } from "../utils/download";

export default function PolicyDocument({ kind }: { kind: "privacy" | "terms" }) {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const target = params.get("section");

  useEffect(() => {
    if (!target) return;
    const timer = window.setTimeout(() => document.getElementById(`policy-${target}`)?.scrollIntoView({ block: "start", behavior: "auto" }), 80);
    return () => clearTimeout(timer);
  }, [target, pathname]);

  const jump = (id: string) => {
    const element = document.getElementById(`policy-${id}`);
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return <div className="policy-plain">
    <header className="policy-plain__hero">
      <span>{kind === "privacy" ? "PRIVACY POLICY" : "SERVICE TERMS"}</span>
      <h1>Privacy Policy<br />&amp; Service Terms.</h1>
      <p>How Somnagentics handles your information, delivers work and supports your business. Our published policy, in one place.</p>
      <div className="policy-plain__actions"><button type="button" className="button button-primary" onClick={() => downloadText("somnagentics-privacy-policy-and-service-terms.txt", policyAsText())}><Icon name="download" size={15} />Save policy</button><a className="button button-outline" href={`mailto:${ORGANIZATION.email}?subject=${encodeURIComponent("Question about Somnagentics Privacy Policy & Service Terms")}`}>Ask a policy question</a></div>
      <p className="policy-plain__date">Effective and last updated: {POLICY_DATE} · India / 2026</p>
    </header>
    <div className="policy-plain__content">
      <div className="policy-layout">
        <aside className="policy-sidebar">
          <p>IN THIS DOCUMENT</p>
          <nav aria-label="Policy table of contents">{POLICY_SECTIONS.map((section) => <button key={section.id} type="button" onClick={() => jump(section.id)}><span>{section.number}</span>{section.title}</button>)}</nav>
          <a href={`mailto:${ORGANIZATION.email}`}><Icon name="mail" size={14} />{ORGANIZATION.email}</a>
        </aside>
        <article className="policy-document">
          <dl className="policy-organization"><div><dt>Company name</dt><dd>Somnagentics</dd></div><div><dt>Website</dt><dd>Domain to be confirmed</dd></div><div><dt>Email</dt><dd><a href={`mailto:${ORGANIZATION.email}`}>{ORGANIZATION.email}</a></dd></div><div><dt>Operations</dt><dd>{ORGANIZATION.hours}</dd></div></dl>
          {POLICY_SECTIONS.map((section) => <section id={`policy-${section.id}`} key={section.id} tabIndex={-1} className="policy-section">
            <h2><span>{section.number}</span>{section.title}</h2>
            {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
            {section.groups?.map((group) => <div className="policy-subsection" key={group.title}><h3>{group.title}</h3><ul>{group.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul></div>)}
            {section.table && <div className="policy-table-wrap"><table><thead><tr>{section.table.headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead><tbody>{section.table.rows.map((row) => <tr key={row[0]}>{row.map((cell, index) => index === 0 ? <th key={cell} scope="row">{cell}</th> : <td key={index}>{cell}</td>)}</tr>)}</tbody></table></div>}
            {section.id === "retention" && <a className="policy-action" href={`mailto:${ORGANIZATION.email}?subject=${encodeURIComponent("Data deletion request")}&body=${encodeURIComponent("Hello Somnagentics team,\n\nI would like to request deletion of my data.\n\nBusiness or project reference:\nContact email:\n\nPlease confirm the next steps.")}`}><Icon name="mail" size={14} />Request deletion by email</a>}
          </section>)}
          <aside className="policy-site-note"><h3>About this website and project downloads</h3><p>{WEBSITE_PRIVACY_NOTE}</p></aside>
          <p className="policy-copyright">&copy; 2026 Somnagentics. All rights reserved.</p>
          <Link to={kind === "privacy" ? "/terms" : "/privacy"} className="pg-inline-link">{kind === "privacy" ? "Service terms" : "Privacy policy"}<Icon name="arrow" size={14} /></Link>
        </article>
      </div>
    </div>
    <section className="policy-plain__closing"><h2>Questions before we begin?</h2><p>Talk to our team at {ORGANIZATION.email}. We operate {ORGANIZATION.hours}.</p><div className="policy-plain__actions"><Link to="/contact" className="button button-primary">Contact Somnagentics</Link><Link to="/faq" className="button button-outline">Frequently asked questions</Link></div></section>
  </div>;
}