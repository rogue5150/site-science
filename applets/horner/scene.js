// Scene "horner": dividing p by (x − r) with Horner's scheme. p(x) = (x − r) · q(x) + R, and putting x = r gives R = p(r):
// the remainder is the height of the curve at r, so r is a root exactly when the division leaves nothing. The table fills the
// coefficients of q and R; the drawing shows p, the trial value r (pink, like a root), the bar R = p(r) and, dashed in pink,
// (x − r) · q(x) = p(x) − R: p moved down by R, always through (r ; 0). Degree 3 (presets with whole coefficients, or random).
import { el, autoScaleLabels } from "../../lib/svg.js";
import { sliderHTML, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { displayBox, setRows, equationPanel, handle } from "../../lib/plot.js";
import { fromFactors, evalPoly, horner, windowOf, PRESETS } from "../../shared/polynomials/model.js";
import { V, N } from "../../shared/polynomials/write.js";
import { curvePlot, polyChooser, mathLabel, colourKey } from "../../shared/polynomials/common.js";
import { hornerTable, rowsOf } from "./rows.js";

export function createHornerScene({ layout, scene, common, rich, num, ui, params, startStep, onStep }) {
  const Lb = { ...common, ...scene.labels };
  const state = { id: "half", poly: PRESETS.half, r: 1, shifted: "on" };
  const visible = { r: true };
  let c = [], win = null;

  /* ---------- drawing ---------- */
  const { svg, P, gOver, gH } = curvePlot(layout.stage, scene.ariaLabel);
  autoScaleLabels(svg);
  const snap = (v) => Math.max(win.xr[0], Math.min(win.xr[1], Math.round(v * 2) / 2));
  const hr = handle(gH, P, "pl-root-1", (x) => { state.r = snap(x); update(); });
  makeZoomable(svg, { stage: layout.stage, labels: ui });
  const panel = equationPanel(svg);
  panel.classList.add("pl-rows");

  /* ---------- display box: labels, and the moved curve (x − r) · q(x) ---------- */
  const display = displayBox({ layout, ui, params, onChange: () => update() });
  // an independent switch: a tick (rule 32)
  const shiftRow = document.createElement("div");
  shiftRow.className = "control-row";
  shiftRow.innerHTML = `<label class="control-name"><input type="checkbox" id="ho-shift" checked><span>${Lb.shifted}</span></label>`;
  shiftRow.querySelector("input").addEventListener("change", (e) => { state.shifted = e.target.checked ? "on" : "off"; update(); });
  layout.presentation.append(shiftRow);

  /* ---------- controls: the polynomial, the trial value r ---------- */
  const chooser = polyChooser({ id: "ho-poly", Lb, num, onChange: (p, id) => { state.poly = p; state.id = id; setPoly(); update(); } });
  const box = document.createElement("div");
  box.innerHTML = sliderHTML({ id: "ho-r", text: Lb.sliders.r, min: -4, max: 4, step: 0.5, show: ui.showOnDrawing });
  layout.controls.append(chooser.el, box);
  const $ = (s) => box.querySelector(s);
  $("#ho-r").addEventListener("input", (e) => { state.r = +e.target.value; update(); });
  $("#ho-r-show").addEventListener("change", (e) => { visible.r = e.target.checked; update(); });

  /* ---------- formulas ---------- */
  const key = document.createElement("div");
  key.innerHTML = colourKey(Lb);
  layout.formulas.append(key, definitionsBox(ui, Lb.defs, rich));

  function setPoly() {
    c = fromFactors(state.poly.a, state.poly.roots, state.poly.quad);
    win = windowOf(c, state.poly.roots);
    P.xr = [...win.xr];
    Object.assign($("#ho-r"), { min: win.xr[0], max: win.xr[1] });
    state.r = Math.max(win.xr[0], Math.min(win.xr[1], state.r));
  }

  /* ---------- steps ---------- */
  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (s, i) => {
      onStep?.(i);
      const st = s.setup || {};
      if (st.id) { state.id = st.id; state.poly = PRESETS[st.id]; chooser.set(st.id); }
      setPoly();
      if (st.r !== undefined) state.r = st.r;
      update();
    },
  });

  function update() {
    const h = horner(c, state.r);
    $("#ho-r").value = state.r;
    $("#ho-r-out").innerHTML = `${N("<i>r</i>")} = ${N(num(state.r))}`;
    layout.setSummary(display.summary());
    draw(h);
    setRows(panel, [hornerTable(c, state.r, display.mode, num), ...rowsOf({ c, r: state.r }, display.mode, num, Lb)]);
    lesson.update({ r: state.r, R: h.R, id: state.id });
  }

  function draw(h) {
    P.clear();
    gOver.replaceChildren();
    P.frame({ yr: win.yr, xName: "x", yName: "p(x)", num });
    P.curve((x) => evalPoly(c, x), "pl-curve");
    // (x − r) · q(x) = p(x) − R: the same curve moved down by R; it always goes through (r ; 0)
    if (state.shifted === "on" && h.R !== 0) P.curve((x) => evalPoly(c, x) - h.R, "pl-curve pl-shifted");
    hr.style.display = visible.r ? "" : "none";
    hr.place(state.r, 0);
    if (!visible.r) return;
    const X = P.X(state.r), Y0 = P.Y(0), clampY = (v) => P.Y(Math.max(win.yr[0], Math.min(win.yr[1], v)));
    const right = state.r < (win.xr[0] + win.xr[1]) / 2;
    mathLabel(P.top, X, Y0 + 56, [[display.tag("r", num(state.r)), "pl-num-fill"]], { anchor: "middle", cls: "pl-root-label pl-root-1" });
    const name = [["R = p(", ""], ["r", "pl-num-fill"], [")", ""]], val = [[num(h.R), "pl-num-fill"]];
    if (h.R === 0) {
      mathLabel(P.top, X + 16, Y0 - 24, [...name, [" = ", ""], ["0", "pl-num-fill"]], { cls: "pl-zero" });
      return;
    }
    el("line", { class: "pl-bar pl-bar-R", x1: X, x2: X, y1: Y0, y2: clampY(h.R) }, gOver);
    el("circle", { class: "pl-c-dot", cx: X, cy: clampY(h.R), r: 6 }, gOver);
    const parts = display.mode === "names" ? name : display.mode === "values" ? val : [...name, [" = ", ""], ...val];
    mathLabel(P.top, X + (right ? 14 : -14), (Y0 + clampY(h.R)) / 2, parts, { anchor: right ? "start" : "end" });
  }

  setPoly();
  lesson.go(lesson.index);
}

export default { create: createHornerScene };
