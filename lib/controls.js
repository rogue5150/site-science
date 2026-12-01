import { setArrowScale } from "./svg.js";
import { rememberTyped } from "./typed.js";
import { unitFactors } from "./units.js";
const KNOWN_FACTORS = [...new Set([1, 100, 0.01, 1000, 0.001, ...unitFactors()])];
// Small reusable controls.

/**
 * A labelled switch between a few options (e.g. colour mode, sign convention).
 * Returns { el, set(value), setDisabled(bool) }. The row is always present
 * (only disabled when irrelevant), so the box never changes height.
 */
/** A labelled <select> row (for longer lists, e.g. calculation methods). Returns { el, set(value) }. */
export function selectRow({ id, label, options, value, onChange }) {
  const el = document.createElement("div");
  el.className = "control-row";
  el.innerHTML = `<label for="${id}">${label}</label>
    <select id="${id}" class="method-select">
      ${options.map((o) => `<option value="${o.value}">${o.text}</option>`).join("")}
    </select>`;
  const sel = el.querySelector("select");
  sel.value = value;
  sel.addEventListener("change", () => onChange(sel.value));
  return { el, set: (v) => { sel.value = v; } };
}

export function segmented({ label, options, value, onChange, note, stacked = false }) {
  const el = document.createElement("div");
  // stacked: long option names, the buttons on their own full-width line under the label (rule 32)
  el.className = stacked ? "control-row is-stacked" : "control-row";
  // `note`: small text under the label, on the left (e.g. the names of the unknowns)
  el.innerHTML = `
    <div class="control-label"><span>${label}</span>${note ? `<span class="control-sub">${note}</span>` : ""}</div>
    <div class="segmented" role="group" aria-label="${label}">
      ${options.map((o) => `<button type="button" data-value="${o.value}" data-text="${o.text}">${o.text}</button>`).join("")}
    </div>`;
  const buttons = [...el.querySelectorAll("button")];
  const set = (v) => buttons.forEach((b) => b.setAttribute("aria-pressed", b.dataset.value === v));
  buttons.forEach((b) => b.addEventListener("click", () => { set(b.dataset.value); onChange(b.dataset.value); }));
  set(value);
  return {
    el,
    set,
    // only the buttons are greyed out; the label (and e.g. an unknown's checkbox in it) stays active
    setDisabled: (off) => { el.querySelector(".segmented").classList.toggle("is-disabled", off); buttons.forEach((b) => (b.disabled = off)); },
  };
}

/** "Labels: names / values / both" (rule 19, every drawing; lib/labels.js: makeTag). Returns the segmented row. */
export const labelsChoice = (ui, { value, onChange, label = ui.labels }) => segmented({
  label, value, onChange,
  options: [{ value: "names", text: ui.labelsNames }, { value: "values", text: ui.labelsValues }, { value: "both", text: ui.labelsBoth }],
});
/** The name of a labels mode, for the display box's summary line: "Names", "Values", "Both". */
export const labelsName = (ui, mode) => ({ names: ui.labelsNames, values: ui.labelsValues, both: ui.labelsBoth })[mode];

/** The "Definitions" box at the top of the formulas box (rule 24c), open by default: items = [[name, text], …]. */
export function definitionsBox(ui, items, rich) {
  const d = document.createElement("details");
  d.className = "defs";
  d.open = true;
  d.innerHTML = `<summary>${ui.definitions}</summary><dl>${items.map(([n, t]) => `<div><dt>${rich(n)}</dt><dd>${rich(t)}</dd></div>`).join("")}</dl>`;
  return d;
}

/**
 * One parameter slider, the same markup in every applet: its name (rule 7), with a "show on the drawing" checkbox in
 * front when `show` gives the checkbox's aria-label (rule 19, id `<id>-show`), the readout `<id>-out` (typed values,
 * rule 31) and the range `<id>`. Options: `def` (data-default, what a double click puts back, rule 27), `factor`
 * (data-factor: displayed = value · factor, for typing), `entry: false` (data-entry="off": the readout is not a value
 * that can be typed), `value`.
 */
