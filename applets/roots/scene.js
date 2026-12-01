// Scene "roots": why x₁ is a root of p(x) = a · (x − x₁) · (x − x₂), shown with three plots on the same x axis:
//   1. the first factor  y = x − x₁ (a line that is 0 exactly at x = x₁),
//   2. the second factor y = x − x₂ (0 exactly at x = x₂),
//   3. the product p(x) = a · (x − x₁) · (x − x₂).
// A value of x (slider, or the green dot dragged on any x axis) runs through the three plots: the height of each factor is
// drawn as a bar at x, and p(x) is a times the product of the two heights. Where one height is 0, the product is 0 whatever
// the other one: the curve of p cuts the x axis there. The signs of the two heights give the sign of p.
import { el, arrow, autoScaleLabels } from "../../lib/svg.js";
import { sliderHTML, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { V, N } from "../../shared/polynomials/write.js";
import { rowsOf } from "./rows.js";
import { makePlot, handle, displayBox, setRows } from "../../lib/plot.js";
import { factored, clean, X_MIN, X_MAX, R_MIN, R_MAX } from "../../shared/polynomials/model.js";
import { mathLabel, legend, setRoot, paramSliders, wireParams, colourKey } from "../../shared/polynomials/common.js";

const W = 1000, H = 900, PLOT_H = 200;          // under the third plot: the two lines of p (legend)
const YR = [-10, 10], YF = [-5, 5];          // p; the two factors (lines of slope 1)
const START = { a: 1, x1: -1, x2: 3, x: 4 };
const snap = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v * 2) / 2));

