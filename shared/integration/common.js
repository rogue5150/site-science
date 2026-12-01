// Pieces shared by the two scenes: a plot (axes, grid, numbers, curves), the function chooser, the sliders,
// the definitions box, and the display box (labels, line thickness, width).
import { el } from "../../lib/svg.js";
import { makePlot as libPlot, niceStep, handle, displayBox, rows, setRows, equationPanel } from "../../lib/plot.js";
import { sliderHTML as libSlider, definitionsBox } from "../../lib/controls.js";
import { animation } from "../../lib/anim.js";
import { FUNC_IDS, FREE_X, FREE_Y, X_MIN, X_MAX, cubicThrough } from "./model.js";
import { compileFormula } from "./formula.js";

/** The plot of this topic: the shared one (lib/plot.js) on the x window of every drawing of the topic. */
export const makePlot = (parent, box) => libPlot(parent, box, { xr: [X_MIN, X_MAX] });
export { niceStep, handle, displayBox, rows, setRows, equationPanel };

/** The y range of a plot that shows f (or A) on the whole x window, with a margin, from a few nice steps. */
export function rangeOf(f, { min = -1, max = 1, lo: x0 = X_MIN } = {}) {
  let lo = min, hi = max;
  // from where a bound can go (ln: 0.1): below it the curve dives and is cut at the frame
  for (let i = 0; i <= 200; i++) { const y = f(x0 + ((X_MAX - x0) * i) / 200); if (Number.isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
  const s = niceStep(hi - lo);
  return [Math.floor(lo / s - 0.25) * s, Math.ceil(hi / s + 0.25) * s];
}

/** The free curve: 4 handles at x = 0, 2, 4, 6 that move up and down. */
export function freeHandles(parent, P, state, onChange, cls = "c-func") {
  return FREE_X.map((x, i) => handle(parent, P, `${cls} in-free`, (_, y) => {
    state.pts = state.pts.map((v, j) => (j === i ? Math.round(Math.max(P.yr[0], Math.min(P.yr[1], y)) * 10) / 10 : v));
    onChange();
  }));
}

/** A slider with its name and readout (rule 7: never a bare value): the shared one, lib/controls.js. */
export const sliderHTML = (id, text, min, max, step) => libSlider({ id, text, min, max, step });

/** The function chooser (short names) and, under it, the expression of f on its own full-width line. */
export function functionChooser({ id, Lb, onChange, onExpr, label = Lb.function, cls = "c-func", name = "f" }) {
  const el0 = document.createElement("div");
  el0.innerHTML = `<div class="control-row"><label for="${id}">${label}</label>
      <select id="${id}" class="method-select">${FUNC_IDS.map((k) => `<option value="${k}">${Lb.functions[k]}</option>`).join("")}</select></div>
    <div class="in-expr ${cls}" id="${id}-expr"></div>
    <label class="in-typed ${cls}" hidden><span>${name}(x) =</span><input type="text" id="${id}-typed" class="in-typed-input" autocomplete="off"
      autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${Lb.typedPlaceholder || ""}" aria-label="${name}(x)"></label>`;
  const sel = el0.querySelector("select"), exprEl = el0.querySelector(".in-expr"), typedEl = el0.querySelector(".in-typed"), input = typedEl.querySelector("input");
  sel.addEventListener("change", () => onChange(sel.value));
  // the typed formula: read as it is typed; a formula that cannot be read is outlined in red and the last good one stays
  input.addEventListener("input", () => {
    const ok = compileFormula(input.value).ok;
    input.classList.toggle("is-bad", !ok);
    input.setAttribute("aria-invalid", String(!ok));
    if (ok) onExpr?.(input.value);
  });
  return {
    el: el0,
    set: (v, expr, typed) => {
      sel.value = v;
      const isTyped = v === "typed";
      exprEl.hidden = isTyped; typedEl.hidden = !isTyped;
      if (!isTyped) exprEl.innerHTML = expr;
      else if (document.activeElement !== input && !input.classList.contains("is-bad")) input.value = typed;
    },
  };
}

/** The definitions of the symbols used (rule 24c): the shared box, lib/controls.js. */
export const definitions = (ui, defs, { rich }) => definitionsBox(ui, defs, rich);

/**
 * A ▶ / ⏸ button that moves a value from 0 to 1 in `ms` milliseconds (lib/anim.js).
 * onFrame(t) is called on every frame; stop() when the reader takes over (a slider, a drag).
 */
export function player({ play, pause, ms, onFrame, from = () => 0 }) {
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "btn in-play";
  let t = 0;
  const label = () => { btn.textContent = anim.playing ? pause : play; };
  const anim = animation((dt) => {
    t = Math.min(1, t + (dt * 1000) / ms());
    if (t >= 1) anim.halt();
    onFrame(t);
    if (!anim.playing) label();
  });
  const stop = () => { anim.halt(); label(); };
  btn.addEventListener("click", () => {
    if (anim.playing) { stop(); return; }
    t = from() >= 0.999 ? 0 : from();              // at the end: start again from the beginning
    anim.start();
    label();
  });
  label();
  return { el: btn, stop, get playing() { return anim.playing; } };
}

/** Σ with its upper bound above and its lower bound under it: sumSym("n", "i = 1"). */
export const sumSym = (top, bottom) =>
  `<span class="in-sum"><span class="in-sum-lim">${top}</span><span class="in-sum-sig">Σ</span><span class="in-sum-lim">${bottom}</span></span>`;

/** The right-hand side of f, written with another variable (x_i, t…), in brackets when it is a sum or a quotient. */
export function exprOf(fn, num, v = "x", pts) {
  let e;
  if (fn.expr) e = fn.expr(num).replace(/^f\(x\) = /, "");
  else {
    // the free cubic: its coefficients, rounded to 2 decimals
    const c = cubicThrough(FREE_X, pts || FREE_Y), terms = [];
    [[3, "x³"], [2, "x²"], [1, "x"], [0, ""]].forEach(([k, xs]) => {
      const a = c[k];
      if (Math.abs(a) < 0.005) return;
      const mag = num(Math.abs(a), 2), body = xs ? (mag === "1" ? xs : `${mag} · ${xs}`) : mag;
      terms.push(terms.length ? `${a < 0 ? "−" : "+"} ${body}` : `${a < 0 ? "−" : ""}${body}`);
    });
    e = terms.join(" ") || "0";
  }
  e = e.replace(/\bx\b/g, v).replace(/e\^\(([^)]*)\)/g, "e<sup>$1</sup>");
  // brackets only when f is a sum at its top level (outside any bracket): (0,5 · x + 1) · Δx, but x² / 8 · Δx, 2 · sin(x) · Δx
  let depth = 0, sum = false;
  for (let i = 0; i < e.length; i++) {
    const ch = e[i];
    if (ch === "(") depth++; else if (ch === ")") depth--;
    else if (!depth && i > 0 && (ch === "+" || ch === "−") && e[i - 1] === " ") sum = true;
  }
  return sum ? `(${e})` : e;
}