export function sliderHTML({ id, text, min, max, step, show, def, factor, entry = true, value, data, checked = true, checkData, label }) {
  const attr = (k, v) => (v === undefined || v === null ? "" : ` ${k}="${v}"`);
  // data / checkData: data-* attributes of the row / of its checkbox (a slider found by its row, e.g. the diagrams of the beam)
  const dataAttrs = (o) => Object.entries(o || {}).map(([k, v]) => attr(`data-${k}`, v)).join("");
  const aria = label ?? String(text).replace(/<[^>]+>/g, "");
  return `<div class="control"${dataAttrs(data)}>
    <label class="control-name"${show || !id ? "" : attr("for", id)}>${show ? `<input type="checkbox"${id ? attr("id", `${id}-show`) : ""}${dataAttrs(checkData)}${checked ? " checked" : ""} aria-label="${show}">` : ""}<span>${text}</span></label>
    <output${id ? attr("id", `${id}-out`) : ""}></output>
    <input${id ? attr("id", id) : ""} type="range"${attr("min", min)}${attr("max", max)}${attr("step", step)}${attr("value", value)}${attr("data-default", def)}${attr("data-factor", factor)}${entry ? "" : ' data-entry="off"'} aria-label="${aria}">
  </div>`;
}

/* ---------------- the common display settings (every applet, every scene) ----------------
 * The display box of every scene starts with the same section (lib/applet.js: sceneLayout builds it):
 *   Text size · Formula size · Line thickness · Grid (scenes with an x–y grid) · Width (desktop only).
 * Each one is ONE value for the whole page (every scene's row follows) and is remembered in this browser.
 */
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, v) { try { localStorage.setItem(key, v); } catch { /* no storage: private mode, sandbox */ } },
};
const setVar = (name, v) => { if (typeof document !== "undefined") document.documentElement.style.setProperty(name, String(v)); };

/** A page-wide setting in percent: { get(), row({ label, cls }) → { el } }. Every row of the page shows the same value. */
function pageSetting({ key, min, max, step, apply }) {
  let k = 1;
  const saved = parseFloat(store.get(key));
  if (saved >= min / 100 && saved <= max / 100) k = saved;
  apply(k);
  const rows = new Set();
  const listeners = new Set();
  return {
    get: () => k,
    /** called after every change (the scene redraws itself) */
    onChange: (fn) => listeners.add(fn),
    row({ label, cls = "" }) {
      const el = document.createElement("div");
      el.className = `control-row size-row ${cls}`;
      el.innerHTML = `<div class="control-label"><span>${label}</span></div>
        <div class="size-input"><input type="range" min="${min}" max="${max}" step="${step}" data-default="100" aria-label="${label}"><output></output></div>`;
      const input = el.querySelector("input"), output = el.querySelector("output");
      // a typed value (137,5) is kept and shown as typed (rule 31)
      const show = () => { const v = Math.round(k * 1e4) / 100; input.value = v; output.textContent = `${String(v).replace(".", ",")} [%]`; };
      rows.add(show);
      show();
      input.addEventListener("input", () => {
        k = +input.value / 100;
        apply(k);
        store.set(key, String(k));
        for (const r of rows) r();
        for (const fn of listeners) fn(k);
      });
      return { el };
    },
  };
}

// Text size: everything written in the drawing (CSS --text-k; an applet may set a larger normal size with --text-base).
export const textScale = pageSetting({ key: "science.textK", min: 50, max: 250, step: 10, apply: (k) => setVar("--text-k", k) });
// Formula size: the formulas box (and an applet's big formula under its drawing); CSS --formula-k.
export const formulaScale = pageSetting({ key: "science.formulaK", min: 50, max: 250, step: 10, apply: (k) => setVar("--formula-k", k) });
// Line thickness: arrows of forces and couples, curves… (never the axes, c-guide): CSS --arrow-k and lib/svg.js arrow heads.
export const lineScale = pageSetting({ key: "science.arrowK", min: 50, max: 250, step: 10, apply: (k) => setArrowScale(k) });
// Grid: the size of the squares of an x–y grid (100 [%] = the applet's normal grid). Only scenes with a grid show it.
export const gridScale = pageSetting({ key: "science.gridK", min: 50, max: 250, step: 50, apply: () => {} });

