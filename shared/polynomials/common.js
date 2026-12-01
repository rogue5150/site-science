// Pieces shared by the scenes of the polynomials topic (expand, roots):
//   - the colour code written in formulas: NUMBERS orange (N), the VARIABLE x green (V), and the ring of each element of the
//     factored form (a violet, x green, x₁ pink, x₂ blue) that follows it through the calculation (ring);
//   - the plot of p with its two roots on the x axis (dragged, snapped to 0,5) and the legend of the curve;
//   - the sliders a, x₁, x₂ (and the readouts written with the same colours).
import { el } from "../../lib/svg.js";
import { sliderHTML, selectRow } from "../../lib/controls.js";
import { makePlot, handle } from "../../lib/plot.js";
import { X_MIN, X_MAX, R_MIN, R_MAX, A_MIN, A_MAX, clampA, coeffs, clean, fromFactors, PRESETS, PRESET_IDS, randomPreset } from "./model.js";

export { V, N, sym, ring } from "./write.js";
import { V, N, sym, polyText } from "./write.js";

/** The parts of a formula, as text for an SVG label: [[text, cls], …]; "_1" → subscript */
export function mathLabel(parent, x, y, parts, { anchor = "start", cls = "" } = {}) {
  const g = el("g", { class: `label pl-label ${cls}` }, parent);
  const t = el("text", { x, y, "text-anchor": anchor, "dominant-baseline": "middle" }, g);
  for (const [text, c] of parts) {
    const tsp = el("tspan", { class: c || "" }, t);
    String(text).split(/(_\w)/).forEach((s) => {
      if (/^_\w$/.test(s)) el("tspan", { class: "sub", "baseline-shift": "sub" }, tsp).append(s[1]);
      else if (s) tsp.append(s);
    });
  }
  return g;
}

/* ---------- the plot of p, its roots and its legend ---------- */
export const W = 1000, H = 560;
export const BOX = { x: 80, y: 50, w: 860, h: 400 };   // the legend sits under it (never on the curve)
export const Y_RANGE = [-8, 8];
const snap = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v * 2) / 2));

/**
 * The plot (lib/plot.js) and the two root handles; onRoot(k, v) when a root is dragged (k = 1 | 2), snapped to 0,5.
 * Returns { P, svg, gOver (overlays drawn by the scene), gH (handles), drawRoots(state, visible, tag, num) }.
 */
export function polyPlot(stage, { aria, onRoot, legendRoom = true }) {
  // legendRoom: a strip under the plot for the legend; without it the svg ends under the names of the roots
  const svg = el("svg", { class: "plot-svg pl-svg", viewBox: `0 0 ${W} ${legendRoom ? H : BOX.y + BOX.h + 50}`, role: "img", "aria-label": aria || "" }, stage);
  const P = makePlot(svg, BOX, { xr: [X_MIN, X_MAX] });
  const gOver = el("g", {}, svg);
  const gH = el("g", {}, svg);
  const h1 = handle(gH, P, "pl-root-1", (x) => onRoot(1, snap(x, R_MIN, R_MAX)));
  const h2 = handle(gH, P, "pl-root-2", (x) => onRoot(2, snap(x, R_MIN, R_MAX)));
  /** the roots on the x axis: a dot in the colour of its ring, its name / value in the colour of numbers, below the numbers */
  function drawRoots(s, visible, tag, num) {
    const near = Math.abs(P.X(s.x1) - P.X(s.x2)) < 90;
    for (const [k, h, v] of [[1, h1, s.x1], [2, h2, s.x2]]) {
      h.style.display = visible[`x${k}`] ? "" : "none";
      h.place(v, 0);
      if (!visible[`x${k}`]) continue;
      const y = P.Y(0) + 56 + (near && k === 2 ? 30 : 0);
      mathLabel(P.top, P.X(v), y, rootTag(k, v, tag, num), { anchor: "middle", cls: `pl-root-label pl-root-${k}` });
    }
  }
  return { P, svg, gOver, gH, drawRoots };
}

