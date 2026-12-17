import { useId, useRef, useState, type KeyboardEvent } from "react";
import Brand from "./Brand";
import Photo from "./Photo";
import { Icon, type IconName } from "./Icon";
import { downloadText } from "../utils/download";
import type { Article } from "../lib/content";

const VIEWS = [
  { label: "Overview", icon: "home", total: "$48,210", change: "+18.2%", chart: "Revenue trend", photo: "workspace", title: "Your business. In focus.", values: [19, 24, 21, 29, 27, 41, 34, 45, 47, 44, 57, 64] },
  { label: "Sales", icon: "chart", total: "$48,210", change: "+18.2%", chart: "Sales this period", photo: "owner", title: "See what is driving sales.", values: [15, 20, 26, 23, 28, 32, 39, 32, 48, 51, 59, 64] },
  { label: "Customers", icon: "users", total: "1,284", change: "+9.6%", chart: "Returning customers", photo: "owner", title: "Know your customers better.", values: [20, 28, 25, 38, 32, 41, 39, 51, 49, 61, 63, 70] },
  { label: "Products", icon: "box", total: "86", change: "+6.1%", chart: "Product performance", photo: "desk", title: "Make every product count.", values: [28, 24, 32, 26, 38, 40, 33, 51, 43, 50, 63, 68] },
] as const;