// Width: normal / full (desktop only, the row is hidden on a phone): full = the page uses the whole width of the
// screen, the controls and formulas in one column on the right, the drawing takes all the rest.
const widthRows = new Set();
// Default (owner, 2026-11-23): Full on a computer (mouse or trackpad), Normal on a phone or tablet (touch). A choice made
// afterwards is remembered under "science.width" (the older key "science.fullWidth" is ignored, so every computer starts Full).
export const WIDTH_KEY = "science.width";
export const defaultFullWidth = () => typeof matchMedia !== "function" || !matchMedia("(pointer: coarse)").matches;
let fullWidth = (() => {
  const v = store.get(WIDTH_KEY);
  if (v === "full" || v === "normal") return v === "full";
  return defaultFullWidth();
})();
const applyWidth = () => { if (typeof document !== "undefined") document.documentElement.classList.toggle("is-full", fullWidth); };
applyWidth();
const widthListeners = new Set();
export function widthChoice({ label, normal, full }) {
  const row = segmented({
    label, options: [{ value: "normal", text: normal }, { value: "full", text: full }], value: fullWidth ? "full" : "normal",
    onChange: (v) => {
      fullWidth = v === "full";
      applyWidth();
      store.set(WIDTH_KEY, fullWidth ? "full" : "normal");
      for (const ctl of widthRows) ctl.set(v);
      for (const fn of widthListeners) fn();
    },
  });
  row.el.classList.add("width-choice");
  widthRows.add(row);
  return row;
}

/**
 * The common section at the top of every display box (house rule 33). `onChange` (the scene's redraw) is called after
 * any of its settings changes. Returns { el, showGrid() }: a scene with an x–y grid calls showGrid() while it builds
 * itself (before the first paint, so nothing moves) and reads gridScale.get() when it draws.
 */
export function commonDisplay(ui) {
  const el = document.createElement("div");
  el.className = "display-common";
  const width = widthChoice({ label: ui.width, normal: ui.widthNormal, full: ui.widthFull }).el;
  el.append(
    textScale.row({ label: ui.textSize, cls: "text-size" }).el,
    formulaScale.row({ label: ui.formulaSize, cls: "formula-size" }).el,
    lineScale.row({ label: ui.lineThickness, cls: "arrow-thickness" }).el,
    width,
  );
  // the Grid row is added (not only shown) so the two columns of the box stay in step on a desktop
  let grid;
  return { el, showGrid: () => { grid ??= gridScale.row({ label: ui.grid, cls: "grid-size" }).el; width.before(grid); } };
}

/** Register a scene's redraw: called after any common display setting changes (only while `alive()` is true). */
export function onDisplayChange(fn, alive = () => true) {
  const call = () => { if (alive()) fn(); };
  for (const s of [textScale, formulaScale, lineScale, gridScale]) s.onChange(call);
  widthListeners.add(call);
}

/**
 * Type a value instead of dragging (every slider readout of `root`): a double click (double tap on a phone, or Enter
 * when the readout has the focus) turns the readout into a text box. Enter or leaving the box sets the slider; Escape
 * cancels. The number is typed in the DISPLAYED unit: the slider's data-factor converts it (display = value · factor,
 * 1 by default, e.g. imperial units). Commas and spaces are accepted (2,5 ; 1 500), the value is kept inside min … max,
 * and it is NOT rounded to the slider's step (μ = 0,37 stays 0,37). The readout wears a dotted underline and a small
 * pencil, so students see it can be typed in.
 */
/**
 * A slider over a list of round values (graduations 100, 200, 500…; scales): its position is an index in the list, and a
 * TYPED value may fall between two of them (rule 31: 1 254,78): the position is then fractional, linear in between.
 *   listValue(list, pos) → the value; listPos(list, value) → the position
 *   listEntry(range, list, { shown, unshown }) gives the slider its typed-value conversion (displayed = shown(value))
 */
export function listValue(list, pos) {
  const p = Math.max(0, Math.min(list.length - 1, pos)), j = Math.min(list.length - 2, Math.floor(p));
  return list[j] + (list[j + 1] - list[j]) * (p - j);
}
export function listPos(list, v) {
  if (v <= list[0]) return 0;
  for (let j = 0; j < list.length - 1; j++) if (v <= list[j + 1]) return j + (v - list[j]) / (list[j + 1] - list[j]);
  return list.length - 1;
}
export function listEntry(range, list, { shown = (v) => v, unshown = (v) => v } = {}) {
  range.toDisplay = (p) => shown(listValue(list, p));
  range.fromDisplay = (n) => listPos(list, unshown(n));
}

