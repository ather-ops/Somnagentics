import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

/**
 * One theme for the main Somnagentics site. Kept separate from any product-area
 * theming so /alerti, /atlas and /marketify keep their own presentation.
 */
type Theme = "light" | "dark";
const STORAGE_KEY = "atherva-theme";

function readInitial(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  return "dark"; // Match the dark reference design; white remains one click away.
}

let current: Theme = readInitial();
const listeners = new Set<(value: Theme) => void>();

function apply(theme: Theme) {
  current = theme;
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#1e1c1a" : "#f9f9f8");
  }
  try { window.localStorage.setItem(STORAGE_KEY, theme); } catch { /* Ignore. */ }
  listeners.forEach(listener => listener(theme));
}

// Apply once on load so there is no flash of the wrong palette.
apply(current);

export function useSiteTheme() {
  const [theme, setTheme] = useState<Theme>(current);
  useEffect(() => {
    listeners.add(setTheme);
    return () => { listeners.delete(setTheme); };
  }, []);
  return { theme, toggle: () => apply(current === "light" ? "dark" : "light") };
}

export function SiteThemeToggle() {
  const { theme, toggle } = useSiteTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className="gh-theme-toggle"
      onClick={toggle}
      aria-pressed={dark}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Switch to light theme" : "Switch to dark theme"}
    >
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="currentColor">
        {dark
          ? <path d="M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-10.5a.75.75 0 0 1 .75.75v1a.75.75 0 0 1-1.5 0v-1A.75.75 0 0 1 8 1.5Zm0 12a.75.75 0 0 1 .75.75v1a.75.75 0 0 1-1.5 0v-1A.75.75 0 0 1 8 13.5ZM2.5 8a.75.75 0 0 1 .75-.75h1a.75.75 0 0 1 0 1.5h-1A.75.75 0 0 1 2.5 8Zm10 0a.75.75 0 0 1 .75-.75h1a.75.75 0 0 1 0 1.5h-1a.75.75 0 0 1-.75-.75ZM3.9 3.9a.75.75 0 0 1 1.06 0l.7.7a.75.75 0 1 1-1.06 1.06l-.7-.7a.75.75 0 0 1 0-1.06Zm7.08 7.08a.75.75 0 0 1 1.06 0l.7.7a.75.75 0 1 1-1.06 1.06l-.7-.7a.75.75 0 0 1 0-1.06Zm1.76-7.08a.75.75 0 0 1 0 1.06l-.7.7a.75.75 0 1 1-1.06-1.06l.7-.7a.75.75 0 0 1 1.06 0ZM4.96 11.04a.75.75 0 0 1 0 1.06l-.7.7a.75.75 0 1 1-1.06-1.06l.7-.7a.75.75 0 0 1 1.06 0Z" />
          : <path d="M9.37 1.6a6.4 6.4 0 1 0 5.03 5.03 5.12 5.12 0 0 1-5.03-5.03Zm.9 1.13a3.62 3.62 0 0 0 3 3A4.9 4.9 0 1 1 10.27 2.73Z" />}
      </svg>
      <span className="gh-theme-toggle__label">{dark ? "Dark" : "Light"}</span>
    </button>
  );
}

/** A repository-style breadcrumb. Somnagentics's own wordmark, not GitHub's. */
export function RepoBar() {
  return (
    <div className="gh-repobar">
      <div className="g-container gh-repobar__inner">
        <span className="gh-repobar__mark" aria-hidden="true">
          <svg viewBox="0 0 30 30" width="16" height="16" fill="none">
            <path d="m5 20 7-15v20l-7-5Z" fill="currentColor" />
            <path d="m15 5 10 5v15L15 5Z" fill="currentColor" opacity=".65" />
            <path d="m15 15 10 10H15V15Z" fill="currentColor" />
          </svg>
        </span>
        <Link to="/" className="gh-repobar__owner">ather-ops</Link>
        <span className="gh-repobar__slash">/</span>
        <strong className="gh-repobar__repo">somnagentics</strong>
        <span className="gh-repobar__badge">Public</span>
        <span className="gh-repobar__branch">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M5 3.25a1.75 1.75 0 1 1-2.5 1.58v4.34a1.75 1.75 0 1 1 1.5 0V6.4A3.25 3.25 0 0 0 7.25 9h1.5A3.25 3.25 0 0 0 12 6.25V4.83a1.75 1.75 0 1 1 1.5 0v1.42A4.75 4.75 0 0 1 8.75 10.5h-1.5A4.75 4.75 0 0 1 2.5 6.25V4.83A1.75 1.75 0 0 1 5 3.25Z" /></svg>
          main
        </span>
        <span className="gh-repobar__spacer" />
        <span className="gh-repobar__status"><i />All systems operational</span>
        <span className="gh-repobar__lang"><i />TypeScript</span>
      </div>
    </div>
  );
}

