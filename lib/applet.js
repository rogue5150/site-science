// Applet runtime: loads content + brand, draws the page chrome (header with
// language menu and theme switch, footer), and handles URL options shared
// by all applets:
//
//   ?embed        hide header/footer (for iframes inside the Typst site)
//   ?lang=fr      language (otherwise: last choice, then the brand default)
//   ?theme=light  force a theme ("dark" | "light" | "system")
//   ?units=imperial  display unit system ("metric" | "imperial"); physics stays SI
//   ?scene=x      open a given scene (tab)      — interpreted by the applet
//   ?step=3       open a given step (1-based)   — interpreted by the applet
//
// The applet provides render(app); it is called again (from scratch) when
// the reader changes language; `session` is kept between those calls.

import { brand } from "../theme/brand.js";
import { makeUnits, UNIT_SYSTEMS } from "./units.js";
import { valueEntry, commonDisplay, onDisplayChange } from "./controls.js";
import { typedDecimals } from "./typed.js";
import { mathInline } from "./mathhtml.js";
import { assembleContent } from "./content.js";
import { loadLinks, shareButton, openShare } from "./share.js";
import { COMMON_UI } from "./ui-texts.js";

const THEME_KEY = "science-applets:theme";
const LANG_KEY = "science-applets:lang";

// Single-file builds (scripts/build.js) embed their content here instead of fetching it.
const embedded = globalThis.__APPLET_CONTENT__;

export async function startApplet({ contentBase, render, applets = null }) {
  const params = new URLSearchParams(location.search);
  const embed = params.has("embed");
  const html = document.documentElement;
  const mount = document.querySelector("[data-applet]");
  html.classList.toggle("is-embed", embed);
  // theme (owner, 2026-11-25): every applet opens like the device (light by day, dark in the evening, as the system says) and
  // follows it when it changes; ?theme= forces one (the Typst site, tests); the ◐ button switches for this visit only
  // (sessionStorage), so the next opening follows the device again. The old remembered choice (localStorage) is ignored.
  startTheme(params);
  if (window.parent !== window) reportHeight();

  const unitSystem = UNIT_SYSTEMS.includes(params.get("units")) ? params.get("units") : brand.defaultUnits;

  // Survives language changes, so the reader stays on the same scene and step.
  const session = {};
  const links = await loadLinks(contentBase, applets);   // published links of the page and of each applet (lib/share.js)
  setLessonLinks({ ...links.applets, ...Object.fromEntries(Object.entries(links.pages || {}).map(([k, v]) => [`page:${k}`, v])) });                          // the links between lessons in texts ([[applet-id|words]], rich())

  async function load(wanted) {
    const content = await loadContent(contentBase, wanted, applets);
    html.lang = content.lang;
    document.title = embed ? content.title : `${content.title} — ${brand.siteName}`;
    // texts shared by every applet (lib/ui-texts.js), then the applet's own (which may override one)
    const ui = { ...COMMON_UI.en, ...COMMON_UI[content.lang], ...(content.ui || {}) };
    const shareContext = () => {
      const ids = Object.keys(content.scenes || {}), id = session.scene || ids[0];
      return { title: content.title, links, several: ids.length > 1, scene: id ? { id, name: content.scenes[id]?.tab || content.title } : null };
    };
    if (!embed) renderChrome(content, ui, (code) => { write(LANG_KEY, code); load(code); }, shareContext);
    mount.replaceChildren();
    const num = makeNumberFormat(content.lang);
    const units = makeUnits(unitSystem, num);
    render({ content, ui, params, session, embed, rich, names, unit, num, units, mount });
    entryHint = ui.typeValue;
    valueEntry(mount, { hint: entryHint });
  }
  // every slider readout of every applet can be typed in (double click / double tap; lib/controls.js: valueEntry),
  // also the sliders that appear later (e.g. the load editor of the efforts applet)
  let entryHint;
  new MutationObserver(() => requestAnimationFrame(() => valueEntry(mount, { hint: entryHint }))).observe(mount, { childList: true, subtree: true });

  installSliderReset(mount);
  await load(params.get("lang") || read(LANG_KEY) || brand.defaultLang);
}

/**
 * Every slider of every applet: a double click (or a double tap on a phone) puts it back to its default
 * value. The default is the slider's data-default when the applet sets one (a slider reused for several
 * things, e.g. the load editor), else the value it had when it first appeared on the page.
 */
