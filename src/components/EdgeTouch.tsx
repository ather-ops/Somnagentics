import { useEffect } from "react";

/** Temporary, non-blocking touch feedback for card surfaces across routes. */
export default function EdgeTouch() {
  useEffect(() => {
    const selector = ".capability-link, .demo-card, .featured-project, .pg-service-card, .pg-mini-card, .pg-tier, .pg-spec, .pg-role, .pg-deliverables > article, .g-trust__card, .g-trust__stat, .g-channel, .g-trial__form, .marketify-story__agents > article, .alerti-feature, .approach-step, .tool-wall__brand, .alerti-exp__features article, .alerti-photo-story__images figure, .alerti-exp__mock, .alerti-visual-showcase, .alerti-strip__card, .alerti-topic-note, .alerti-topic-next > a, .alerti-topic-photo, .alerti-topic-trust__cards article, .awork-cards article, .awork-empty";
    let active: Element | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handle = (event: PointerEvent) => {
      if (event.pointerType !== "touch" || !(event.target instanceof Element)) return;
      if (event.target.closest(".resource-pages")) return;
      const surface = event.target.closest(selector);
      if (!surface) return;
      active?.classList.remove("edge-touched");
      if (timer) clearTimeout(timer);
      active = surface; surface.classList.add("edge-touched");
      timer = setTimeout(() => { surface.classList.remove("edge-touched"); active = null; }, 1200);
    };
    document.addEventListener("pointerdown", handle, { passive: true });
    return () => { document.removeEventListener("pointerdown", handle); if (timer) clearTimeout(timer); active?.classList.remove("edge-touched"); };
  }, []);
  return null;
}
