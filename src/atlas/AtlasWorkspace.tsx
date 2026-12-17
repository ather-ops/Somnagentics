import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Icon, type IconName } from "../components/Icon";
import AtlasMotion from "./AtlasMotion";
import { AtlasMark } from "./art";
import AtlasAgent from "./AtlasAgent";
import { atlasConnected, requestTestDigest } from "./api";
import { NAV_ITEMS, clock, countdown, nextDigest, type AtlasJob } from "./data";
import { AtlasProvider, STAGES, useAtlas } from "./store";

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

function Shell() {
  const { unread, profile, profileSaved } = useAtlas();
  useEffect(() => { document.title = "Rolevity workspace | Somnagentics"; }, []);
  return (
    <div className="atlas-app">
      <AtlasMotion />
      <aside className="atw-side">
        <Link to="/rolevity" className="at-brand" aria-label="Back to Rolevity"><AtlasMark /><span>rolevity</span></Link>
        <small className="atw-side__by">by Somnagentics</small>
        <div className="atw-side__state"><i />{atlasConnected ? "Connected" : "Preview workspace"}</div>
        <nav className="atw-nav" aria-label="Rolevity workspace">
          {NAV_ITEMS.map(item => (
            <NavLink key={item.to} to={item.to} end={"end" in item ? item.end : false} className={({ isActive }) => (isActive ? "is-active" : "")}>
              <Icon name={item.icon as IconName} size={17} />
              <span>{item.label}</span>
              {item.label === "Alerts" && unread > 0 && <b className="atw-badge" aria-label={`${unread} unread`}>{unread}</b>}
            </NavLink>
          ))}
        </nav>
        <div className="atw-side__foot">
          <p>{profileSaved ? `Preview profile: ${profile.name || "preview user"}` : "No profile yet. Start with the setup agent."}</p>
          <Link to="/rolevity">Back to Rolevity</Link>
        </div>
      </aside>
      <main className="atw-main"><Outlet /></main>
    </div>
  );
}

export function AtlasWorkspace() {
  return <AtlasProvider><Shell /></AtlasProvider>;
}

function PreviewNotice() {
  if (atlasConnected) return null;
  return <div className="atw-notice"><Icon name="info" size={18} /><p><strong>Preview with sample data.</strong> Jobs, scores and alerts below are illustrative. Changes, including any name or email you enter, are stored in this browser. Do not enter sensitive information. No jobs are matched or emails sent.</p></div>;
}

function Head({ kicker, title, lead, right }: { kicker: string; title: string; lead: string; right?: ReactNode }) {
  return <header className="atw-head"><div><span className="atw-kicker">{kicker}</span><h1>{title}</h1><p>{lead}</p></div>{right}</header>;
}

/* ---------------------------- Overview ---------------------------- */

export function OverviewPage() {
  const { profile, profileSaved, matches, alerts, stages, completeness, paused } = useAtlas();
  const now = useNow();
  const next = nextDigest(now);
  const strong = matches.filter(m => m.status === "Strong match").length;
  const avg = Math.round(matches.reduce((n, m) => n + m.score, 0) / Math.max(1, matches.length));
  const applied = Object.values(stages).filter(s => s !== "Saved").length;
  return (
    <section className="atw-page">
      <Head kicker="Overview" title={profileSaved && profile.name ? `Hello, ${profile.name.split(" ")[0]}` : "Welcome to Rolevity"} lead="Explore illustrative matches, alerts and a sample digest schedule." right={<span className={`atw-pill ${paused ? "" : "is-live"}`}><i />{paused ? "Digests paused" : "Digest schedule preview"}</span>} />
      <PreviewNotice />
      <div className="atw-tiles">
        <article className="atw-tile atw-tile--pink"><span>New matches</span><strong>{matches.length}</strong><small>{strong} strong</small></article>
        <article className="atw-tile atw-tile--yellow"><span>Average score</span><strong>{avg}<em>%</em></strong><small>Sample data</small></article>
        <article className="atw-tile atw-tile--blue"><span>Example schedule</span><strong>{clock(next)}</strong><small>in {countdown(next, now)}</small></article>
        <article className="atw-tile atw-tile--green"><span>Applications</span><strong>{applied}</strong><small>{Object.keys(stages).length} tracked</small></article>
      </div>
      <div className="atw-grid2">
        <article className="atw-card">
          <div className="atw-card__head"><h2>Top matches</h2><Link to="/rolevity/app/matches">View all</Link></div>
          {matches.slice(0, 4).map(j => <MiniJob key={j.id} job={j} />)}
        </article>
        <div className="atw-stack">
          <article className="atw-card">
            <div className="atw-card__head"><h2>Profile</h2><span>{completeness} percent</span></div>
            <div className="atw-progress" role="progressbar" aria-valuenow={completeness} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completeness"><u style={{ width: `${completeness}%` }} /></div>
            <p className="atw-muted">{completeness >= 100 ? "Your profile is complete." : "Add sample details to explore the interface. Matches are not calculated from them."}</p>
            <Link to="/rolevity/app/agent" className="atw-btn atw-btn--dark">{profileSaved ? "Update with the agent" : "Start setup"}</Link>
          </article>
          <article className="atw-card">
            <div className="atw-card__head"><h2>Recent alerts</h2><Link to="/rolevity/app/alerts">All alerts</Link></div>
            {alerts.slice(0, 3).map(a => <div key={a.id} className="atw-line"><i className={`atw-kind atw-kind--${a.kind}`} /><div><strong>{a.title}</strong><small>{a.time}</small></div></div>)}
          </article>
        </div>
      </div>
    </section>
  );
}

