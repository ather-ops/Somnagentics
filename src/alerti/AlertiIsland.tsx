import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Icon } from "../components/Icon";

/**
 * The dynamic island, in the portfolio's idiom.
 *
 * On the Alerti landing it appears once you leave the hero, tracks which
 * section you are reading and offers a jump back to the top. On the feature
 * and workspace routes it is the route-level nav instead, so the page always
 * has one floating control and never two stacked bars.
 */

const LANDING_LINKS = [
  { id: "alerti-features", label: "Journey" },
  { id: "alerti-how", label: "How it works" },
  { id: "alerti-faq", label: "FAQ" },
];

export default function AlertiIsland() {
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const [compact, setCompact] = useState(false);
  const [active, setActive] = useState<string>("");
  const lastY = useRef(0);

  const onLanding = pathname === "/alerti";
  const onFeature = pathname.startsWith("/alerti/features/");
  const onWorkspace = pathname.startsWith("/alerti/app");

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const goingDown = y > lastY.current;
      lastY.current = y;
      if (y < 160) { setVisible(false); return; }
      if (goingDown || y > 300) setVisible(true);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  /* Section tracking and the shrink both come from one measurement, so the
     island never hides the links while they still have somewhere to go.
     It folds down only once the last section is behind you — the visitor has
     finished the page and all that is left is the closing call to action. */
  useEffect(() => {
    const ids = LANDING_LINKS.map((link) => link.id);

    const measure = () => {
      let current = "";
      let lastEntered = false;

      ids.forEach((id, i) => {
        const el = document.getElementById(id);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= 200) current = id;
        /* the final section is short, so "behind you" means it has arrived on
           screen rather than scrolled past */
        if (i === ids.length - 1 && rect.top <= window.innerHeight * 0.7) lastEntered = true;
      });

      setActive(current);
      setCompact(lastEntered);
    };

    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [pathname, onLanding]);

  /* the fold-down is a landing-page idea only: on the feature and workspace
     routes those links are the only navigation the page has */
  const folded = onLanding && compact;

  if (!onLanding && !onFeature && !onWorkspace) return null;

  return (
    <div className="al-island-wrap" data-shown={visible ? "true" : "false"} data-compact={folded ? "true" : "false"}>
      <nav className="al-island" aria-label="Quick navigation">
        <Link to="/alerti" className="al-island__brand" aria-label="Alerti home" data-island-mark>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h8M4 12h5M4 17h7" />
            <circle cx="16" cy="9" r="3.2" />
            <path d="M13 18a4 4 0 0 1 7 0" />
          </svg>
        </Link>

        <span className="al-island__divider" aria-hidden="true" />

        {onLanding ? (
          <div className="al-island__links">
            {LANDING_LINKS.map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
                className={active === link.id ? "is-active" : ""}
                aria-current={active === link.id ? "true" : undefined}
              >
                {link.label}
              </a>
            ))}
          </div>
        ) : (
          <div className="al-island__links">
            <Link to="/alerti/features/products">Features</Link>
            <Link to="/alerti/app">Workspace</Link>
          </div>
        )}

        <span className="al-island__divider" aria-hidden="true" />

        <div className="al-island__actions">
          <Link to="/alerti/app" className="al-island__cta">
            Preview
            <Icon name="arrow" size={11} />
          </Link>
        </div>
      </nav>
    </div>
  );
}
