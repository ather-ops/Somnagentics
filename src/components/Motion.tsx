import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";

/**
 * One scroll-driven motion system for the whole site.
 *
 * Every element opts in with a `data-motion` attribute and a delay, and a
 * single IntersectionObserver drives all of them — cheaper than one observer
 * per element, and it degrades to "already visible" when motion is reduced or
 * IntersectionObserver is missing (old Safari, print, tests).
 *
 *   data-motion="rise"      the default: up 22px and fade
 *   data-motion="fade"      fade only
 *   data-motion="scale"     settle in from 0.96
 *   data-motion="left"      slide in from the left
 *   data-motion="right"     slide in from the right
 *   data-motion="mask"      a clip-path wipe, for the big headlines
 *   data-motion="parallax"  drifts against the scroll (set data-speed)
 *   data-motion="stagger"   reveals its children one after another
 */
export function useScrollMotion(deps: unknown[] = []) {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-motion], [data-mtext]"));

    /* word-level text reveals share the same observer */
    const textNodes = Array.from(document.querySelectorAll<HTMLElement>("[data-mtext]"));
    textNodes.forEach((node) => {
      if (node.closest("[data-motion]")) return;   // the parent already drives it
      node.setAttribute("data-motion", "fade");
    });

    if (reduce || !("IntersectionObserver" in window)) {
      nodes.forEach((node) => node.classList.add("is-in"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const node = entry.target as HTMLElement;
          node.classList.add("is-in");
          observer.unobserve(node);
        }
      },
      /* no threshold and a generous margin: a fast scroll or an anchor jump can
         clear a short element between two frames, and a missed observation
         would leave its content permanently invisible */
      { threshold: 0, rootMargin: "200px 0px 200px 0px" }
    );

    const vh = window.innerHeight;
    nodes.forEach((node) => {
      const delay = node.dataset.delay;
      if (delay) node.style.setProperty("--motion-delay", `${delay}ms`);
      if (node.classList.contains("is-in")) return;

      /* anything already inside the viewport at mount is revealed at once.
         Without this, a deep link or a restored scroll position mid-page can
         leave blocks queued forever, because they never intersect "again". */
      const rect = node.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < vh) {
        node.classList.add("is-in");
        return;
      }
      observer.observe(node);
    });

    /* Safety net. If an element is ever missed — a jump, a resize, a layout
       shift after mount — it must not stay invisible. Once the page settles,
       anything already scrolled past or sitting on screen is revealed. */
    let settle = 0;
    const catchUp = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        const vh = window.innerHeight;
        document.querySelectorAll<HTMLElement>("[data-motion]:not(.is-in)").forEach((node) => {
          const rect = node.getBoundingClientRect();
          if (rect.top < vh - 40) {
            node.classList.add("is-in");
            observer.unobserve(node);
          }
        });
      }, 260);
    };
    window.addEventListener("scroll", catchUp, { passive: true });
    window.addEventListener("resize", catchUp);
    catchUp();

    return () => {
      window.clearTimeout(settle);
      window.removeEventListener("scroll", catchUp);
      window.removeEventListener("resize", catchUp);
      observer.disconnect();
    };
  }, deps);
}

/**
 * Reference-direction motion: opt every card, panel and section into the same
 * scroll observer, including pages that were built before this theme existed.
 * Runs before useScrollMotion so the freshly labelled nodes are observed.
 */
const STAGGER_SELECTORS = [
  ".ref-proof__grid", ".ref-usecases__grid", ".ref-stories__grid", ".ref-tool-grid",
  ".g-capabilities__grid", ".g-demos__grid", ".g-trust__grid", ".g-channels__grid",
  ".g-faq__list", ".featured-projects__grid", ".alerti__grid", ".execution__grid",
  ".pg-card-row", ".pg-pill-grid", ".atw-tiles", ".atw-grid2", ".atw-stack",
  ".awork-cards", ".al-feature-grid", ".alerti-exp__features",
  ".alerti-products-stats", ".alerti-dashboard-stats",
  ".al-scale__cards", ".at-bounds__grid", ".at-how", ".ld-bento", ".ld-product-grid",
  ".ap-service-grid", ".ap-product-grid", ".marketify-story__agents",
  ".ref-logo-strip", ".ref-metrics__notes", ".ref-security__list",
];

