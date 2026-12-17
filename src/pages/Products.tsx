import { Link } from "react-router-dom";
import { Band, CtaBand } from "../components/Layout";
import { Icon } from "../components/Icon";
import { ORGANIZATION } from "../lib/organization";

export function ProductDetails({ product }: { product: "alerti" | "marketify" }) {
  const alerti = product === "alerti";
  const faqs = alerti ? [
    ["Is Alerti available now?", "No. Alerti is in development; no launch date or pricing has been announced."],
    ["What is it intended to monitor?", "The planned scope is publicly accessible Shopify product catalogs, including price, stock and new-product changes."],
    ["How will alerts work?", "Scheduled checks, summaries and Telegram notifications are planned features, not currently available services."],
  ] : [
    ["Is Syndock available now?", "Syndock is in development. Features, integrations and availability have not been announced."],
    ["Where is the code?", "The project is intended to be open source, but a public repository and documentation have not yet been announced."],
    ["Can I suggest a feature?", "Yes. Use the feature-request form to share an idea with the team."],
  ];
  return <>
    <Band title="Road ahead" lead="A direction for development, not a commitment to dates or feature availability.">
      <div className="product-roadmap">{(alerti ? [["01", "Catalog monitoring", "Explore scheduled checks for public product listings."], ["02", "Meaningful changes", "Plan summaries of price, stock and product changes."], ["03", "Notifications", "Explore Telegram delivery and useful alert controls."]] : [["01", "Foundations", "Define architecture, documentation and project scope."], ["02", "Human review", "Explore research and content workflows with human approval."], ["03", "Community", "Prepare a public code repository and contribution guidance when ready."]]).map(([n,title,text]) => <article key={n}><span>{n}</span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </Band>
    <Band tone="raised" title="Questions and answers"><div className="pg-faq">{faqs.map(([q,a]) => <details key={q}><summary>{q}<Icon name="plus" size={16} /></summary><p>{a}</p></details>)}</div></Band>
    {alerti ? <Band title="Interested in Alerti?" lead="Request updates by email. This opens your email app; you are not added to a list automatically."><a className="button button-primary" href={`mailto:${ORGANIZATION.email}?subject=${encodeURIComponent("Alerti updates request")}&body=${encodeURIComponent("Hello Somnagentics team,\n\nPlease contact me with updates about Alerti Intelligence.\n\nThank you.")}`}>Request Alerti updates <Icon name="arrow" size={15} /></a><p className="product-note">Only send the email if you want the team to contact you. See our <Link to="/privacy">privacy policy</Link>.</p></Band> : <Band title="Code and documentation" lead="Syndock is intended to be open source. Public repository and documentation links will be shared when they are available."><p className="product-note">No public code or docs have been announced yet. <Link to="/contact">Contact the team</Link> for questions.</p></Band>}
    <CtaBand title="Want to learn more?" lead="Talk to the team about the product and your use case." primary={{ label: "Contact the team", to: "/contact" }} secondary={{ label: "All services", to: "/services" }} />
  </>;
}