function installSliderReset(root) {
  const remember = () => {
    for (const r of root.querySelectorAll('input[type="range"]')) if (r.dataset.default === undefined) r.dataset.default = r.value;
  };
  // sliders appear when a scene is drawn; their value is set by the applet just after: read it a frame later
  new MutationObserver(() => requestAnimationFrame(remember)).observe(root, { childList: true, subtree: true });
  const reset = (r) => {
    if (r.disabled || r.dataset.default === undefined || r.value === r.dataset.default) return;
    r.value = r.dataset.default;
    r.dispatchEvent(new Event("input", { bubbles: true }));
    r.dispatchEvent(new Event("change", { bubbles: true }));
  };
  root.addEventListener("dblclick", (e) => { if (e.target.matches?.('input[type="range"]')) reset(e.target); });
  // double tap (touch): two quick taps on the same slider
  let last = { t: 0, el: null, x: 0 };
  root.addEventListener("pointerup", (e) => {
    if (e.pointerType !== "touch" || !e.target.matches?.('input[type="range"]')) return;
    const now = performance.now();
    if (last.el === e.target && now - last.t < 350 && Math.abs(e.clientX - last.x) < 30) { reset(e.target); last = { t: 0, el: null, x: 0 }; }
    else last = { t: now, el: e.target, x: e.clientX };
  });
}

async function loadContent(base, lang, applets) {
  for (const l of [lang, brand.defaultLang]) {
    if (embedded) {
      if (embedded[l]) return { lang: l, ...embedded[l] };
      continue;
    }
    // the texts live in several files (the applet, its topic; or the applets of a page): lib/content.js assembles them
    const read = async (dir) => {
      for (const ll of [l, brand.defaultLang]) {
        const res = await fetch(new URL(`${dir}content.${ll}.json`, base));
        if (res.ok) return res.json();
      }
      return null;
    };
    const own = await fetch(new URL(`content.${l}.json`, base));
    if (own.ok) return { lang: l, ...(await assembleContent(read, applets)) };
  }
  throw new Error(`No content file found in ${base}`);
}

/**
 * Turn content strings into HTML. Content may contain plain HTML plus the
 * shorthand {force:F} → <span class="c-force">F</span>, so writers can
 * colour-code words to match the diagram without knowing any CSS.
 * {g1:…} … {g6:…} use the "by pair" colours (see lib/colors.js).
 * Content files are authored by us (trusted), so HTML is allowed.
 */
export function rich(str = "") {
  // $…$: mathematics written properly (real fraction bars, italics: lib/mathhtml.js mathInline)
  const out = names(String(str).replace(/\$([^$]+)\$([.,;:!?)]?)/g, (_, m, p) => mathInline(m, p)).replace(/\{([a-z0-9-]+):([^}]*)\}/g, '<span class="c-$1">$2</span>'));
  // [[applet-id|words]]: a link to the lesson (applet) that teaches that concept (owner, 2026-12-01; Playbook), opened in a new
  // tab; an applet not published yet: the words alone
  return out.replace(/\[\[((?:page:)?[\w-]+)\|([^\]]+)\]\]/g, (_, id, words) => (lessonLinks[id]
    ? `<a class="lesson-link" href="${lessonLinks[id]}" target="_blank" rel="noopener">${words}<span class="lesson-link-icon" aria-hidden="true">↗</span></a>` : words));
}
/** the published link of every applet and page (courses.json), for the links between lessons in texts: [[applet-id|words]],
 * [[page:id|words]] (a whole lesson); an id not published yet (a lesson to come) gives the words alone */
let lessonLinks = {};
export const setLessonLinks = (map) => { lessonLinks = map || {}; };

/**
 * Names with subscripts and vector arrows, for HTML:
 *   "F_x" → F<sub>x</sub>,  "x_A" → x<sub>A</sub>,  "vec(OA)" → OA with an arrow above.
 */
export function names(str = "") {
  return String(str)
    .replace(/vec\(([^)]+)\)/g, '<span class="vec">$1</span>')
    .replace(/([A-Za-zΣθφℓστεγ])_(\{[^}]*\}|[A-Za-z0-9θ]+)/g, (_, a, b) => `${a}<sub>${b.replace(/[{}]/g, "")}</sub>`);
}