/** "x₁", "1" or "x₁ = 1" (labels: names / values / both) as label parts, all in the colour of numbers */
function rootTag(k, v, tag, num) {
  return [[tag(`x_${k}`, num(v)), "pl-num-fill"]];
}

/**
 * The legend of the curve, UNDER the plot (never on the curve, away from the zoom buttons), always two lines (owner, 2026-11-26):
 *   p(x) = a · (x − x₁) · (x − x₂) = a · x² + b · x + c        both literal forms, one "=" between them
 *   p(x) = 2 · (x + 1) · (x − 3) = 2 · x² − 4 · x − 6          the same with the values of the graph
 * Numbers orange, x green. Shrunk as a whole when it is wider than the plot (a phone), never cut.
 */
export function legend(P, s, num, { expanded = true, W: width = W, rootColours = false } = {}) {
  // rootColours (scene roots, owner 2026-11-27): x₁ and its value red, x₂ and its value pink (a stays blue)
  const r1 = rootColours ? "pl-x1-fill" : "pl-num-fill", r2 = rootColours ? "pl-x2-fill" : "pl-num-fill";
  const { b, c } = coeffs(s);
  const X = ["x", "pl-var-fill"], X2 = ["x²", "pl-var-fill"], n = (t) => [t, "pl-num-fill"], o = (t) => [t, ""];
  const fac = (v) => n(`${v < 0 ? "+" : "−"} ${num(Math.abs(v))}`);                 // x − x₁ with x₁ < 0 reads x + |x₁|
  const sgn = (v) => n(`${v < 0 ? "−" : "+"} ${num(Math.abs(clean(v)))}`);
  // expanded = false (scene roots): the factored form only, with letters, then with the values
  const lines = [
    [o("p("), X, o(") = "), n("a"), o(" · ("), X, o(" − "), ["x_1", r1], o(") · ("), X, o(" − "), ["x_2", r2], o(")"),
      ...(expanded ? [o(" = "), n("a"), o(" · "), X2, o(" + "), n("b"), o(" · "), X, o(" + "), n("c")] : [])],
    [o("p("), X, o(") = "), n(num(s.a)), o(" · ("), X, o(" "), [fac(s.x1)[0], r1], o(") · ("), X, o(" "), [fac(s.x2)[0], r2], o(")"),
      ...(expanded ? [o(" = "), n(num(s.a)), o(" · "), X2, o(" "), sgn(b), o(" · "), X, o(" "), sgn(c)] : [])],
  ];
  const g = el("g", {}, P.top);
  const x0 = 16;                                       // the whole width of the drawing (a phone needs every pixel)
  lines.forEach((parts, i) => mathLabel(g, x0, P.box.y + P.box.h + 42 + i * 38, parts, { cls: "pl-legend" }));
  // too wide (big text on a phone): shrink the two lines together from their left end, so they stay inside the drawing
  try {
    const w = g.getBBox().width, room = width - 2 * x0;
    if (w > room) { const k = room / w, y0 = P.box.y + P.box.h + 20; g.setAttribute("transform", `translate(${x0} ${y0}) scale(${k}) translate(${-x0} ${-y0})`); }
  } catch { /* not laid out yet (hidden): drawn at full size */ }
}

/* ---------- controls ---------- */
/** the sliders a, x₁, x₂ (with "show on the drawing" ticks) */
export function paramSliders(ui, Lb, prefix) {
  return sliderHTML({ id: `${prefix}-a`, text: Lb.sliders.a, min: A_MIN, max: A_MAX, step: 0.5, show: ui.showOnDrawing })
    + sliderHTML({ id: `${prefix}-x1`, text: Lb.sliders.x1, min: R_MIN, max: R_MAX, step: 0.5, show: ui.showOnDrawing })
    + sliderHTML({ id: `${prefix}-x2`, text: Lb.sliders.x2, min: R_MIN, max: R_MAX, step: 0.5, show: ui.showOnDrawing });
}

