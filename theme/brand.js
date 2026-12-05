// =====================================================================
// BRAND — identity that appears around every applet: names, logo, links.
// Edit here once; every applet header/footer updates. No colours here
// (those live in tokens.css).
// =====================================================================

export const brand = {
  siteName: "Science Play",                // shown as a wordmark (lib/applet.js wordmark(), home.js)
  // Path is relative to this file, so it works wherever the site is hosted.
  logo: new URL("./logo.svg", import.meta.url).href,
  // where clicking the logo goes: the welcome page (index.html), relative to a page or applet (pages/<p>/, applets/<a>/), so it
  // works wherever the site is hosted (a local server, GitHub Pages in a sub-folder)
  homeUrl: "../../",
  links: [
    { label: "All courses", href: "../../" },
  ],
  footerNote: "Free to use for teaching.",
  defaultTheme: "system",            // "dark" | "light" | "system" (owner, 2026-11-25: every applet opens like the device)
  defaultLang: "fr",                 // owner, 2026-12-01: everything opens in French for now
  defaultUnits: "metric",            // "metric" | "imperial" (display only; physics is SI)
  // Languages offered in the language menu, in this order. An applet without
  // a translation for one of them falls back to defaultLang.
  languages: [
    { code: "en", label: "English" },
    { code: "fr", label: "Français" },
  ],
};
