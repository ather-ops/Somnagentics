import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";

type Preferences = {
  showPriceDrops: boolean;
  showPriceIncreases: boolean;
  showStockChanges: boolean;
  showFirstDetected: boolean;
  compactDashboard: boolean;
  reducedMotion: boolean;
};
const KEY = "alerti_dashboard_preferences";
const defaults: Preferences = { showPriceDrops: true, showPriceIncreases: true, showStockChanges: true, showFirstDetected: true, compactDashboard: false, reducedMotion: false };
function readPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { ...defaults, ...stored };
  } catch { return defaults; }
}
function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="alerti-setting-row"><span><strong>{label}</strong><small>{description}</small></span><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} /><i aria-hidden="true" /></label>;
}
export default function SettingsPage() {
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setPreferences(readPreferences()); }, []);
  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("alerti:preferences-updated", { detail: next }));
    setSaved(true);
  }
  function reset() {
    setPreferences(defaults);
    localStorage.setItem(KEY, JSON.stringify(defaults));
    window.dispatchEvent(new CustomEvent("alerti:preferences-updated", { detail: defaults }));
    setSaved(true);
  }
  return <section className="alerti-dashboard-page alerti-settings-page">
    <header className="alerti-dashboard-heading"><div><span className="alerti-overline">PERSONAL WORKSPACE</span><h1>Settings<span>.</span></h1><p>Choose how Alerti displays activity and how your dashboard feels.</p></div><span className="alerti-settings-saved"><i /> Preferences save automatically</span></header>
    <section className="alerti-dashboard-panel"><div className="alerti-dashboard-panel__heading"><div><span className="alerti-overline">ALERT PREFERENCES</span><h2>Show these change types</h2><p>These switches filter the Alerts page only. They do not change email delivery.</p></div><Icon name="bell" size={20} /></div>
      <Toggle label="Price drops" description="Show products whose observed price decreased." checked={preferences.showPriceDrops} onChange={v => update("showPriceDrops", v)} />
      <Toggle label="Price increases" description="Show products whose observed price increased." checked={preferences.showPriceIncreases} onChange={v => update("showPriceIncreases", v)} />
      <Toggle label="Stock changes" description="Show products that moved in or out of stock." checked={preferences.showStockChanges} onChange={v => update("showStockChanges", v)} />
      <Toggle label="First detected products" description="Show products first observed by Alerti." checked={preferences.showFirstDetected} onChange={v => update("showFirstDetected", v)} />
    </section>
    <section className="alerti-dashboard-panel"><div className="alerti-dashboard-panel__heading"><div><span className="alerti-overline">DISPLAY</span><h2>Dashboard experience</h2><p>These preferences apply in this browser on this device.</p></div><Icon name="settings" size={20} /></div>
      <Toggle label="Compact dashboard" description="Reduce spacing in dashboard panels and activity lists." checked={preferences.compactDashboard} onChange={v => update("compactDashboard", v)} />
      <Toggle label="Reduce motion" description="Limit non-essential transitions and animated effects." checked={preferences.reducedMotion} onChange={v => update("reducedMotion", v)} />
    </section>
    <section className="alerti-dashboard-panel alerti-settings-workspace"><div><span className="alerti-overline">BETA WORKSPACE</span><h2>Workspace status</h2><p>Your private workspace remains in beta. Store monitoring and daily report delivery are managed from their existing pages.</p></div><div className="alerti-settings-status"><i /> Private beta active</div></section>
    <div className="alerti-settings-footer"><span role="status">{saved ? "Preferences saved on this device." : "Your current preferences are loaded."}</span><button type="button" onClick={reset}>Reset preferences</button></div>
  </section>;
}