/** wire the sliders a, x₁, x₂: input → state (a never 0), tick → visible; returns refresh() that writes values and readouts */
/** x₁ ≤ x₂ (owner's rule: factors in increasing order of their roots): root k set to v, stopped at the other one */
export const setRoot = (state, k, v) => { if (k === 1) state.x1 = Math.min(v, state.x2); else state.x2 = Math.max(v, state.x1); };

export function wireParams(box, prefix, state, visible, num, update) {
  const $ = (s) => box.querySelector(s);
  // a = 0 is skipped (p would not be of degree 2): the slider goes on to the other side
  $(`#${prefix}-a`).addEventListener("input", (e) => { const v = +e.target.value; state.a = Math.abs(v) < 0.05 ? (state.a > 0 ? -0.5 : 0.5) : clampA(v); update(); });
  // x₁ ≤ x₂ always, so the factors are written in increasing order of their roots (owner's rule): a root stops at the other
  $(`#${prefix}-x1`).addEventListener("input", (e) => { setRoot(state, 1, +e.target.value); update(); });
  $(`#${prefix}-x2`).addEventListener("input", (e) => { setRoot(state, 2, +e.target.value); update(); });
  for (const k of ["a", "x1", "x2"]) $(`#${prefix}-${k}-show`).addEventListener("change", (e) => { visible[k] = e.target.checked; update(); });
  return () => {
    for (const k of ["a", "x1", "x2"]) $(`#${prefix}-${k}`).value = state[k];
    $(`#${prefix}-a-out`).innerHTML = `${N(sym("a"))} = ${N(num(state.a))}`;
    $(`#${prefix}-x1-out`).innerHTML = `${N(sym("x", 1))} = ${N(num(state.x1))}`;
    $(`#${prefix}-x2-out`).innerHTML = `${N(sym("x", 2))} = ${N(num(state.x2))}`;
  };
}

/** The legend of the colours, first in the formulas box: numbers orange, the variable green */
export const colourKey = (L) => `<p class="pl-key">${N(L.keyNumbers)} ; ${V(L.keyVariable)}</p>`;

/* ---------- scenes on any polynomial (horner, candidates) ---------- */
/** an svg with one plot (BOX), its window set later (P.xr, frame's yr); gOver: overlays, gH: handles */
export function curvePlot(stage, aria) {
  // no legend under this plot: the svg ends just under the numbers of the x axis
  const svg = el("svg", { class: "plot-svg pl-svg", viewBox: `0 0 ${W} ${BOX.y + BOX.h + 40}`, role: "img", "aria-label": aria || "" }, stage);
  const P = makePlot(svg, BOX, { xr: [X_MIN, X_MAX] });
  return { svg, P, gOver: el("g", {}, svg), gH: el("g", {}, svg) };
}

/**
 * The polynomial to work on: a drop-down of the presets (written in expanded form, plain text) and "New random polynomial".
 * onChange(poly) with poly = { a, roots, quad } (model.js PRESETS / randomPreset). Returns { el, set(id) }.
 */
export function polyChooser({ id, Lb, num, onChange }) {
  const wrap = document.createElement("div");
  const text = (p) => polyText(fromFactors(p.a, p.roots, p.quad), num);
  const row = selectRow({ id, label: Lb.polynomial, value: PRESET_IDS[0],
    options: [...PRESET_IDS.map((k) => ({ value: k, text: text(PRESETS[k]) })), { value: "random", text: Lb.random }],
    onChange: (v) => onChange(v === "random" ? randomPreset() : PRESETS[v], v) });
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "btn pl-new";
  btn.textContent = Lb.newRandom;
  const sel = row.el.querySelector("select");
  btn.addEventListener("click", () => {
    const p = randomPreset();
    sel.value = "random";
    sel.options[sel.options.length - 1].text = text(p);
    onChange(p, "random");
  });
  wrap.append(row.el, btn);
  return {
    el: wrap,
    set: (v, p) => { sel.value = v; if (v === "random" && p) sel.options[sel.options.length - 1].text = text(p); },
  };
}
