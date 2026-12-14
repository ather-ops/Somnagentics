import { useEffect } from "react";

// Motion is progressive enhancement: cards remain visible if JS or the observer is unavailable.
const CARD = ".atlas-feature-card, .at-window, .at-split__panel, .at-jobcard, .at-how li, .at-bounds__grid article, .atw-tile, .atw-card:not(.atw-form), .atw-job, .atw-kcard";

const GRADIENT_CARD = `${CARD}, .at-mini, .at-panelcard, .at-chatmock, .atw-form`;

export default function AtlasMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".atlas-page, .atlas-app");
    if (!root) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cards = Array.from(root.querySelectorAll<HTMLElement>(CARD));
    let active: HTMLElement | null = null;
    let glowing: HTMLElement | null = null;
    let glowTimer = 0;
    const clearGlow = () => {
      window.clearTimeout(glowTimer);
      glowing?.classList.remove("atlas-gradient-active");
      glowing = null;
    };
    const showGlow = (event: PointerEvent) => {
      const target = event.target instanceof Element ? (event.target.closest<HTMLElement>(".atlas-feature-card") ?? event.target.closest<HTMLElement>(GRADIENT_CARD)) : null;
      if (!target || !root.contains(target)) { clearGlow(); return; }
      window.clearTimeout(glowTimer);
      if (glowing !== target) { glowing?.classList.remove("atlas-gradient-active"); glowing = target; }
      const box = target.getBoundingClientRect();
      if (!box.width || !box.height) return;
      target.style.setProperty("--atlas-glow-x", `${Math.max(0, Math.min(100, (event.clientX - box.left) / box.width * 100))}%`);
      target.style.setProperty("--atlas-glow-y", `${Math.max(0, Math.min(100, (event.clientY - box.top) / box.height * 100))}%`);
      target.classList.add("atlas-gradient-active");
    };
    const glowMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || event.buttons) showGlow(event);
    };
    const endGlow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") glowTimer = window.setTimeout(clearGlow, 700);
    };
    const reset = () => {
      if (!active) return;
      active.classList.remove("atlas-gravity-active");
      active.style.removeProperty("--gravity-x");
      active.style.removeProperty("--gravity-y");
      active = null;
    };
    const move = (event: PointerEvent) => {
      if (preference.matches || event.pointerType !== "mouse") return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(CARD) : null;
      if (!target || !root.contains(target)) { reset(); return; }
      if (active !== target) { reset(); active = target; }
      const bounds = target.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
      const y = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
      target.style.setProperty("--gravity-x", `${(x * 3).toFixed(2)}deg`);
      target.style.setProperty("--gravity-y", `${(-y * 3).toFixed(2)}deg`);
      target.classList.add("atlas-gravity-active");
    };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointermove", glowMove);
    root.addEventListener("pointerdown", showGlow);
    root.addEventListener("pointerleave", clearGlow);
    window.addEventListener("pointerup", endGlow);
    window.addEventListener("pointercancel", clearGlow);
    root.addEventListener("pointerleave", reset);
    preference.addEventListener("change", reset);

    // Animate only once a card reaches the viewport, without hiding it beforehand.
    const observer = "IntersectionObserver" in window && !preference.matches
      ? new IntersectionObserver(entries => entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          observer?.unobserve(entry.target);
          if (preference.matches || !(entry.target instanceof HTMLElement) || typeof entry.target.animate !== "function") return;
          entry.target.animate([
            { opacity: 0.65, translate: "0 16px" },
            { opacity: 1, translate: "0 -3px", offset: 0.75 },
            { opacity: 1, translate: "0 0" },
          ], { duration: 600, easing: "cubic-bezier(.2,.8,.2,1)" });
        }), { threshold: 0.12 })
      : null;
    cards.forEach(card => observer?.observe(card));
    return () => {
      reset();
      clearGlow();
      observer?.disconnect();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointermove", glowMove);
      root.removeEventListener("pointerdown", showGlow);
      root.removeEventListener("pointerleave", clearGlow);
      window.removeEventListener("pointerup", endGlow);
      window.removeEventListener("pointercancel", clearGlow);
      root.removeEventListener("pointerleave", reset);
      preference.removeEventListener("change", reset);
    };
  }, []);
  return null;
}