/**
 * Units are always written in brackets after a value: 40 [N], 18 [N·m].
 * Inside calculations, no units: 40 × 0.45 = 18 [N·m]. Dimensionless: [ø].
 */
export const unit = (u) => `[${u || "ø"}]`;

/** num(x, decimals) → locale-aware string, e.g. 0.5 → "0,5" in French. */
// European notation in every language (owner's choice): decimal comma, thousands with a thin space (0,45 ; 10 000).
function makeNumberFormat(lang) {
  const cache = new Map();
  return (x, decimals = 2) => {
    decimals = Math.max(decimals, typedDecimals(x));   // a value typed by the student is shown as typed (lib/typed.js)
    if (!cache.has(decimals)) {
      cache.set(decimals, new Intl.NumberFormat("en", { maximumFractionDigits: decimals }));
    }
    const v = Math.abs(x) < 1e-9 ? 0 : x; // avoid "-0"
    return cache.get(decimals).formatToParts(v)
      .map((p) => (p.type === "decimal" ? "," : p.type === "group" ? "\u202f" : p.type === "minusSign" ? "−" : p.value)).join("");
  };
}

/* ---------------- storage (may be unavailable: private mode, sandbox) ---------------- */

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* fine */ }
}

/* ---------------- theme ---------------- */

function applyTheme(choice) {
  let t = choice;
  if (t === "system") t = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  document.documentElement.dataset.theme = t === "light" ? "light" : "dark";
}

let themeChoice = "system";
/** the theme of every page (applets, the welcome page): ?theme=, else this visit's ◐ choice, else the device's (rule 35) */
// Rule 37 (owner, 2026-12-04): ONLY the applet's own theme decides light or dark. A browser's automatic dark mode or a
// dark-mode extension must never repaint a page (it turned the halos of the drawing's labels white on a dark stage).
// color-scheme "only …" (theme/tokens.css) stops Chrome / Edge / Safari's forced darkening; these meta tags stop the
// extensions (Dark Reader reads "darkreader-lock"); they are also written in every index.html and in every build.
export function lockTheme(doc = document) {
  const add = (attrs) => {
    if (doc.head.querySelector(`meta[name="${attrs.name}"]`)) return;
    const m = doc.createElement("meta");
    for (const [k, v] of Object.entries(attrs)) m.setAttribute(k, v);
    doc.head.prepend(m);
  };
  add({ name: "color-scheme", content: "light dark" });
  add({ name: "darkreader-lock" });
}