function MiniJob({ job }: { job: AtlasJob }) {
  return (
    <div className="atw-mini">
      <span className="atw-score">{job.score}</span>
      <div><strong>{job.title}</strong><small>{job.company}, {job.location}</small></div>
      <em className={job.verification === "Example only" ? "is-ok" : "is-review"}>{job.verification}</em>
    </div>
  );
}

/* ---------------------------- Matches ---------------------------- */

export function MatchesPage() {
  const { matches, stages, setStage, profile } = useAtlas();
  const [filter, setFilter] = useState<"All" | "Strong match" | "Potential match">("All");
  const [q, setQ] = useState("");
  const list = matches.filter(m => (filter === "All" || m.status === filter) && `${m.title} ${m.company} ${m.location}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="atw-page">
      <Head kicker="Matches" title="Matched jobs" lead={`Showing illustrative sample jobs and scores; these are not calculated from your profile. Your email threshold is ${profile.threshold} percent.`} />
      <PreviewNotice />
      <div className="atw-toolbar">
        <div className="atw-filters" role="group" aria-label="Filter by match type">
          {(["All", "Strong match", "Potential match"] as const).map(f => <button key={f} type="button" className={filter === f ? "is-on" : ""} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
        </div>
        <label className="atw-search"><Icon name="search" size={15} /><span className="sr-only">Search matches</span><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search title, company, city" /></label>
      </div>
      <div className="atw-joblist">
        {list.map(j => (
          <article key={j.id} className="atw-job">
            <div className="atw-job__top">
              <span className="atw-score atw-score--lg">{j.score}</span>
              <div><h2>{j.title}</h2><p>{j.company} · {j.location} · {j.type} · {j.posted}</p></div>
              <em className={j.verification === "Example only" ? "is-ok" : "is-review"}>{j.verification}</em>
            </div>
            <p className="atw-job__why">{j.why}</p>
            <div className="atw-pills"><b>Matching</b>{j.matching.map(m => <span key={m} className="atw-p atw-p--good">{m}</span>)}</div>
            <div className="atw-pills"><b>Gaps</b>{j.gaps.map(m => <span key={m} className="atw-p atw-p--gap">{m}</span>)}</div>
            <div className="atw-job__actions">
              {stages[j.id] ? <span className="atw-stage">{stages[j.id]}</span> : <button type="button" className="atw-btn" onClick={() => setStage(j.id, "Saved")}>Save</button>}
              {stages[j.id] === "Saved" && <button type="button" className="atw-btn atw-btn--dark" onClick={() => setStage(j.id, "Applied")}>Mark as applied</button>}
              {stages[j.id] && <button type="button" className="atw-btn" onClick={() => setStage(j.id, null)}>Remove</button>}
              <span className="atw-muted">Sample listing, no real link</span>
            </div>
          </article>
        ))}
        {list.length === 0 && <div className="atw-empty"><Icon name="search" size={22} /><p>No matches for that filter.</p></div>}
      </div>
    </section>
  );
}

/* ---------------------------- Alerts ---------------------------- */

export function AlertsPage() {
  const { alerts, read, markRead, markAllRead, unread } = useAtlas();
  return (
    <section className="atw-page">
      <Head kicker="Alerts" title="Notifications" lead="Digests, high matches and system notices." right={<button type="button" className="atw-btn" onClick={markAllRead} disabled={unread === 0}>Mark all as read</button>} />
      <PreviewNotice />
      <div className="atw-feed">
        {alerts.map(a => {
          const isRead = read.includes(a.id);
          return (
            <article key={a.id} className={`atw-alert ${isRead ? "" : "is-unread"}`}>
              <i className={`atw-kind atw-kind--${a.kind}`} />
              <div><h2>{a.title}</h2><p>{a.body}</p><small>{a.time}</small></div>
              {!isRead && <button type="button" className="atw-btn" onClick={() => markRead(a.id)}>Mark read</button>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

/* ---------------------------- Applications ---------------------------- */

export function ApplicationsPage() {
  const { jobs, stages, setStage } = useAtlas();
  const tracked = jobs.filter(j => stages[j.id]);
  const move = (id: string, dir: 1 | -1) => {
    const cur = stages[id]; if (!cur) return;
    const i = STAGES.indexOf(cur) + dir;
    if (i >= 0 && i < STAGES.length) setStage(id, STAGES[i]);
  };
  return (
    <section className="atw-page">
      <Head kicker="Applications" title="Application tracker" lead="Rolevity never applies for you. Record what you do and move it along." />
      <PreviewNotice />
      {tracked.length === 0 && <div className="atw-empty"><Icon name="document" size={22} /><p>Nothing tracked yet. Save a job from Matches to start.</p><Link to="/rolevity/app/matches" className="atw-btn atw-btn--dark">Browse matches</Link></div>}
      <div className="atw-kanban">
        {STAGES.map(stage => (
          <div key={stage} className="atw-kcol">
            <h2>{stage}<span>{tracked.filter(j => stages[j.id] === stage).length}</span></h2>
            {tracked.filter(j => stages[j.id] === stage).map(j => (
              <article key={j.id} className="atw-kcard">
                <strong>{j.title}</strong><small>{j.company}</small>
                <div>
                  <button type="button" aria-label={`Move ${j.title} back`} onClick={() => move(j.id, -1)} disabled={stage === "Saved"}><Icon name="left" size={13} /></button>
                  <button type="button" aria-label={`Move ${j.title} forward`} onClick={() => move(j.id, 1)} disabled={stage === "Offer"}><Icon name="arrow" size={13} /></button>
                  <button type="button" aria-label={`Remove ${j.title}`} onClick={() => setStage(j.id, null)}><Icon name="close" size={13} /></button>
                </div>
              </article>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------- Schedule ---------------------------- */

export function SchedulePage() {
  const { paused, setPaused, profile, setProfile } = useAtlas();
  const now = useNow();
  const [msg, setMsg] = useState("");
  const runs = [0, 1, 2, 3].map(i => nextDigest(now, i));
  return (
    <section className="atw-page">
      <Head kicker="Digest schedule" title="Every 6 hours" lead="Digests are planned for 00:00, 06:00, 12:00 and 18:00 in your local time." right={<span className={`atw-pill ${paused ? "" : "is-live"}`}><i />{paused ? "Paused" : "Preview only"}</span>} />
      <PreviewNotice />
      <div className="atw-grid2">
        <article className="atw-card">
          <div className="atw-card__head"><h2>Upcoming digests</h2></div>
          {runs.map((r, i) => (
            <div key={r.getTime()} className="atw-line"><i className="atw-kind atw-kind--digest" /><div><strong>{clock(r)}{i === 0 ? ", next" : ""}</strong><small>{r.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}{i === 0 ? `, in ${countdown(r, now)}` : ""}</small></div></div>
          ))}
        </article>
        <article className="atw-card">
          <div className="atw-card__head"><h2>Controls</h2></div>
          <label className="atw-toggle"><input type="checkbox" checked={!paused} onChange={e => setPaused(!e.target.checked)} /><span>Send digests</span></label>
          <label className="atw-range"><span>Minimum match score: <b>{profile.threshold} percent</b></span>
            <input type="range" min={50} max={100} step={1} value={profile.threshold} onChange={e => setProfile({ threshold: Number(e.target.value) })} />
          </label>
          <button type="button" className="atw-btn atw-btn--dark" onClick={async () => setMsg((await requestTestDigest()).message)}>Send a test digest</button>
          {msg && <p className="atw-muted" role="status">{msg}</p>}
        </article>
      </div>
    </section>
  );
}

/* ---------------------------- Profile ---------------------------- */

function ChipEditor({ label, items, onChange }: { label: string; items: string[]; onChange: (v: string[]) => void }) {
  const [v, setV] = useState("");
  const add = () => { const t = v.trim(); if (t && !items.includes(t)) onChange([...items, t]); setV(""); };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  return (
    <div className="atw-field">
      <span>{label}</span>
      <div className="atw-chipbox">
        {items.map(i => <span key={i} className="atw-p atw-p--good">{i}<button type="button" aria-label={`Remove ${i}`} onClick={() => onChange(items.filter(x => x !== i))}><Icon name="close" size={11} /></button></span>)}
        <input value={v} onChange={e => setV(e.target.value)} onKeyDown={onKey} onBlur={add} placeholder="Add and press Enter" aria-label={`Add to ${label}`} />
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { profile, setProfile, completeness, profileSaved } = useAtlas();
  return (
    <section className="atw-page">
      <Head kicker="Profile" title="Your career profile" lead="Review and edit what Rolevity uses to match jobs for you." right={<span className="atw-pill"><i />{completeness} percent complete</span>} />
      <PreviewNotice />
      {!profileSaved && <div className="atw-notice"><Icon name="bot" size={18} /><p>No profile yet. <Link to="/rolevity/app/agent">Let the setup agent fill this in</Link>, or edit the fields directly.</p></div>}
      <div className="atw-card atw-form">
        <label className="atw-field"><span>Full name</span><input value={profile.name} onChange={e => setProfile({ name: e.target.value })} maxLength={80} /></label>
        <label className="atw-field"><span>Email for digests</span><input type="email" value={profile.email} onChange={e => setProfile({ email: e.target.value })} maxLength={254} /></label>
        <ChipEditor label="Skills" items={profile.skills} onChange={skills => setProfile({ skills })} />
        <ChipEditor label="Target roles" items={profile.roles} onChange={roles => setProfile({ roles })} />
        <ChipEditor label="Locations" items={profile.locations} onChange={locations => setProfile({ locations })} />
        <label className="atw-field"><span>Job type</span>
          <select value={profile.employmentType} onChange={e => setProfile({ employmentType: e.target.value as typeof profile.employmentType })}>
            {["Any", "Internship", "Full-time", "Part-time", "Contract"].map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="atw-field"><span>Experience level</span>
          <select value={profile.level} onChange={e => setProfile({ level: e.target.value as typeof profile.level })}>
            {["Student / Fresher", "1-3 years", "3+ years"].map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="atw-toggle"><input type="checkbox" checked={profile.remoteOk} onChange={e => setProfile({ remoteOk: e.target.checked })} /><span>Include remote roles</span></label>
        <p className="atw-muted">Resume filename: {profile.resumeName || "none selected"}</p>
      </div>
    </section>
  );
}

/* ---------------------------- Settings ---------------------------- */

export function SettingsPage() {
  const { prefs, setPref, resetPreview } = useAtlas();
  return (
    <section className="atw-page">
      <Head kicker="Settings" title="Notifications and data" lead="Choose what Rolevity emails you and manage your data." />
      <PreviewNotice />
      <div className="atw-grid2">
        <article className="atw-card">
          <div className="atw-card__head"><h2>Email preferences</h2></div>
          <label className="atw-toggle"><input type="checkbox" checked={prefs.digest} onChange={e => setPref("digest", e.target.checked)} /><span>Digest every 6 hours</span></label>
          <label className="atw-toggle"><input type="checkbox" checked={prefs.highMatch} onChange={e => setPref("highMatch", e.target.checked)} /><span>Alert for matches of 90 percent and above</span></label>
          <label className="atw-toggle"><input type="checkbox" checked={prefs.weekly} onChange={e => setPref("weekly", e.target.checked)} /><span>Weekly summary</span></label>
        </article>
        <article className="atw-card">
          <div className="atw-card__head"><h2>Connections</h2></div>
          <div className="atw-line"><i className={`atw-kind ${atlasConnected ? "atw-kind--match" : "atw-kind--system"}`} /><div><strong>Rolevity service</strong><small>{atlasConnected ? "Connected" : "Not connected in preview"}</small></div></div>
          <div className="atw-line"><i className="atw-kind atw-kind--system" /><div><strong>Email delivery</strong><small>Not connected in preview</small></div></div>
          <p className="atw-muted">Integrations are shown as connected only after the authorization succeeds.</p>
        </article>
        <article className="atw-card">
          <div className="atw-card__head"><h2>Your data</h2></div>
          <p className="atw-muted">Preview data lives in this browser. Clearing it removes your profile, tracker and preferences here.</p>
          <button type="button" className="atw-btn" onClick={resetPreview}>Clear preview data</button>
        </article>
      </div>
    </section>
  );
}

export function AgentPage() {
  return <AtlasAgent />;
}