export function createRootsScene({ layout, scene, common, rich, num, ui, params, startStep, onStep }) {
  const Lb = { ...common, ...scene.labels };
  const state = { ...START };
  const visible = { a: true, x1: true, x2: true, x: true };

  /* ---------- drawing: three plots, one above the other, the same x axis ---------- */
  const svg = el("svg", { class: "plot-svg pl-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  const plots = [0, 1, 2].map((i) => makePlot(svg, { x: 80, y: 50 + i * 270, w: 860, h: PLOT_H }, { xr: [X_MIN, X_MAX] }));
  const gOver = el("g", {}, svg), gH = el("g", {}, svg);
  const [P1, P2, Pp] = plots;
  const h1 = handle(gH, P1, "pl-root-1", (x) => { setRoot(state, 1, snap(x, R_MIN, R_MAX)); update(); });
  const h2 = handle(gH, P2, "pl-root-2", (x) => { setRoot(state, 2, snap(x, R_MIN, R_MAX)); update(); });
  const hx = plots.map((P) => handle(gH, P, "pl-x-handle", (x) => { state.x = snap(x, X_MIN, X_MAX); update(); }));
  makeZoomable(svg, { stage: layout.stage, labels: ui });

  /* ---------- display box ---------- */
  const display = displayBox({ layout, ui, params, onChange: () => update() });

  /* ---------- controls ---------- */
  const box = document.createElement("div");
  box.innerHTML = sliderHTML({ id: "ro-x", text: Lb.sliders.x, min: X_MIN, max: X_MAX, step: 0.5, show: ui.showOnDrawing }) + paramSliders(ui, Lb, "ro");
  layout.controls.append(box);
  const $ = (s) => box.querySelector(s);
  const refreshParams = wireParams(box, "ro", state, visible, num, () => update());
  $("#ro-x").addEventListener("input", (e) => { state.x = +e.target.value; update(); });
  $("#ro-x-show").addEventListener("change", (e) => { visible.x = e.target.checked; update(); });

  /* ---------- formulas ---------- */
  const key = document.createElement("div");
  key.innerHTML = colourKey(Lb);
  const calc = document.createElement("div");
  calc.className = "formula-block pl-rows";
  // the rule, a sentence: under the rows, free to wrap (it is not a formula)
  const rule = document.createElement("p");
  rule.className = "pl-rule";
  rule.innerHTML = rich(Lb.zeroProduct);
  layout.formulas.append(key, definitionsBox(ui, Lb.defs, rich), calc, rule);

  /* ---------- steps ---------- */
  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (s, i) => { onStep?.(i); Object.assign(state, s.setup || {}); update(); },
  });

  function update() {
    refreshParams();
    $("#ro-x").value = state.x;
    $("#ro-x-out").innerHTML = `${V()} = ${N(num(state.x))}`;
    layout.setSummary(display.summary());
    draw();
    setRows(calc, rowsOf(state, num, Lb));
    const d1 = clean(state.x - state.x1), d2 = clean(state.x - state.x2);
    lesson.update({ ...state, d1, d2, p: clean(factored(state, state.x)) });
  }

  // the name of a factor as label parts: x − x₁ (x green, x₁ orange); with its value (labels: values / both)
  const factorParts = (k, d) => {
    const nm = [["x", "pl-var-fill"], [" − ", ""], [`x_${k}`, `pl-x${k}-fill`]], val = [[num(d), "pl-num-fill"]];
    return display.mode === "names" ? nm : display.mode === "values" ? val : [...nm, [" = ", ""], ...val];
  };

  function draw() {
    const d1 = clean(state.x - state.x1), d2 = clean(state.x - state.x2), p = clean(factored(state, state.x));
    gOver.replaceChildren();
    plots.forEach((P, i) => {
      P.clear();
      P.frame({ yr: i < 2 ? YF : YR, xName: "x", yName: "", num, yLines: 2 });
    });
    // the names of the y axes, outside the plots (rule 24), with the colours of numbers and of the variable
    const yName = (P, parts) => mathLabel(P.back, P.X(0), P.box.y - 34, parts, { anchor: "middle" });
    yName(P1, [["y = ", ""], ["x", "pl-var-fill"], [" − ", ""], ["x_1", "pl-x1-fill"]]);
    yName(P2, [["y = ", ""], ["x", "pl-var-fill"], [" − ", ""], ["x_2", "pl-x2-fill"]]);
    // p: its name; under its plot (tick "a"), the factored form with letters, and on the line below with the values of the
    // graph (owner, 2026-11-26): a drawn (rule 11)
    yName(Pp, [["p(", ""], ["x", "pl-var-fill"], [")", ""]]);
    if (visible.a) legend(Pp, state, num, { expanded: false, rootColours: true });
    // the two factors: lines of slope 1, zero at their root; the product: the curve of p
    P1.curve((x) => x - state.x1, "pl-curve pl-factor-1");
    P2.curve((x) => x - state.x2, "pl-curve pl-factor-2");
    Pp.curve((x) => factored(state, x), "pl-curve");
    // the roots: on their factor's axis (dragged there) and on the axis of p (where the curve cuts it)
    const rootLabel = (P, k, v, dy = 0) => mathLabel(P.top, P.X(v), P.Y(0) + 56 + dy, [[display.tag(`x_${k}`, num(v)), `pl-x${k}-fill`]], { anchor: "middle", cls: `pl-root-label pl-root-${k}` });
    const near = Math.abs(Pp.X(state.x1) - Pp.X(state.x2)) < 90;
    for (const [k, h, P, v] of [[1, h1, P1, state.x1], [2, h2, P2, state.x2]]) {
      h.style.display = visible[`x${k}`] ? "" : "none";
      h.place(v, 0);
      if (!visible[`x${k}`]) continue;
      rootLabel(P, k, v);
      el("circle", { class: `pl-root-dot pl-root-${k}`, cx: Pp.X(v), cy: Pp.Y(0), r: 6 }, Pp.top);
      rootLabel(Pp, k, v, near && k === 2 ? 30 : 0);
    }
    // the value of x: a guide through the three plots, the height of each factor and p(x)
    hx.forEach((h, i) => { h.style.display = visible.x ? "" : "none"; h.place(state.x, 0); });
    if (!visible.x) return;
    const X = P1.X(state.x);
    el("line", { class: "pl-guide", x1: X, x2: X, y1: P1.box.y, y2: Pp.box.y + Pp.box.h }, gOver);
    const clampY = (P, v) => P.Y(Math.max(P.yr[0], Math.min(P.yr[1], v)));
    const right = state.x < 2.5;
    // a factor x − xₖ: an arrow ON the x axis from xₖ to x (how far x is from xₖ; to the right = positive), its label above
    // it; a factor that is 0: no arrow, "x − xₖ = 0" in bold beside the dot, whatever the labels choice
    const factor = (P, k, d, xk) => {
      const name = [["x", "pl-var-fill"], [" − ", ""], [`x_${k}`, `pl-x${k}-fill`]];
      if (d === 0) { mathLabel(P.top, X + 16, P.Y(0) - 24, [...name, [" = ", ""], ["0", "pl-num-fill"]], { cls: "pl-zero" }); return; }
      arrow(gOver, `pl-root-${k} pl-dist`).update(P.X(xk), P.Y(0), X, P.Y(0));
      mathLabel(P.top, (P.X(xk) + X) / 2, P.Y(0) - 24, factorParts(k, d), { anchor: "middle" });
    };
    factor(P1, 1, d1, state.x1);
    factor(P2, 2, d2, state.x2);
    // p(x): a bar from the x axis up (or down) to the curve
    const bar = (P, v, cls, parts, name) => {
      if (v === 0) { mathLabel(P.top, X + 16, P.Y(0) - 24, [...name, [" = ", ""], ["0", "pl-num-fill"]], { cls: "pl-zero" }); return; }
      el("line", { class: `pl-bar ${cls}`, x1: X, x2: X, y1: P.Y(0), y2: clampY(P, v) }, gOver);
      mathLabel(P.top, X + (right ? 14 : -14), (P.Y(0) + clampY(P, v)) / 2, parts, { anchor: right ? "start" : "end" });
    };
    const pName = [["p(", ""], ["x", "pl-var-fill"], [")", ""]], pVal = [[num(p), "pl-num-fill"]];
    bar(Pp, p, "pl-bar-p", display.mode === "names" ? pName : display.mode === "values" ? pVal : [...pName, [" = ", ""], ...pVal], pName);
  }

  lesson.go(lesson.index);
}

export default { create: createRootsScene };
