import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";

type Report = {
  id: string;
  report_date: string;
  status: "processing" | "sent" | "failed";
  subject: string | null;
  report_text: string | null;
  sent_at: string | null;
  created_at: string;
  error_code: string | null;
};

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

function statusLabel(status: Report["status"]) {
  if (status === "sent") return "Delivered";
  if (status === "processing") return "Preparing";
  return "Delivery needs attention";
}

export default function ReportHistoryPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/alerti/reports", { credentials: "same-origin" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to load reports.");
      setReports(Array.isArray(payload.reports) ? payload.reports : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load report history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadReports(); }, [loadReports]);

  return <section className="alerti-reports-page">
    <header className="alerti-reports-heading">
      <div>
        <span className="alerti-overline">COMPETITIVE INTELLIGENCE</span>
        <h1>Daily reports<span>.</span></h1>
        <p>Your delivered competitor intelligence, saved in one place.</p>
      </div>
      <button type="button" onClick={() => void loadReports()} disabled={loading}>
        <Icon name="search" size={15} /> Refresh
      </button>
    </header>

    {error && <div className="alerti-reports-error" role="alert">{error}</div>}

    {loading ? <div className="alerti-reports-empty">Loading your report history...</div> :
      reports.length === 0 ? <div className="alerti-reports-empty">
        <Icon name="document" size={28} />
        <h2>No daily reports yet</h2>
        <p>Once daily intelligence delivery is activated, your reports will appear here.</p>
      </div> :
      <div className="alerti-reports-list">
        {reports.map(report => <article className="alerti-report-card" key={report.id}>
          <div className="alerti-report-card__top">
            <div>
              <span className="alerti-report-date">{dateLabel(report.report_date)}</span>
              <h2>{report.subject || "Daily competitor intelligence"}</h2>
              {report.sent_at && <p>Delivered {new Date(report.sent_at).toLocaleString()}</p>}
            </div>
            <span className={`alerti-report-status is-${report.status}`}>
              <i /> {statusLabel(report.status)}
            </span>
          </div>
          {report.status === "sent" && report.report_text ?
            <details className="alerti-report-details">
              <summary>Read full report <Icon name="chevron" size={14} /></summary>
              <div className="alerti-report-copy">{report.report_text}</div>
            </details> :
            report.status === "failed" ?
              <>
                <p className="alerti-report-note">This report could not be delivered. The system can retry it automatically.</p>
                {report.error_code && <p className="alerti-report-note">Failure reason: <strong>{report.error_code}</strong>. A <code>provider_rejected_403</code> code means Resend refused the sender or recipient — verify the ALERTI_FROM_EMAIL domain in Resend.</p>}
              </> :
              <p className="alerti-report-note">Your intelligence report is being prepared.</p>}
        </article>)}
      </div>}
  </section>;
}
