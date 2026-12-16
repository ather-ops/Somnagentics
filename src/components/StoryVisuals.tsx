import { useId, useState, type CSSProperties } from "react";
import { Icon } from "./Icon";
import gardenArt from "../../public/images/sky-garden.svg";

export function MiniCover({ variant = 0 }: { variant?: number }) {
  const titles = ["Your next\nbig move.", "Know your\nnumbers.", "Make it\nmeaningful.", "Meet your\nnext chapter.", "Find your\nanswers.", "See what's\nahead."];
  return <span className={`mini-cover mini-cover--${variant}`} aria-hidden="true">
    <span className="mini-cover__edition">atherva automations / field notes</span>
    <strong>{titles[variant % titles.length].split("\n").map((line) => <span key={line}>{line}</span>)}</strong>
    <span className="mini-cover__art">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}</span>
    <span className="mini-cover__footer">A clearer perspective.</span>
  </span>;
}

export function LineChart({ period = 0 }: { period?: number }) {
  const fillId = useId().replace(/:/g, "");
  const d = period ? "M8 115L40 108L74 119L108 90L142 92L176 71L210 81L244 49L278 57L312 30L347 18" : "M8 126L40 112L74 117L108 100L142 105L176 70L210 86L244 62L278 68L312 38L347 29";
  return <svg className="demo-line-chart" key={period} viewBox="0 0 356 150" role="img" aria-label="Illustrative sales trend; sample data only">
    <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#588df8" stopOpacity=".25" /><stop offset="1" stopColor="#588df8" stopOpacity="0" /></linearGradient></defs>
    {[30, 65, 100, 135].map((y) => <path key={y} d={`M8 ${y}H347`} stroke="#e5edfb" strokeWidth="1" />)}
    <path d={`${d}L347 145H8Z`} fill={`url(#${fillId})`} />
    <path d={d} stroke="#275ad3" strokeWidth="2.5" fill="none" strokeLinejoin="round" strokeLinecap="round" className="draw-line" pathLength="1" />
  </svg>;
}

export function ReportPreview({ period = 0, abstract = false }: { period?: number; abstract?: boolean }) {
  const [failed, setFailed] = useState(false);
  return <div className="report-preview">
    <div className="report-preview__cover">
      {abstract ? <span className="report-preview__abstract" aria-hidden="true" /> : <img src={failed ? gardenArt : "https://images.pexels.com/photos/33737110/pexels-photo-33737110.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200"} width="1200" height="627" loading="lazy" decoding="async" onError={() => setFailed(true)} alt="Pink cosmos flowers reaching toward a clear blue sky" />}
      <div><small>YOUR BUSINESS / A CLEARER PICTURE</small><strong>The shape<br />of growth.</strong><span>Illustrative report</span></div>
    </div>
    <div className="report-preview__body"><div><span>Revenue overview</span><strong>{period ? "$138,720" : "$48,210"}<small>Sample data</small></strong></div><LineChart period={period} /><div className="report-preview__axis"><span>Beginning of period</span><span>Today</span></div></div>
  </div>;
}

export function ExportPreview({ downloaded, onDownload }: { downloaded: boolean; onDownload: () => void }) {
  return <div className="export-preview">
    <div className="export-preview__heading"><strong>Your business read-out</strong><Icon name="document" size={18} /></div>
    <div className="export-preview__tabs"><span>Review</span><span>Share</span><span className="active">Export</span></div>
    <button type="button" className="export-preview__file" onClick={onDownload}><span className="file-icon"><Icon name={downloaded ? "check" : "document"} size={21} /></span><span>{downloaded ? "Sample downloaded" : "Download sample report"}<small>CSV / illustrative data</small></span><Icon name="download" size={17} /></button>
    <div className="export-preview__note"><Icon name="shield" size={13} /><span>Your answers. Yours to keep.</span></div>
  </div>;
}