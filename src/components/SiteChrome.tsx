import { useEffect } from "react";

/** Shared site pages use the same dark appearance as the homepage. */
export function useSiteTheme() {
  useEffect(() => {
    document.documentElement.dataset.theme = "dark";
    document.documentElement.style.colorScheme = "dark";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#101012");
  }, []);
}
