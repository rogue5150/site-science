// Scene "complex": a polynomial of degree 2 without real roots, p(x) = a · [(x − α)² + β²] with β > 0. Its curve never meets
// the x axis (Δ = −4 · a² · β² < 0), but with i² = −1 the sum of squares becomes a difference: p(x) = a · (x − z₁) · (x − z₂),
// z₁ = α + i · β and z₂ = α − i · β. Two plots: the curve of p (top) and the complex plane (bottom), whose real axis is lined up
// with the x axis: the roots sit right under the vertex of the parabola (Re z = α), at ± β from the axis; the vertex is at height
// a · β². z₁ and z₂ are dragged in the plane (mirror images), or set with the sliders α, β.
import { el, autoScaleLabels } from "../../lib/svg.js";
import { sliderHTML, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { makePlot, handle, displayBox, setRows, equationPanel } from "../../lib/plot.js";
import { clampA, clean } from "../../shared/polynomials/model.js";
import { N } from "../../shared/polynomials/write.js";
import { mathLabel, colourKey } from "../../shared/polynomials/common.js";
import { rowsOf } from "./rows.js";

const W = 1000, H = 800, XR = [-4, 4], YR = [-10, 10], IM = [-3, 3], B_MAX = 2.5;
const START = { a: 1, alpha: 1, beta: 1.5 };

export function createComplexScene({ layout, scene, common, rich, num, ui, params, startStep, onStep }) {
  const Lb = { ...common, ...scene.labels, sliders: { ...common.sliders, ...scene.labels.sliders } };
  const state = { ...START };
  const visible = { a: true, alpha: true, beta: true };

  /* ---------- drawing: the curve of p, and under it the complex plane (Re lined up with x) ---------- */
  const svg = el("svg", { class: "plot-svg pl-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  const Pp = makePlot(svg, { x: 80, y: 50, w: 860, h: 300 }, { xr: XR });
  const Pc = makePlot(svg, { x: 80, y: 450, w: 860, h: 300 }, { xr: XR });
  const gOver = el("g", {}, svg), gH = el("g", {}, svg);
  const snap = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v * 2) / 2));
  const drag = (x, y) => { state.alpha = snap(x, XR[0] + 1, XR[1] - 1); state.beta = snap(Math.abs(y), 0, B_MAX); update(); };
  const h1 = handle(gH, Pc, "pl-root-1", drag), h2 = handle(gH, Pc, "pl-root-2", drag);
  makeZoomable(svg, { stage: layout.stage, labels: ui });
  const panel = equationPanel(svg);
  panel.classList.add("pl-rows");

  /* ---------- display box ---------- */
  const display = displayBox({ layout, ui, params, onChange: () => update() });

  /* ---------- controls ---------- */
  const box = document.createElement("div");
  box.innerHTML = sliderHTML({ id: "co-a", text: Lb.sliders.a, min: -3, max: 3, step: 0.5, show: ui.showOnDrawing })
    + sliderHTML({ id: "co-alpha", text: Lb.sliders.alpha, min: XR[0] + 1, max: XR[1] - 1, step: 0.5, show: ui.showOnDrawing })
    + sliderHTML({ id: "co-beta", text: Lb.sliders.beta, min: 0, max: B_MAX, step: 0.5, show: ui.showOnDrawing });
  layout.controls.append(box);
  const $ = (s) => box.querySelector(s);
  // a = 0 is skipped (p would not be of degree 2)
  $("#co-a").addEventListener("input", (e) => { const v = +e.target.value; state.a = Math.abs(v) < 0.05 ? (state.a > 0 ? -0.5 : 0.5) : clampA(v); update(); });
  $("#co-alpha").addEventListener("input", (e) => { state.alpha = +e.target.value; update(); });
  $("#co-beta").addEventListener("input", (e) => { state.beta = +e.target.value; update(); });
  for (const k of ["a", "alpha", "beta"]) $(`#co-${k}-show`).addEventListener("change", (e) => { visible[k] = e.target.checked; update(); });

  /* ---------- formulas ---------- */
  const key = document.createElement("div");
  key.innerHTML = colourKey(Lb);
  layout.formulas.append(key, definitionsBox(ui, Lb.defs, rich));

  /* ---------- steps ---------- */
  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (s, i) => { onStep?.(i); Object.assign(state, s.setup || {}); update(); },
  });

  function update() {
    for (const k of ["a", "alpha", "beta"]) $(`#co-${k}`).value = state[k];
    $("#co-a-out").innerHTML = `${N("<i>a</i>")} = ${N(num(state.a))}`;
    $("#co-alpha-out").innerHTML = `${N("α")} = ${N(num(state.alpha))}`;
    $("#co-beta-out").innerHTML = `${N("β")} = ${N(num(state.beta))}`;
    layout.setSummary(display.summary());
    draw();
    setRows(panel, rowsOf(state, display.mode, num, Lb));
    const D = clean(-4 * state.a * state.a * state.beta * state.beta);
    lesson.update({ ...state, D });
  }

  const p = (x) => state.a * ((x - state.alpha) ** 2 + state.beta ** 2);
  const zText = (s) => `${num(state.alpha)} ${s} ${num(state.beta)} i`;

  function draw() {
    const { a, alpha, beta } = state, mode = display.mode;
    gOver.replaceChildren();
    for (const P of [Pp, Pc]) P.clear();
    Pp.frame({ yr: YR, xName: "x", yName: "", num });
    Pc.frame({ yr: IM, xName: "Re", yName: "Im", num });
    // the name of p's y axis, with its formula (tick of a): a drawn (rule 11)
    const pn = [["p(", ""], ["x", "pl-var-fill"], [")", ""]];
    const f = !visible.a ? pn : mode === "names"
      ? [...pn, [" = ", ""], ["a", "pl-num-fill"], [" · [(", ""], ["x", "pl-var-fill"], [" − ", ""], ["α", "pl-num-fill"], [")² + ", ""], ["β", "pl-num-fill"], ["²]", ""]]
      : [...pn, [" = ", ""], [num(a), "pl-num-fill"], [" · [(", ""], ["x", "pl-var-fill"], [` ${alpha < 0 ? "+" : "−"} `, ""], [num(Math.abs(alpha)), "pl-num-fill"], [")² + ", ""], [num(beta), "pl-num-fill"], ["²]", ""]];
    mathLabel(Pp.back, Pp.X(0), Pp.box.y - 34, f, { anchor: "middle" });
    Pp.curve(p, "pl-curve");
    // the vertex (α ; a · β²) and the line Re = α down to the plane: the roots sit right under the vertex
    const vy = Pp.Y(Math.max(YR[0], Math.min(YR[1], a * beta * beta))), X = Pp.X(alpha);
    if (visible.alpha) {
      el("line", { class: "pl-guide", x1: X, x2: X, y1: vy, y2: Pc.box.y + Pc.box.h }, gOver);
      el("circle", { class: "pl-c-dot", cx: X, cy: vy, r: 6 }, gOver);
      const vName = [["(", ""], ["α", "pl-num-fill"], [" ; ", ""], ["a", "pl-num-fill"], [" · ", ""], ["β", "pl-num-fill"], ["²)", ""]];
      const vVal = [["(", ""], [num(alpha), "pl-num-fill"], [" ; ", ""], [num(clean(a * beta * beta)), "pl-num-fill"], [")", ""]];
      const right = alpha < 1.5;
      mathLabel(Pp.top, X + (right ? 14 : -14), vy + (a > 0 ? 26 : -26), mode === "names" ? vName : mode === "values" ? vVal : [...vName, [" = ", ""], ...vVal], { anchor: right ? "start" : "end" });
    }
    // β: the distance from the real axis to z₁ (and to z₂), drawn on that very segment (rule 23)
    if (visible.beta && beta > 0) {
      el("line", { class: "pl-bar pl-beta", x1: X, x2: X, y1: Pc.Y(0), y2: Pc.Y(beta) }, gOver);
      mathLabel(Pc.top, X - 14, (Pc.Y(0) + Pc.Y(beta)) / 2, [[display.tag("β", num(beta)), "pl-num-fill"]], { anchor: "end" });
    }
    // z₁ (pink) and z₂ (blue, dashed ring): mirror images about the real axis; one point (α) when β = 0
    h1.place(alpha, beta); h2.place(alpha, -beta);
    const zl = (k, s, y) => mathLabel(Pc.top, X + 18, Pc.Y(y) + (k === 2 ? 22 : -22), [[display.tag(`z_${k}`, zText(s)), "pl-num-fill"]], { cls: `pl-root-label pl-root-${k}` });
    zl(1, "+", beta);
    if (beta > 0) zl(2, "−", -beta);
  }

  lesson.go(lesson.index);
}

export default { create: createComplexScene };