/** A repository-style activity card for the hero. Decorative, no fake metrics. */
export function RepoActivityCard() {
  const tones = ["idle", "blue", "green", "purple", "orange"];
  const cells = Array.from({ length: 91 }, (_, i) => tones[(i * 7 + (i % 5) * 3) % 5]);
  return (
    <div className="gh-hero-card" aria-hidden="true">
      <div className="gh-hero-card__head">
        <span className="gh-hero-card__dots"><i /><i /><i /></span>
        <span>somnagentics / activity</span>
        <span className="gh-hero-card__branch">main</span>
      </div>
      <div className="gh-hero-card__body">
        <div className="gh-hero-card__graph">
          {cells.map((tone, index) => <i key={index} className={`is-${tone}`} />)}
        </div>
        <div className="gh-hero-card__legend"><span>Less</span><i className="is-idle" /><i className="is-blue" /><i className="is-green" /><i className="is-purple" /><i className="is-orange" /><span>More</span></div>
        <div className="gh-hero-card__files">
          <div><i className="is-blue" />README.md<span>updated 2h ago</span></div>
          <div><i className="is-green" />server/alerti-email.js<span>+18 −4</span></div>
          <div><i className="is-purple" />src/components/SiteChrome.tsx<span>new</span></div>
        </div>
      </div>
    </div>
  );
}

const STAGES = [
  { label: "Discover", tone: "blue" },
  { label: "Understand", tone: "purple" },
  { label: "Build", tone: "green" },
  { label: "Deliver", tone: "orange" },
  { label: "Scale", tone: "pink" },
];

const PAGES = [
  { label: "Home", to: "/", tone: "blue" },
  { label: "Reference", to: "/reference-direction", tone: "green" },
  { label: "Linear", to: "/linear-direction", tone: "purple" },
  { label: "Services", to: "/services", tone: "green" },
  { label: "Platform", to: "/platform", tone: "green" },
  { label: "Work", to: "/work", tone: "orange" },
  { label: "Insights", to: "/insights", tone: "pink" },
  { label: "Contact", to: "/contact", tone: "blue" },
];

/** A linked, multi-colour path across the real pages of this site. */
export function SitePageTrail() {
  const { pathname } = useLocation();
  return (
    <nav className="gh-pagetrail" aria-label="Explore Somnagentics pages">
      <div className="g-container gh-pagetrail__inner">
        <span className="gh-pagetrail__label">Explore the site</span>
        <div className="gh-pagetrail__path">
          {PAGES.map((page, index) => (
            <span className="gh-pagetrail__node" key={page.to}>
              {index > 0 && <i className={`gh-pagetrail__line is-${PAGES[index - 1].tone}`} />}
              <i className={`gh-pagetrail__dot is-${page.tone}`} />
              <Link
                to={page.to}
                className={pathname === page.to ? "is-active" : ""}
                aria-current={pathname === page.to ? "page" : undefined}
              >
                {page.label}
              </Link>
            </span>
          ))}
        </div>
      </div>
    </nav>
  );
}

/** The multi-colour connector line that ties the page sections together. */
export function SiteConnector() {
  return (
    <div className="gh-connector" aria-hidden="true">
      <div className="g-container gh-connector__inner">
        {STAGES.map((stage, index) => (
          <span className="gh-connector__stage" key={stage.label}>
            {index > 0 && <i className={`gh-connector__line is-${STAGES[index - 1].tone}`} />}
            <i className={`gh-connector__dot is-${stage.tone}`} />
            <span className="gh-connector__label">{stage.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