const MOTION_SELECTORS = [
  ".ref-section__head", ".ref-proof__card", ".ref-usecase", ".ref-tool", ".ref-media", ".ref-story", ".ref-globe",
  ".capability-link", ".demo-card", ".featured-project", ".featured-project-detail", ".g-trust__card", ".g-trust__stat",
  ".g-faq__item", ".g-channel", ".blueprint-slide", ".pg-service-card", ".pg-mini-card", ".pg-spec", ".pg-notice",
  ".question-demo", ".report-preview", ".export-preview", ".g-trial__form", ".product-showcase__details article",
  ".alerti-feature", ".approach-step", ".atlas-home__card", ".atlas-feature-card", ".tool-marquee__item",
  ".ap-service-card", ".ap-product", ".ap-step", ".ld-card", ".ld-product", ".ld-bento__feature", ".ld-approach__list",
  ".al-feature-tile", ".al-panel", ".al-stage", ".al-scale__cards article", ".al-cta", ".alerti-dashboard-panel",
  ".alerti-price-panel", ".alerti-recipient-card", ".alerti-report-card", ".alerti-stores-panel", ".alerti-strip__card",
  ".awork-overview__card", ".awork-notice", ".at-card", ".at-panelcard", ".at-jobcard", ".at-window", ".at-faq__item",
  ".atw-card", ".atw-kcard", ".atw-tile", ".atw-notice", ".atw-job", ".atw-alert",
  ".atw-summary", ".atw-msg p", ".pg-tier", ".pg-cred", ".pg-role", ".pg-table",
  ".pg-contact__form", ".alerti-products-stats article", ".alerti-product-item",
  ".alerti-product-detail", ".alerti-exp__features article",
  ".alerti-visual-showcase__art", ".al-craft-window", ".al-steps__grid",
  ".al-deploy", ".al-chat__row", ".crew-message p", ".crew-input",
  ".marketify-banner", ".marketify-story__steps span", ".ref-hero-popup",
  ".ref-chart", ".gh-hero-card", ".gh-repobar", ".gh-pagetrail",
];

export function useReferenceMotion(deps: unknown[] = []) {
  useEffect(() => {
    const decorate = () => {
      document.querySelectorAll<HTMLElement>(STAGGER_SELECTORS.join(",")).forEach((node) => {
        if (!node.hasAttribute("data-motion")) node.setAttribute("data-motion", "stagger");
      });
      document.querySelectorAll<HTMLElement>(MOTION_SELECTORS.join(",")).forEach((node) => {
        if (node.hasAttribute("data-motion") || node.closest('[data-motion="stagger"]')) return;
        const siblings = node.parentElement ? Array.from(node.parentElement.children) : [];
        const position = Math.max(0, siblings.indexOf(node));
        node.setAttribute("data-motion", "rise");
        node.setAttribute("data-delay", String(Math.min(position * 55, 330)));
      });
    };

    decorate();
    const frame = window.requestAnimationFrame(decorate);
    const timer = window.setTimeout(decorate, 180);
    // Dialogs and workspace panels can mount after the first paint. A scroll
    // event lets the shared observer's existing catch-up reveal newly labelled
    // nodes without creating a second IntersectionObserver per mutation.
    const refresh = () => {
      decorate();
      window.dispatchEvent(new Event("scroll"));
    };
    const observer = new MutationObserver(refresh);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, deps);
}

/** Parallax: a tiny scroll listener, rAF-throttled, that only moves labelled nodes. */
export function useParallax() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-motion="parallax"]'));
    if (!nodes.length) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      for (const node of nodes) {
        const rect = node.getBoundingClientRect();
        if (rect.bottom < -160 || rect.top > vh + 160) continue;
        const speed = Number(node.dataset.speed ?? 0.08);
        // progress runs -1 → 1 as the element crosses the viewport
        const progress = (rect.top + rect.height / 2 - vh / 2) / vh;
        node.style.setProperty("--motion-shift", `${(-progress * speed * 100).toFixed(2)}px`);
      }
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);
}

/** A wrapper for one-shot reveals, when a component needs a real element. */
export function Motion({
  as: Tag = "div",
  variant = "rise",
  delay = 0,
  className = "",
  children,
  ...rest
}: {
  as?: ElementType;
  variant?: "rise" | "fade" | "scale" | "left" | "right" | "mask";
  delay?: number;
  className?: string;
  children: ReactNode;
} & Record<string, unknown>) {
  return (
    <Tag data-motion={variant} data-delay={delay} className={className} {...rest}>
      {children}
    </Tag>
  );
}

/** True once the element has scrolled into view — for components that must know. */
export function useInView<T extends HTMLElement>(rootMargin = "0px 0px -10% 0px") {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!ref.current || seen) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [rootMargin, seen]);

  return { ref, seen };
}
