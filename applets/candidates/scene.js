// Scene "candidates": the rational root test. A polynomial with whole coefficients can only have rational roots of the form
// ± (divisor of a₀) / (divisor of aₙ): a short list of candidates, shown as buttons. Each one tried is tested with Horner's
// scheme (part "horner"): a root is divided out (what is left has one degree less, and its own, shorter, list of candidates),
// until p is a product of factors (x − r) and, maybe, a factor of degree 2 without real roots. The drawing: p, the candidates
// (ticks on the x axis), the roots found (pink dots) and the last candidate tried (p(r) as a bar, or 0).
import { el, autoScaleLabels } from "../../lib/svg.js";
import { definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { displayBox, setRows, equationPanel } from "../../lib/plot.js";
import { fromFactors, evalPoly, candidates, windowOf, PRESETS } from "../../shared/polynomials/model.js";
import { fracText, fracHTML } from "../../shared/polynomials/write.js";
import { curvePlot, polyChooser, mathLabel, colourKey } from "../../shared/polynomials/common.js";
import { rowsOf, testCandidate, isDone } from "./rows.js";

export function createCandidatesScene({ layout, scene, common, rich, num, ui, params, startStep, onStep }) {
  const Lb = { ...common, ...scene.labels };
  const state = { id: "half", poly: PRESETS.half, c: [], rest: [], found: [], tried: new Map(), last: null };
  let win = null;

  /* ---------- drawing ---------- */
  const { svg, P, gOver } = curvePlot(layout.stage, scene.ariaLabel);
  autoScaleLabels(svg);
  makeZoomable(svg, { stage: layout.stage, labels: ui });
  const panel = equationPanel(svg);
  panel.classList.add("pl-rows");

  /* ---------- display box ---------- */
  const display = displayBox({ layout, ui, params, onChange: () => update() });

  /* ---------- controls: the polynomial, the candidates (buttons), start again ---------- */
  const chooser = polyChooser({ id: "ca-poly", Lb, num, onChange: (p, id) => { state.poly = p; state.id = id; reset(); update(); } });
  const box = document.createElement("div");
  box.innerHTML = `<div class="pl-chips-title">${rich(Lb.candidatesTitle)}</div><div class="pl-chips" role="group" aria-label="${Lb.candidatesTitle.replace(/<[^>]+>/g, "")}"></div>
    <button type="button" class="btn pl-again">${Lb.again}</button>`;
  layout.controls.append(chooser.el, box);
  const chips = box.querySelector(".pl-chips");
  box.querySelector(".pl-again").addEventListener("click", () => { reset(); update(); });
  chips.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (!b || b.disabled) return;
    const v = +b.dataset.v, t = testCandidate(state.rest, state.found, v);
    state.last = { v, R: t.R };
    if (t.R === 0) { state.rest = t.rest; state.found = t.found; state.tried = new Map(); }
    else state.tried.set(b.dataset.v, t.R);
    update();
  });

  /* ---------- formulas ---------- */
  const key = document.createElement("div");
  key.innerHTML = colourKey(Lb);
  layout.formulas.append(key, definitionsBox(ui, Lb.defs, rich));

  function reset() {
    state.c = fromFactors(state.poly.a, state.poly.roots, state.poly.quad);
    state.rest = [...state.c]; state.found = []; state.tried = new Map(); state.last = null;
    win = windowOf(state.c, state.poly.roots);
    P.xr = [...win.xr];
    // the list of buttons keeps the height of the first (longest) list: nothing below it moves when it gets shorter (rule 4)
    chips.style.minHeight = "";
    renderChips();
    requestAnimationFrame(() => { chips.style.minHeight = `${chips.offsetHeight}px`; });
  }

  function renderChips() {
    const done = isDone(state.rest);
    chips.innerHTML = candidates(state.rest).map(({ v }) => {
      const k = String(v), R = state.tried.get(k);
      const cls = R === undefined ? "" : "is-not";
      return `<button type="button" class="pl-chip ${cls}" data-v="${k}" ${done || R !== undefined ? "disabled" : ""}>${R === undefined ? "" : "✗ "}${fracHTML(v, num)}</button>`;
    }).join("");
  }

  /* ---------- steps ---------- */
  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (s, i) => {
      onStep?.(i);
      const id = s.setup?.id;
      if (id) { state.id = id; state.poly = PRESETS[id]; chooser.set(id); }
      reset();
      update();
    },
  });

  function update() {
    renderChips();
    layout.setSummary(display.summary());
    draw();
    setRows(panel, rowsOf(state, display.mode, num, Lb));
    lesson.update({ found: state.found.length, done: isDone(state.rest), id: state.id });
  }

  function draw() {
    P.clear();
    gOver.replaceChildren();
    P.frame({ yr: win.yr, xName: "x", yName: "p(x)", num });
    P.curve((x) => evalPoly(state.c, x), "pl-curve");
    const Y0 = P.Y(0), inX = (v) => v >= P.xr[0] && v <= P.xr[1];
    // the candidates still to try: small ticks on the x axis; those tried and rejected: ✗
    for (const { v } of candidates(state.rest)) if (inX(v)) {
      if (state.tried.has(String(v))) el("text", { class: "pl-cross", x: P.X(v), y: Y0 + 6, "text-anchor": "middle" }, P.top).append("✗");
      else el("line", { class: "pl-cand", x1: P.X(v), x2: P.X(v), y1: Y0 - 9, y2: Y0 + 9 }, gOver);
    }
    // the roots found: pink dots, named x₁, x₂… in increasing order (as in the factored form; a double root: its two names
    // one under the other)
    const seen = new Map();
    [...state.found].sort((u, w) => u - w).forEach((v, i) => {
      if (!inX(v)) return;
      const k = seen.get(v) || 0;
      seen.set(v, k + 1);
      el("circle", { class: "pl-root-dot pl-root-1", cx: P.X(v), cy: Y0, r: 7 }, P.top);
      mathLabel(P.top, P.X(v), Y0 + 56 + k * 30, [[display.tag(`x_${i + 1}`, fracText(v, num)), "pl-num-fill"]], { anchor: "middle", cls: "pl-root-label" });
    });
    // the last candidate tried and rejected: p(r) as a bar (not 0)
    const last = state.last;
    if (last && last.R !== 0 && inX(last.v)) {
      const pv = evalPoly(state.c, last.v), y = P.Y(Math.max(win.yr[0], Math.min(win.yr[1], pv)));
      el("line", { class: "pl-bar pl-bar-R", x1: P.X(last.v), x2: P.X(last.v), y1: Y0, y2: y }, gOver);
      el("circle", { class: "pl-c-dot", cx: P.X(last.v), cy: y, r: 6 }, gOver);
      const right = last.v < (P.xr[0] + P.xr[1]) / 2;
      mathLabel(P.top, P.X(last.v) + (right ? 14 : -14), (Y0 + y) / 2, [["p(", ""], [fracText(last.v, num), "pl-num-fill"], [") ≠ 0", ""]], { anchor: right ? "start" : "end" });
    }
  }

  reset();
  lesson.go(lesson.index);
}

export default { create: createCandidatesScene };
