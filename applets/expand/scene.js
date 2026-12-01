// Scene "expand": why a · (x − x₁) · (x − x₂) and a · x² + b · x + c are the SAME polynomial.
// The factored form is written first, each of its elements in a ring of its own colour (a violet, x green, x₁ pink,
// x₂ blue); the expansion is shown row by row (one more per step) and every term keeps the rings of the elements it comes
// from, so the student sees where each one goes and how they recombine into b and c. Numbers are orange, the variable x
// green (topic colour code, shared/polynomials). The drawing: the curve of p and its roots; from the step "b and c", the
// expanded form drawn dashed on top of it (the same curve) and c on the y axis; last step: a value of x, both forms give
// the same p(x).
import { el, autoScaleLabels } from "../../lib/svg.js";
import { sliderHTML, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { V, N } from "../../shared/polynomials/write.js";
import { linesOf } from "./lines.js";
import { displayBox, equationPanel, handle } from "../../lib/plot.js";
import { coeffs, factored, expanded, clean, X_MIN, X_MAX } from "../../shared/polynomials/model.js";
import { polyPlot, setRoot, mathLabel, paramSliders, wireParams, colourKey, Y_RANGE } from "../../shared/polynomials/common.js";

// the example (owner, 2026-11-28): |a|, |b|, |c|, |x₁|, |x₂|, |x₁ + x₂|, |x₁ · x₂| all different whole numbers (4, 12, 40, 2,
// 5, 3, 10), one root negative and one positive: the smallest such example (a = ±1 gives |b| = |x₁ + x₂|; a root ±1 gives
// |x₁ · x₂| = the other root). c = −40 is off the plot (the algebra matters here, the plot is optional).
const START = { a: 4, x1: -2, x2: 5, x: 2 };

export function createExpandScene({ layout, scene, common, rich, names, num, ui, params, startStep, onStep }) {
  const Lb = { ...common, ...scene.labels };
  const state = { ...START };
  const visible = { a: true, x1: true, x2: true, x: true };
  let step = {};

  /* ---------- drawing ---------- */
  const plot = polyPlot(layout.stage, { aria: scene.ariaLabel, legendRoom: false, onRoot: (k, v) => { setRoot(state, k, v); update(); } });
  const { P, svg } = plot;
  svg.classList.add("pl-track");               // the roots in the colours that track −x₁ and −x₂ in the two lines
  // the value of x: a green dot dragged along the x axis (last step), snapped to 0,5
  const hx = handle(plot.gH, P, "pl-x-handle", (x) => { if (!step.evaluate) return; state.x = Math.max(X_MIN, Math.min(X_MAX, Math.round(x * 2) / 2)); update(); });
  autoScaleLabels(svg);
  makeZoomable(svg, { stage: layout.stage, labels: ui });

  /* ---------- display box: labels (names / values / both), grid ---------- */
  const display = displayBox({ layout, ui, params, onChange: () => update() });

  /* ---------- controls ---------- */
  const box = document.createElement("div");
  box.innerHTML = paramSliders(ui, Lb, "ex")
    + sliderHTML({ id: "ex-x", text: Lb.sliders.x, min: X_MIN, max: X_MAX, step: 0.5, show: ui.showOnDrawing });
  layout.controls.append(box);
  const $ = (s) => box.querySelector(s);
  const refreshParams = wireParams(box, "ex", state, visible, num, () => update());
  $("#ex-x").addEventListener("input", (e) => { state.x = +e.target.value; update(); });
  $("#ex-x-show").addEventListener("change", (e) => { visible.x = e.target.checked; update(); });

  /* ---------- the two lines under the drawing (letters, values): factored = distribution = expanded ---------- */
  const panel = equationPanel(svg);
  panel.classList.add("pl-lines");
  panel.innerHTML = [0, 1].map(() => '<div class="pl-line"><div class="pl-line-in"><span class="pl-line-text"></span><svg class="pl-arrows" aria-hidden="true"></svg></div></div>').join("");
  const lineEls = [...panel.querySelectorAll(".pl-line")];
  // refit only when the WIDTH changes (a scrollbar appearing changes the height: refitting then would loop forever)
  let fitWidth = 0;
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { if (panel.clientWidth !== fitWidth) { fitWidth = panel.clientWidth; fitLines(); } }).observe(panel);

  /* ---------- formulas: the colour key and the definitions ---------- */
  const key = document.createElement("div");
  key.innerHTML = colourKey(Lb);
  layout.formulas.append(key, definitionsBox(ui, Lb.defs, rich));

  /* ---------- steps ---------- */
  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (s, i) => { onStep?.(i); step = s.show || {}; Object.assign(state, s.setup || {}); update(); },
  });

  function update() {
    const { b, c } = coeffs(state);
    refreshParams();
    $("#ex-x").value = state.x;
    $("#ex-x").disabled = !step.evaluate;                 // the value of x is used in the last step only (greyed before)
    $("#ex-x-out").innerHTML = `${V()} = ${N(num(state.x))}`;
    layout.setSummary(display.summary());
    draw(b, c);
    const { letters, values } = linesOf(state, num);
    // five columns: p(x) | = | factored | = | the next steps, one per row; every "=" of a column aligned (owner, 2026-11-26/28).
    // The values block: p(x) = 4 · (x + 2) · (x − 5), then the roots as they are, (x − (−2)), on the row of the arrows, and on.
    const grid = (B) => {
      const rest = [B.gathered, B.distributed, B.grouped, B.expanded].map((e) => `<span class="pl-eq4">=</span><span>${e}</span>`).join("");
      const head = B.simple
        ? `<span>${B.p}</span><span>=</span><span>${B.simple}</span><span class="pl-eq2c">=</span><span class="pl-fact">${B.factored}</span>`
        : `<span>${B.p}</span><span>=</span><span class="pl-fact">${B.factored}</span>`;
      return `${head}<span>=</span><span>${B.products}</span>${rest}`;
    };
    lineEls.forEach((l, i) => { l.hidden = !visible.a; l.querySelector(".pl-line-text").innerHTML = grid(i ? values : letters); });
    fitLines();
    lesson.update({ ...state, b: clean(b), c: clean(c), pf: clean(factored(state, state.x)), pe: clean(expanded(state, state.x)) });
  }

  function draw(b, c) {
    P.clear();
    P.frame({ yr: Y_RANGE, xName: "x", yName: "p(x)", num });
    plot.gOver.replaceChildren();
    P.curve((x) => factored(state, x), "pl-curve");
    const coef = step.coefficients || step.evaluate;
    // the expanded form, dashed, exactly on top of the factored one: the same curve
    if (coef) P.curve((x) => expanded(state, x), "pl-curve pl-dashed pl-over");
    plot.drawRoots(state, visible, display.tag, num);
    if (coef && Math.abs(c) <= Y_RANGE[1]) {
      // c = p(0): where the curve cuts the y axis
      el("circle", { class: "pl-c-dot", cx: P.X(0), cy: P.Y(c), r: 6 }, P.top);
      mathLabel(P.top, P.X(0) + 14, P.Y(c) - 18, [[display.tag("c", num(clean(c))), "pl-num-fill"]], { cls: "pl-root-label" });
    }
    hx.style.display = step.evaluate && visible.x ? "" : "none";
    hx.place(state.x, 0);
    if (step.evaluate && visible.x) {
      // the value of x and p(x) above it (on the curve): the same number from both forms
      const y = factored(state, state.x), py = P.Y(Math.max(Y_RANGE[0], Math.min(Y_RANGE[1], y)));
      el("line", { class: "pl-guide", x1: P.X(state.x), x2: P.X(state.x), y1: P.Y(0), y2: py }, plot.gOver);
      el("circle", { class: "pl-x-dot", cx: P.X(state.x), cy: py, r: 6 }, plot.gOver);
      const right = state.x < 3;
      mathLabel(P.top, P.X(state.x) + (right ? 14 : -14), py + (y >= 0 ? -20 : 20),
        [["p(", ""], [num(state.x), "pl-num-fill"], [") = ", ""], [num(clean(y)), "pl-num-fill"]], { anchor: right ? "start" : "end" });
    }
  }

  /**
   * Each line on ONE line (owner): drawn at its normal size, the arrows of the distribution drawn on it, then squeezed
   * sideways only (scaleX: the letters keep their height, so they stay legible) when it is wider than the drawing.
   */
  function fitLines() {
    // sideways: each line its own squeeze kx; upwards: ONE stretch sy for both, from the letters line (its length does not
    // depend on the values, so the height never changes when a slider moves: rule 4)
    const inners = lineEls.map((l) => l.querySelector(".pl-line-in"));
    inners.forEach((inner) => { inner.style.transform = ""; drawArrows(inner); });
    const kOf = (i) => Math.min(1, (lineEls[i].clientWidth - 2) / (inners[i].scrollWidth || 1));
    // a phone (two rows per block): the normal font size, never squeezed (owner, 2026-11-26); a row wider than the screen
    // scrolls sideways inside its box (CSS overflow-x), nothing is cut
    if (matchMedia("(max-width: 600px)").matches) {
      inners.forEach((inner, i) => { inner.style.transform = ""; lineEls[i].style.height = ""; });
      return;
    }
    const k0 = kOf(0), sy = k0 < 1 ? Math.min(1.7, 1 / Math.sqrt(k0)) : 1;
    inners.forEach((inner, i) => {
      const kx = kOf(i);
      inner.style.transform = kx < 1 || sy > 1 ? `scale(${kx.toFixed(4)}, ${sy.toFixed(3)})` : "";
      lineEls[i].style.height = sy > 1 ? `${Math.ceil(inner.offsetHeight * sy)}px` : "";
    });
  }

  // the four arrows: x of the first bracket (above the line) and −x₁ (under it) to each term of the second bracket,
  // in the colour of the element that multiplies
  function drawArrows(inner) {
    const arrows = inner.querySelector(".pl-arrows"), box = inner.getBoundingClientRect();
    const r = (id) => { const e = inner.querySelector(`[data-arrow="${id}"] .pl-t`); return e && e.getBoundingClientRect(); };
    arrows.setAttribute("width", inner.scrollWidth);
    arrows.setAttribute("height", inner.offsetHeight);
    arrows.replaceChildren();
    const pad = parseFloat(getComputedStyle(inner).paddingTop) || 16;
    for (const [from, to, cls, up] of [["f1", "s1", "x", true], ["f1", "s2", "x", true], ["f2", "s1", "m1", false], ["f2", "s2", "m1", false]]) {
      const A = r(from), B = r(to);
      if (!A || !B) continue;
      const x1 = A.left + A.width / 2 - box.left, x2 = B.left + B.width / 2 - box.left;
      const y = up ? A.top - box.top - 1 : A.bottom - box.top + 1, yB = up ? B.top - box.top - 1 : B.bottom - box.top + 1;
      // the farther target gets the higher arc, so the two arrows from one term never cross
      const h = Math.min(pad - 3, 6 + (x2 - x1) * 0.12) * (up ? -1 : 1);
      const cx = (x1 + x2) / 2, cy = Math.min(y, yB) + (up ? h : 0) + (up ? 0 : Math.max(y, yB) - Math.min(y, yB) + h);
      el("path", { class: `pl-arrow pl-ta-${cls}`, d: `M${x1},${y} Q${cx},${cy} ${x2},${yB}` }, arrows);
      // the head, along the end of the curve (from the control point to the target)
      const ang = Math.atan2(yB - cy, x2 - cx), s = 6;
      const pts = [[x2, yB], [x2 - s * Math.cos(ang - 0.45), yB - s * Math.sin(ang - 0.45)], [x2 - s * Math.cos(ang + 0.45), yB - s * Math.sin(ang + 0.45)]];
      el("polygon", { class: `pl-arrow-head pl-ta-${cls}`, points: pts.map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ") }, arrows);
    }
  }

  lesson.go(lesson.index);
}

export default { create: createExpandScene };
