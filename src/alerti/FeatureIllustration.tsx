import { Icon, type IconName } from "../components/Icon";

const VIEWS: Record<string, { title: string; icon: IconName; rows: [string, string][] }> = {
  stores: { title: "Storefront overview", icon: "box", rows: [["Public catalog", "Example"], ["Store details", "Example"], ["Monitoring status", "Preview"]] },
  products: { title: "Product overview", icon: "document", rows: [["Product listing", "Example"], ["New item", "Example"], ["Catalog detail", "Preview"]] },
  prices: { title: "Price activity", icon: "chart", rows: [["Price movement", "Example"], ["Observed price", "Example"], ["Change history", "Preview"]] },
  stock: { title: "Availability", icon: "search", rows: [["Product status", "Example"], ["Availability", "Example"], ["Stock changes", "Preview"]] },
  insights: { title: "Change summary", icon: "spark", rows: [["Catalog activity", "Example"], ["Summary", "Example"], ["Observations", "Preview"]] },
  alerts: { title: "Updates", icon: "mail", rows: [["Product change", "Example"], ["Notification", "Example"], ["Delivery", "Preview"]] },
  schedules: { title: "Monitoring schedule", icon: "clock", rows: [["Next check", "Example"], ["Frequency", "Example"], ["Schedule", "Preview"]] },
};

export default function FeatureIllustration({ slug }: { slug: string }) {
  const view = VIEWS[slug] ?? VIEWS.products;
  return <div className="al-feature-art" role="img" aria-label={`Illustrative ${view.title.toLowerCase()} interface with example data`}>
    <span className="al-feature-art__shape al-feature-art__shape--one" /><span className="al-feature-art__shape al-feature-art__shape--two" />
    <div className="al-feature-art__window"><div className="al-feature-art__bar"><i /><i /><i /><span>ALERTI · EXAMPLE</span></div>
      <div className="al-feature-art__head"><div><small>WORKSPACE PREVIEW</small><strong>{view.title}</strong></div><b><Icon name={view.icon} size={19} /></b></div>
      <div className="al-feature-art__rows">{view.rows.map(([name, label]) => <div key={name}><span><i />{name}</span><small>{label}</small></div>)}</div>
      <div className="al-feature-art__foot"><span>Illustrative interface</span><span>Not live data</span></div>
    </div>
  </div>;
}