export function valueEntry(root, { hint = "Double click to type a value" } = {}) {
  for (const control of root.querySelectorAll(".control, .size-row")) {
    const out = control.querySelector("output"), range = control.querySelector('input[type="range"]');
    if (!out || !range || out.dataset.entry || range.dataset.entry === "off") continue;
    out.dataset.entry = "1";
    out.classList.add("is-editable");
    out.tabIndex = 0;
    out.title = hint;
    out.setAttribute("role", "button");
    out.setAttribute("aria-label", hint);
    // the exact typed value: the slider itself snaps back to its step afterwards (1 254,78 → 1 255), so the readout, the
    // factor and the next text box use this one, until the slider is moved by hand
    range.addEventListener("input", (e) => { if (e.isTrusted) delete range.typedValue; });
    const current = () => (range.typedValue !== undefined && Math.abs(range.typedValue - +range.value) <= (parseFloat(range.step) || 1e-9) + 1e-9 ? range.typedValue : +range.value);
    const open = () => {
      if (range.disabled || control.querySelector(".value-entry")) return;
      const lang = document.documentElement.lang || "en";
      // display = value · factor: given by the slider (data-factor), else read from the readout (units, radians…)
      const f = parseFloat(range.dataset.factor) || factorFromReadout(out.textContent, current(), lang) || 1;
      const box = document.createElement("input");
      box.type = "text";
      box.className = "value-entry";
      box.setAttribute("inputmode", "decimal");
      box.setAttribute("aria-label", hint);
      // a slider whose readout is not proportional to it gives its own conversion: range.toDisplay / range.fromDisplay
      const shownNow = range.toDisplay ? range.toDisplay(current()) : current() * f;
      box.value = new Intl.NumberFormat(lang, { maximumFractionDigits: 4, useGrouping: false }).format(shownNow);
      out.after(box);
      out.hidden = true;
      box.focus();
      box.select();
      let done = false;
      const close = (commit) => {
        if (done) return;
        done = true;
        const raw = box.value.replace(/[\s  ]/g, "").replace("−", "-").replace(",", ".");
        const n = parseFloat(raw);
        box.remove();
        out.hidden = false;
        if (!commit || !Number.isFinite(n)) return;
        // shown as typed (lib/typed.js), except on a slider of whole numbers (data-typed="nearest": n, Δx = (b − a) / n…)
        if (range.dataset.typed !== "nearest") rememberTyped(n, (raw.split(".")[1] || "").replace(/\D.*$/, "").length);
        const v = Math.min(+range.max, Math.max(+range.min, range.fromDisplay ? range.fromDisplay(n) : n / f));
        const step = range.step;
        range.step = "any";                      // keep the typed value exactly (not rounded to the step)
        range.value = String(v);
        range.typedValue = v;
        range.dispatchEvent(new Event("input", { bubbles: true }));
        range.dispatchEvent(new Event("change", { bubbles: true }));
        range.step = step;
      };
      box.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); close(true); out.focus(); }
        else if (e.key === "Escape") { e.preventDefault(); close(false); out.focus(); }
      });
      box.addEventListener("blur", () => close(true));
    };
    out.addEventListener("dblclick", open);
    out.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); open(); } });
    // double tap (touch): two quick taps on the readout
    let last = 0;
    out.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "touch") return;
      const now = performance.now();
      if (now - last < 350) { last = 0; e.preventDefault(); open(); } else last = now;
    });
  }
}

// "2,5" (fr) / "2.5" (en), "1 500" / "1,500", "−3": a typed or displayed number
function parseNumber(text, lang) {
  const dec = (1.5).toLocaleString(lang).replace(/\d/g, "") || ".";
  let t = String(text).replace(/[\s\u00a0\u202f]/g, "").replace(/−/g, "-");
  if (dec === ",") t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".");
  return parseFloat(t);
}
function factorFromReadout(text, value, lang) {
  const m = String(text).match(/[=≤]\s*([−\-]?[\d\s\u00a0\u202f.,]+)/);
  if (!m || Math.abs(value) < 1e-9) return 0;
  const n = parseNumber(m[1], lang);
  if (!Number.isFinite(n) || Math.abs(n) < 1e-12) return 0;
  // the readout may show a value between the slider's steps (the slider snaps, e.g. after a new length): the ratio is
  // then only roughly the factor, so it goes to the nearest known one (units, degrees → radians, [%], 1)
  const r = n / value;
  return KNOWN_FACTORS.reduce((best, f) => (Math.abs(Math.log(Math.abs(r) / f)) < Math.abs(Math.log(Math.abs(r) / best)) ? f : best), 1) * Math.sign(r);
}