export default function Dashboard({ onAsk, onDetails }: { onAsk: () => void; onDetails: (article: Article) => void }) {
  const [active, setActive] = useState(0);
  const [period, setPeriod] = useState("30");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const fillId = useId().replace(/:/g, "");
  const view = VIEWS[active];
  const values = view.values.map((value, index) => period === "90" ? value + (index % 3) * 7 : value);
  const points = values.map((value, index) => [12 + index * 25, 107 - value]);
  const line = points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const total = period === "30" ? view.total : ["$138,720", "$138,720", "3,502", "112"][active];

  const changeTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = event.key === "ArrowRight" ? (index + 1) % 4 : event.key === "ArrowLeft" ? (index + 3) % 4 : event.key === "Home" ? 0 : event.key === "End" ? 3 : -1;
    if (next < 0) return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  const exportReport = () => {
    const rows = [`Somnagentics sample report - ${view.label}`, `Period,${period} days`, "Important,Illustrative data only; not a live customer account", "Point,Value", ...values.map((value, index) => `${index + 1},${value}`)];
    downloadText("somnagentics-sample-report.csv", rows.join("\n"), "text/csv;charset=utf-8");
  };

  return (
    <div className="dashboard" id="dashboard" role="region" aria-label="Interactive Somnagentics sample dashboard">
      <nav className="dashboard-rail" aria-label="Demo workspace views">
        <Brand markOnly />
        {VIEWS.map((item, index) => <button type="button" key={item.label} aria-label={`Show ${item.label.toLowerCase()}`} aria-pressed={active === index} onClick={() => setActive(index)}><Icon name={item.icon} size={18} /></button>)}
        <button type="button" onClick={onAsk} aria-label="Ask Alyxa"><Icon name="bot" size={18} /></button>
        <span className="rail-spacer" />
        <button type="button" onClick={exportReport} aria-label="Download sample CSV report"><Icon name="download" size={17} /></button>
      </nav>

      <aside className="dashboard-sidebar">
        <div className="metric-dark">
          <div className="metric-dark__heading"><span>{active === 2 ? "Customers" : active === 3 ? "Products" : "Total revenue"}</span><span className="metric-icon"><Icon name={view.icon as IconName} size={17} /></span></div>
          <strong className="metric-total" key={`${active}-${period}`}>{total}</strong>
          <p>Last {period} days</p>
          <div className="metric-divider" />
          <div className="metric-mini"><Icon name="chart" size={16} /><div><span>Growth</span><b>{view.change}</b></div><small>Sample</small></div>
          <div className="metric-mini"><Icon name="users" size={16} /><div><span>Repeat rate</span><b>42.0%</b></div><small>+6.0%</small></div>
          <div className="metric-mini"><Icon name="box" size={16} /><div><span>Avg. order</span><b>$86.00</b></div><small>+4.2%</small></div>
          <button type="button" onClick={exportReport} className="metric-report">Download report <Icon name="arrowUp" size={12} /></button>
        </div>
        <div className="metric-dark metric-goal">
          <h4>Sales overview</h4><p>A snapshot of your momentum.</p>
          <div className="mini-bars" aria-hidden="true">{[28, 45, 33, 59, 48, 72, 64, 84, 69, 92].map((height, index) => <span key={index} style={{ height: `${height}%` }} />)}</div>
          <div className="metric-goal__footer"><strong>73%</strong><span>of sample target</span></div>
        </div>
      </aside>

      <div className="dashboard-main">
        <div className="dashboard-topline">
          <div><h3>{view.title}</h3><p>Make your next decision a better one.</p></div>
          <div className="dashboard-top-actions"><span className="sample-label">Sample data</span><button type="button" className="icon-button" onClick={exportReport} aria-label="Export this sample view"><Icon name="download" size={17} /></button><button type="button" className="workspace-avatar" onClick={onAsk} aria-label="Ask Alyxa about this sample dashboard"><Icon name="bot" size={16} /></button></div>
        </div>
        <div className="dashboard-controls">
          <div className="dashboard-tabs" role="tablist" aria-label="Dashboard categories">
            {VIEWS.map((item, index) => <button key={item.label} id={`workspace-tab-${index}`} ref={(element) => { tabs.current[index] = element; }} type="button" role="tab" aria-selected={active === index} aria-controls="workspace-panel" tabIndex={active === index ? 0 : -1} onClick={() => setActive(index)} onKeyDown={(event) => changeTab(event, index)}>{item.label}</button>)}
          </div>
          <label className="dashboard-period"><span className="sr-only">Report period</span><select value={period} onChange={(event) => setPeriod(event.target.value)}><option value="30">30 days</option><option value="90">90 days</option></select></label>
        </div>

        <div id="workspace-panel" role="tabpanel" aria-labelledby={`workspace-tab-${active}`}>
          <div className="dashboard-panels">
            <button type="button" className="workspace-photo" onClick={() => onDetails({ label: "SAMPLE WORKSPACE", title: view.title, intro: `You are exploring the ${view.label.toLowerCase()} view of an illustrative Somnagentics dashboard.`, paragraphs: ["The data shown is created for this demonstration. It is not customer data and does not represent a promised business outcome.", "Use the category tabs and the period selector to explore different views, or download the sample CSV. A real engagement starts with your own business questions and an agreed data scope."] })}>
              <Photo key={view.photo} name={view.photo} eager />
              <span className="workspace-photo__shade" />
              <span className="workspace-photo__top"><span>WORKSPACE</span><span className="photo-demo">Demo view</span></span>
              <span className="workspace-photo__bottom"><span><strong>A clearer perspective</strong><small>Your business, understood.</small></span><span className="photo-open"><Icon name="arrowUp" size={17} /></span></span>
            </button>
            <div className="workspace-chart">
              <div className="workspace-chart__heading"><span>{view.chart}</span><Icon name="chart" size={15} /></div>
              <strong>{total}<small>{view.change}</small></strong>
              <svg key={`${active}-${period}`} viewBox="0 0 300 126" role="img" aria-label={`${view.chart}: illustrative increasing trend over ${period} days`}>
                <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#78a6ec" stopOpacity=".25" /><stop offset="1" stopColor="#78a6ec" stopOpacity="0" /></linearGradient></defs>
                {[26, 58, 90].map((y) => <line key={y} x1="12" x2="287" y1={y} y2={y} stroke="#e8e8e8" strokeDasharray="3 5" />)}
                <path d={`${line} L287,113 L12,113Z`} fill={`url(#${fillId})`} />
                <path className="chart-stroke" d={line} pathLength="1" stroke="#285db7" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r="3" fill="#285db7" />
                <text x="12" y="124">Day 1</text><text x="255" y="124">Day {period}</text>
              </svg>
              <div className="chart-caption"><span className="chart-dot" /> Illustrative trend</div>
            </div>
          </div>
          <div className="dashboard-bottom-title"><h4>Your next steps</h4><span>With Alyxa <Icon name="bot" size={13} /></span></div>
          <div className="dashboard-nextsteps">
            <div><span className="step-icon"><Icon name="database" size={17} /></span><span><strong>Bring your data</strong><small>Start with a spreadsheet</small></span></div>
            <div><span className="step-icon"><Icon name="target" size={17} /></span><span><strong>Find your focus</strong><small>Choose a business question</small></span></div>
            <div className="nextstep-alyxa"><span className="step-icon"><Icon name="bot" size={17} /></span><span><strong>Meet Alyxa</strong><small>Your service guide</small></span></div>
          </div>
        </div>
      </div>
    </div>
  );
}