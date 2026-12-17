import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "./Icon";
import { downloadText } from "../utils/download";
import type { Article } from "../lib/content";

const VIEWS = [
  { label: "Overview", total: "$48,210", change: "+18.2%", chart: "Revenue trend", values: [19,24,21,29,27,41,34,45,47,44,57,64] },
  { label: "Sales", total: "$48,210", change: "+18.2%", chart: "Sales this period", values: [15,20,26,23,28,32,39,32,48,51,59,64] },
  { label: "Customers", total: "1,284", change: "+9.6%", chart: "Returning customers", values: [20,28,25,38,32,41,39,51,49,61,63,70] },
  { label: "Products", total: "86", change: "+6.1%", chart: "Product performance", values: [28,24,32,26,38,40,33,51,43,50,63,68] },
] as const;

export default function Dashboard({ onAsk, onDetails }: { onAsk: () => void; onDetails: (article: Article) => void }) {
  const [active, setActive] = useState(0);
  const [period, setPeriod] = useState("30");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId().replace(/:/g, "");
  const view = VIEWS[active];
  const values = view.values.map((value, index) => period === "90" ? value + (index % 3) * 7 : value);
  const points = values.map((value, index) => [12 + index * 25, 107 - value]);
  const line = points.map(([x,y], index) => `${index ? "L" : "M"}${x},${y}`).join(" ");
  const total = period === "30" ? view.total : ["$138,720", "$138,720", "3,502", "112"][active];
  const changeTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = event.key === "ArrowRight" ? (index + 1) % VIEWS.length : event.key === "ArrowLeft" ? (index + VIEWS.length - 1) % VIEWS.length : event.key === "Home" ? 0 : event.key === "End" ? VIEWS.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault(); setActive(next); tabs.current[next]?.focus();
  };
  const exportReport = () => downloadText("somnagentics-sample-report.csv", [`Somnagentics sample report - ${view.label}`, `Period,${period} days`, "Important,Illustrative data only; not a live customer account", "Point,Value", ...values.map((value,index) => `${index + 1},${value}`)].join("\n"), "text/csv;charset=utf-8");
  return <div className="sample-dashboard" id="dashboard" role="region" aria-label="Interactive Somnagentics sample dashboard">
    <div className="sample-dashboard__heading"><div><span>INTERACTIVE DEMO · SAMPLE DATA</span><h3>Explore the numbers.</h3><p>Choose a view and a period to explore illustrative data.</p></div><button type="button" onClick={exportReport} className="sample-dashboard__action"><Icon name="download" size={16} /> Export CSV</button></div>
    <div className="sample-dashboard__controls"><div className="sample-dashboard__tabs" role="tablist" aria-label="Dashboard categories">{VIEWS.map((item,index) => <button key={item.label} id={`${id}-tab-${index}`} ref={el => { tabs.current[index] = el; }} type="button" role="tab" aria-selected={active === index} aria-controls={`${id}-panel`} tabIndex={active === index ? 0 : -1} onClick={() => setActive(index)} onKeyDown={event => changeTab(event,index)}>{item.label}</button>)}</div><label>Period <select value={period} onChange={event => setPeriod(event.target.value)}><option value="30">30 days</option><option value="90">90 days</option></select></label></div>
    <div className="sample-dashboard__data" id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${active}`}><div className="sample-dashboard__metric"><span>{view.chart}</span><strong>{total}</strong><small>{view.change} · illustrative change</small><p>Last {period} days</p><button type="button" onClick={() => onDetails({ label:"SAMPLE WORKSPACE", title:view.chart, intro:`You are exploring the ${view.label.toLowerCase()} view of an illustrative Somnagentics dashboard.`, paragraphs:["The data shown is created for this demonstration. It is not customer data and does not represent a promised business outcome.", "Use the category tabs and period selector to explore different views, or download the sample CSV. A real engagement starts with your business questions and an agreed data scope."] })}>About this demo →</button></div><div className="sample-dashboard__chart"><svg viewBox="0 0 300 126" role="img" aria-label={`${view.chart}: illustrative trend over ${period} days`}><defs><linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff8c43" stopOpacity=".35"/><stop offset="1" stopColor="#ff8c43" stopOpacity="0"/></linearGradient></defs>{[26,58,90].map(y=><line key={y} x1="12" x2="287" y1={y} y2={y} stroke="#594034" strokeDasharray="3 5"/>)}<path d={`${line} L287,113 L12,113Z`} fill={`url(#${id}-fill)`}/><path d={line} stroke="#ff8c43" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/><circle cx={points[points.length-1][0]} cy={points[points.length-1][1]} r="3" fill="#ffad72"/><text x="12" y="124">Day 1</text><text x="248" y="124">Day {period}</text></svg><small>Illustrative trend, not live business data</small></div></div>
    <div className="sample-dashboard__foot"><span>Sample data only. No customer account is connected.</span><button type="button" onClick={onAsk}>Ask Alyxa about the demo →</button></div>
  </div>;
}