export function startTheme(params = new URLSearchParams(location.search)) {
  lockTheme();
  themeChoice = params.get("theme") || readSession(THEME_KEY) || brand.defaultTheme;
  applyTheme(themeChoice);
  try {
    matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => { if (themeChoice === "system") applyTheme("system"); });
  } catch { /* old browsers: the theme of the opening stays */ }
}
/** the language a page opens in: ?lang=, else the reader's last choice, else the brand default; remember(code) keeps a choice */
export const savedLang = () => read(LANG_KEY);
export const rememberLang = (code) => write(LANG_KEY, code);
export function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  themeChoice = next;
  applyTheme(next);
  try { sessionStorage.setItem(THEME_KEY, next); } catch { /* no storage */ }
}
function readSession(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

/* ---------------- chrome ---------------- */

/** the site's wordmark (owner, 2026-12-01: a wordmark as logo for now): "Science" then its last word in a pill, "Play";
 *  on a phone only the initials, in the pill ("SP") */
function wordmark() {
  const words = brand.siteName.split(" "), last = words.pop();
  const initials = [...words, last].map((w) => w[0]).join("");
  return `<span class="wm-full">${words.join(" ")}<span class="wm-pill">${last}</span></span><span class="wm-pill wm-short">${initials}</span>`;
}

function renderChrome(content, ui, onLanguage, shareContext) {
  document.querySelector(".app-header")?.remove();
  document.querySelector(".app-footer")?.remove();

  const header = document.createElement("header");
  header.className = "app-header";
  const langs = brand.languages
    .map((l) => `<option value="${l.code}" ${l.code === content.lang ? "selected" : ""}>${l.label}</option>`)
    .join("");
  header.innerHTML = `
    <a class="brand" ${embedded ? "" : `href="${brand.homeUrl}"`}>
      ${wordmark()}
    </a>
    <div class="app-title">
      <h1>${content.title}</h1>
      ${content.subtitle ? `<p>${rich(content.subtitle)}</p>` : ""}
    </div>
    <div class="app-tools">
      <span class="share-slot"></span>
      <select class="lang-select" id="lang-select" aria-label="${ui.language || "Language"}">${langs}</select>
      <button class="btn btn-ghost theme-toggle" type="button"
        aria-label="${ui.toggleTheme || "Toggle light/dark"}" title="${ui.toggleTheme || "Toggle light/dark"}">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/>
          <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>
        </svg></button>
    </div>`;
  header.querySelector(".theme-toggle").addEventListener("click", toggleTheme);
  // Share: the whole page, or only the part shown now (lib/share.js)
  const sb = shareButton(ui);
  header.querySelector(".share-slot").replaceWith(sb);
  sb.addEventListener("click", () => openShare(sb, ui, shareContext));
  header.querySelector(".lang-select").addEventListener("change", (e) => onLanguage(e.target.value));
  document.body.prepend(header);

  const footer = document.createElement("footer");
  footer.className = "app-footer";
  footer.innerHTML = `
    <nav>${embedded ? "" : brand.links.map((l) => `<a href="${l.href}">${l.label}</a>`).join("")}</nav>
    <span>${brand.footerNote}</span>`;
  document.body.append(footer);
}

/**
 * Standard page order for one scene, the same in every applet:
 *   note (current task + link to instructions) → display choices (method, signs, unknowns,
 *   angles, colours…) → drawing → controls → formulas → instructions.
 * Variable-height boxes come last so nothing above them jumps around.
 * On wide screens, controls and formulas sit beside the drawing.
 * The display box is collapsible; its summary line shows the current choices
 * (set with layout.setSummary(text)). It starts with the common section (lib/controls.js: commonDisplay).
 */
export function sceneLayout(container, ui) {
  container.innerHTML = `
    <div class="applet-note" data-note></div>
    <details class="card presentation" data-presentation>
      <summary><span class="presentation-title">${ui.presentation || "Display"}</span><span class="presentation-summary"></span></summary>
      <div class="presentation-body"><div class="display-scene"></div></div>
    </details>
    <div class="applet-body">
      <section class="stage" data-stage></section>
      <div class="side">
        <section class="card" data-controls><h3>${ui.controls || "Controls"}</h3></section>
        <section class="card" data-formulas><h3>${ui.formulas || "Formulas"}</h3></section>
      </div>
    </div>
    <section class="card instructions" data-instructions>
      <h3>${ui.instructions || "Instructions and explanations"}</h3>
    </section>`;
  const $ = (s) => container.querySelector(s);
  const box = (s) => {
    const inner = document.createElement("div");
    $(s).append(inner);
    return inner;
  };
  const details = $("[data-presentation]");
  // open by default only on large screens; folded elsewhere (the summary still shows the
  // choices) so the drawing and its controls stay visible without scrolling
  if (matchMedia("(min-width: 861px) and (min-height: 900px)").matches) details.open = true;
  // the display box starts with the section common to every applet (text, formulas, lines, grid, width; rule 33),
  // then the scene's own choices (layout.presentation)
  const common = commonDisplay(ui);
  details.querySelector(".presentation-body").prepend(common.el);
  return {
    note: $("[data-note]"),
    presentation: details.querySelector(".display-scene"),
    /** the scene's redraw, called after any common display setting changes */
    onDisplay: (fn) => onDisplayChange(fn, () => container.isConnected),
    /** a scene with an x–y grid shows the Grid row (call it while building the scene; read gridScale.get()) */
    showGrid: common.showGrid,
    setSummary: (text) => { details.querySelector(".presentation-summary").textContent = text; },
    stage: $("[data-stage]"),
    controls: box("[data-controls]"),
    formulas: box("[data-formulas]"),
    instructions: box("[data-instructions]"),
    instructionsSection: $("[data-instructions]"),
  };
}

/** Tell a parent page (iframe host) how tall we are, so it can size the frame. */
function reportHeight() {
  const send = () =>
    window.parent.postMessage(
      { type: "science-applet:height", height: document.documentElement.scrollHeight },
      "*",
    );
  new ResizeObserver(send).observe(document.body);
}
