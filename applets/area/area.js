// Scene "area": the area under a curve between a and b, approached by n rectangles (left, right, middle)
// or trapezoids; the sum S_n gets closer to the integral I = ∫_a^b f(x) dx as n grows. Signed area:
// above the x axis counts +, below counts −.
import { el, label, arrow, autoScaleLabels } from "../../lib/svg.js";
import { segmented, selectRow } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { TYPED_DEFAULT, lowest, funcOf, riemann, areaState, DX_LIST, nOf, METHODS, FREE_Y, X_MIN, X_MAX } from "../../shared/integration/model.js";
import { makePlot, rangeOf, handle, freeHandles, sliderHTML, functionChooser, definitions, displayBox, rows, setRows, sumSym, exprOf, equationPanel, player } from "../../shared/integration/common.js";

const W = 1000, H = 560;

export function createAreaScene({ layout, scene, rich, names, num, ui, params, startStep, onStep }) {
  const Lb = scene.labels;
  // the heights in the colour of f, the widths in the colour of Δx: the same in the drawing and in the formulas
  const Hc = (t) => `<span class="c-func">${t}</span>`, Wd = (t) => `<span class="c-dx">${t}</span>`;
  const lim = `<span class="in-lim"><span>lim</span><span class="in-lim-sub">n → ∞</span><span class="in-lim-sub">${Wd("Δx")} → 0</span></span>`;
  // t: where the sum has got to, from a (0) to b (1): the rectangles are added one by one as x moves along [a, b]
  // dx: the width chosen (the slider); n = (b − a) / dx rounded, recomputed in update()
  const state = { fn: "line", expr: TYPED_DEFAULT, a: 0, b: 4, dx: 1, n: 4, method: "left", pts: [...FREE_Y], t: 1, strokes: "current" };

  /* ---------- drawing ---------- */
  const svg = el("svg", { class: "in-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  const P = makePlot(svg, { x: 80, y: 50, w: 860, h: 450 });
  const gH = el("g", {}, svg);                          // handles, on top of everything
  const clampY = (py) => Math.max(P.box.y + 14, Math.min(P.box.y + P.box.h - 14, py));
  makeZoomable(svg, { stage: layout.stage, labels: ui });
  const eq = equationPanel(svg);
  // dragged on the drawing: 0,1 by 0,1; typed (rule 31): kept as typed (1,37)
  const clampAB = (v) => Math.max(X_MIN, Math.min(X_MAX, v)), r1 = (x) => Math.round(x * 10) / 10;
  // Δx is oriented: Δx > 0 goes right (a < b), Δx < 0 goes left (a > b); the bounds keep that order
  const sg = () => Math.sign(state.dx) || 1;
  const setA = (v) => { v = clampAB(v); state.a = sg() > 0 ? Math.min(v, state.b - 0.1) : Math.max(v, state.b + 0.1); };
  const setB = (v) => { v = clampAB(v); state.b = sg() > 0 ? Math.max(v, state.a + 0.1) : Math.min(v, state.a - 0.1); };
  const hA = handle(gH, P, "c-guide in-bound", (x) => { setA(r1(x)); update(); });
  const hB = handle(gH, P, "c-guide in-bound", (x) => { setB(r1(x)); update(); });
  const hFree = freeHandles(gH, P, state, () => update());
  // the current position x of the sum: a handle on the curve, dragged along it
  const hX = handle(gH, P, "c-area in-x", (x) => { play.stop(); state.t = Math.max(0, Math.min(1, (x - state.a) / (state.b - state.a))); update(); });

  /* ---------- display box ---------- */
  const display = displayBox({ layout, ui, params, onChange: () => update() });
  // the wide strokes of heights and widths: on the rectangle being added (default) or on every rectangle added
  const strokesCtl = segmented({ label: Lb.strokes, value: "current",
    options: [{ value: "current", text: Lb.strokesCurrent }, { value: "all", text: Lb.strokesAll }],
    onChange: (val) => { state.strokes = val; update(); } });
  layout.presentation.insertBefore(strokesCtl.el, layout.presentation.children[1] || null);

  /* ---------- controls ---------- */
  const fnCtl = functionChooser({ id: "ar-fn", Lb, onChange: (v) => { state.fn = v; update(); }, onExpr: (t) => { state.expr = t; update(); } });
  const box = document.createElement("div");
  box.innerHTML = sliderHTML("ar-a", names(Lb.sliders.a), X_MIN, X_MAX, 0.1) + sliderHTML("ar-b", names(Lb.sliders.b), X_MIN, X_MAX, 0.1)
    + sliderHTML("ar-dx", names(Lb.sliders.dx), 0, DX_LIST.length - 1, 1) + sliderHTML("ar-t", names(Lb.sliders.t), 0, 1, 0.005);
  // ▶: x runs from a to b, the rectangles are added one by one (about 4 s, a bit longer with many rectangles)
  const play = player({ play: Lb.play, pause: Lb.pause, ms: () => (state.n > 20 ? 6000 : 4000), from: () => state.t,
    onFrame: (t) => { state.t = t; update(); } });
  const playRow = document.createElement("div");
  playRow.className = "in-play-row";
  playRow.append(play.el);
  layout.controls.append(fnCtl.el, box, playRow);
  const q$ = (s) => layout.controls.querySelector(s);

  // typing a value (rule 31): x is typed as a position (not the fraction t of the slider), Δx is the nearest allowed width
  const nearestIdx = (list, v) => list.reduce((best, d, i) => (Math.abs(d - v) < Math.abs(list[best] - v) ? i : best), 0);
  Object.assign(q$("#ar-t"), { toDisplay: (t) => state.a + t * (state.b - state.a), fromDisplay: (x) => (x - state.a) / ((state.b - state.a) || 1) });
  Object.assign(q$("#ar-dx"), { toDisplay: (i) => DX_LIST[Math.round(i)], fromDisplay: (d) => nearestIdx(DX_LIST, d) });
  q$("#ar-dx").dataset.typed = "nearest";   // Δx = (b − a) / n, n whole: a typed Δx goes to the nearest possible one
  q$("#ar-t").addEventListener("input", (e) => { play.stop(); state.t = +e.target.value; update(); });
  q$("#ar-a").addEventListener("input", (e) => { setA(+e.target.value); update(); });
  q$("#ar-b").addEventListener("input", (e) => { setB(+e.target.value); update(); });
  // a Δx of the other sign turns the interval round: a and b swap places (∫_a^b = −∫_b^a)
  q$("#ar-dx").addEventListener("input", (e) => {
    const d = DX_LIST[+e.target.value];
    if (Math.sign(d) !== sg()) [state.a, state.b] = [state.b, state.a];
    state.dx = d; update();
  });

  /* ---------- formulas: the method first (rule 15), the definitions, then the calculation ---------- */
  // the method: a drop-down in the controls (owner: 4 buttons did not fit beside the label)
  const methodCtl = selectRow({ id: "ar-method", label: Lb.method, options: METHODS.map((m) => ({ value: m, text: Lb.methods[m] })), value: state.method,
    onChange: (v) => { state.method = v; update(); } });
  const defs = definitions(ui, Lb.defs, { names, rich });
  const out = document.createElement("div");
  out.className = "formula-block";
  layout.formulas.append(defs, out);
  // no setting in the formulas box (owner): the method sits with the controls, under the function
  methodCtl.el.classList.add("in-choice");
  layout.controls.insertBefore(methodCtl.el, box);

  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (step, i) => {
      onStep?.(i);
      const s = step.setup || {};
      play.stop();
      Object.assign(state, { pts: [...FREE_Y], t: 1 }, s);
      update();
    },
  });

  /* ---------- update ---------- */
  const v = (x, d = 2) => num(x, d);
  const vu = (x, d = 2) => num(x, d);   // no [ø] in this applet (owner's choice)
  function update() {
    const fn = funcOf(state.fn, state.pts, state.expr);
    // ln: the bounds stay where it exists
    const lo = lowest(fn), r1 = (x) => Math.round(x * 10) / 10;
    if (sg() > 0) { state.a = Math.max(state.a, lo); state.b = Math.max(state.b, r1(state.a + 0.1)); }
    else { state.b = Math.max(state.b, lo); state.a = Math.max(state.a, r1(state.b + 0.1)); }
    state.n = nOf(state.a, state.b, state.dx);
    const st = areaState(state);
    fnCtl.set(state.fn, fn.expr ? names(fn.expr(num)) : names(Lb.freeExpr), state.expr);
    methodCtl.set(state.method);
    q$("#ar-a").value = state.a; q$("#ar-a-out").innerHTML = names(`a = ${vu(state.a, 1)}`);
    q$("#ar-b").value = state.b; q$("#ar-b-out").innerHTML = names(`b = ${vu(state.b, 1)}`);
    q$("#ar-dx").value = DX_LIST.indexOf(state.dx); q$("#ar-dx-out").innerHTML = `${Wd("Δx")} = ${v((state.b - state.a) / state.n, 3)}`;   // n is in the readout of x (k / n) and in the formulas
    const sw = sweep(fn);
    q$("#ar-t").value = state.t; q$("#ar-t-out").innerHTML = names(`x = ${vu(sw.X, 2)} (${sw.k} / ${state.n})`);
    layout.setSummary(`${display.summary()} ; ${Lb.strokes} : ${state.strokes === "all" ? Lb.strokesAll : Lb.strokesCurrent}`);
    draw(fn, sw);
    formulas(st);
    equation(st, sw);
    lesson.update(st);
  }

  // where the sum has got to: x, the rectangles already added (those that end before x), the one being added, their sum
  function sweep(fn) {
    const r = riemann(fn, state.a, state.b, state.n, state.method), X = state.a + state.t * (state.b - state.a);
    const k = r.strips.filter((s) => (s.x1 - X) * sg() <= 1e-9).length;
    return { r, X, k, sum: r.strips.slice(0, k).reduce((t, s) => t + ((s.h0 + s.h1) / 2) * r.dx, 0) };
  }

  function draw(fn, sw) {
    P.clear();
    P.frame({ yr: rangeOf(fn.f, { min: -1, max: 2, lo: lowest(fn) }), xName: "x", yName: "f(x)", num });
    const { a, b, n, method } = state, { r, X, k } = sw, tag = display.tag;
    // the exact area from a to x (light), then the strips: added (filled), being added (the yellow of the piece), still to come (outline)
    P.area(fn.f, Math.min(a, X), Math.max(a, X), "in-exact", sg());
    r.strips.forEach((s, i) => {
      const mean = (s.h0 + s.h1) / 2;
      const cls = i < k ? `in-strip ${mean * sg() >= 0 ? "in-area-pos" : "in-area-neg"}` : i === k ? "in-strip in-strip-now" : "in-strip-todo";
      el("polygon", { class: cls, points: [[s.x0, 0], [s.x0, s.h0], [s.x1, s.h1], [s.x1, 0]].map(([x, y]) => `${P.X(x)},${P.Y(y)}`).join(" ") }, P.g);
    });
    P.curve(fn.f, "in-curve c-func");
    // what the sum multiplies: the HEIGHTS f(x_i) (colour of f) and the WIDTHS Δx (colour of Δx), with wide strokes: by default
    // on the rectangle being added only (the last one once all are added); display choice "all": on every rectangle added
    const c = Math.min(k, n - 1), y0 = P.Y(0), room = Math.abs(P.X(b) - P.X(a)) / n >= 8;
    r.strips.forEach((s, i) => {
      if (state.strokes === "all" ? i > k || (!room && i !== c) : i !== c) return;
      const l = Math.min(P.X(s.x0), P.X(s.x1)), rr = Math.max(P.X(s.x0), P.X(s.x1));
      const gap = state.strokes === "all" ? Math.min(5, (rr - l) * 0.18) : 0;   // "all": a gap, so each width is its own segment
      el("line", { class: "in-width", x1: l + gap, x2: rr - gap, y1: y0, y2: y0 }, P.top);
      const hs = method === "trap" ? [[s.x0, s.h0], [s.x1, s.h1]] : [[s.xs[0], s.h0]];
      for (const [x, h] of hs) el("line", { class: "in-height", x1: P.X(x), x2: P.X(x), y1: y0, y2: P.Y(h) }, P.top);
    });
    // where f is read on each strip: a small dot on the curve (only while the strips are wide enough to see it)
    if (Math.abs(P.X(b) - P.X(a)) > n * 14) for (const s of r.strips.slice(0, k + 1)) for (const x of s.xs) el("circle", { class: "c-func solid", cx: P.X(x), cy: P.Y(fn.f(x)), r: 3.5 }, P.top);
    if (Math.abs(X - a) > 1e-9) P.signs(fn.f, Math.min(a, X), Math.max(a, X), sg());
    // the current point (x ; f(x)): its coordinates beside it, dotted lines to both axes, x written on the x axis and f(x) on the y axis
    const fX = fn.f(X), pyX = P.Y(Math.max(P.yr[0], Math.min(P.yr[1], fX))), px0 = P.X(0);
    el("line", { class: "line-thin c-area dotted", x1: P.X(X), x2: P.X(X), y1: y0, y2: pyX }, P.top);
    el("line", { class: "line-thin c-area dotted", x1: P.X(X), x2: px0, y1: pyX, y2: pyX }, P.top);
    label(P.top, "c-area").update(P.X(X), y0 + (fX < 0 ? -26 : 58), tag("x", v(X, 2)));
    const yl = label(P.top, "c-area").update(px0 + (X >= 0 ? -10 : 10), pyX, tag("f(x)", v(fX, 2)));
    yl.querySelector("text").setAttribute("text-anchor", X >= 0 ? "end" : "start");
    const cl = label(P.top, "c-area").update(P.X(X) + 14, clampY(pyX - 20), "(x ; f(x))");
    cl.querySelector("text").setAttribute("text-anchor", "start");
    hX.place(X, Math.max(P.yr[0], Math.min(P.yr[1], fn.f(X))));
    // the bounds a and b: dashed up to the curve, their names under the axis
    for (const [x, name] of [[a, "a"], [b, "b"]]) {
      el("line", { class: "line-thin c-guide dashed", x1: P.X(x), x2: P.X(x), y1: P.Y(0), y2: P.Y(fn.f(x)) }, P.top);
      label(P.top, "c-guide").update(P.X(x), P.Y(0) + (fn.f(x) < 0 ? -26 : 58), tag(name, vu(x, 1)));
    }
    hA.place(a, 0); hB.place(b, 0);
    // the current rectangle: its width Δx and its height f(x_i), when it is wide enough to carry them
    const s0 = r.strips[c], wpx = Math.abs(P.X(s0.x1) - P.X(s0.x0));
    if (wpx > 34) {
      const low = Math.min(s0.h0, s0.h1), yd = low < 0 ? Math.min(P.Y(low) + 24, P.box.y + P.box.h - 20) : P.Y(0) + 88;   // under the strip when it hangs below the axis
      // Δx is oriented: an arrow from x_i to x_i + Δx (to the left when Δx < 0), a tick where it starts
      el("line", { class: "line-thin c-dx", x1: P.X(s0.x0), x2: P.X(s0.x0), y1: yd - 7, y2: yd + 7 }, P.top);
      arrow(P.top, "c-dx thin in-dx-arrow", { head: 12, width: 10 }).update(P.X(s0.x0), yd, P.X(s0.x1), yd);
      label(P.top, "small c-dx").update((P.X(s0.x0) + P.X(s0.x1)) / 2, yd + 20, tag("Δx", v(r.dx, 2)));
      const xh = method === "trap" ? s0.x0 : s0.xs[0], hh = s0.h0;
      if (Math.abs(P.Y(hh) - y0) > 30) {
        const t = label(P.top, "small c-func in-nohalo").update(P.X(xh) + 8, (P.Y(hh) + y0) / 2, tag(`f(x_${c + 1})`, v(hh, 2)));
        t.querySelector("text").setAttribute("text-anchor", "start");
      }
    }
    // the name of f at the right end of the curve, inside the plot
    const xl = X_MAX - 0.4;
    label(P.top, "c-func").update(P.X(xl), clampY(P.Y(fn.f(xl)) - 22), "f");
    hFree.forEach((h, i) => { h.style.display = state.fn === "free" ? "" : "none"; h.place([0, 2, 4, 6][i], state.pts[i]); });
  }

  // the big formula under the drawing: the limit of the Riemann sum is the integral; then where the sum has got to
  function equation(st, sw) {
    const fn = funcOf(state.fn, state.pts, state.expr), sigma = sumSym("n", "i = 1");
    setRows(eq, [
      `I = ${lim} ${sigma} ${Hc(names("f(x_i)"))} · ${Wd("Δx")} = ∫<sub>a</sub><sup>b</sup> ${Hc("f(x)")} ${Wd("dx")}`,
      // the same with the values of a, b and f, on two lines (a long f stays readable on a phone)
      `I = ${lim} ${sigma} ${Hc(exprOf(fn, num, "x<sub>i</sub>", state.pts))} · ${Wd("Δx")}`,
      `I = ∫<sub>${v(st.a, 1)}</sub><sup>${v(st.b, 1)}</sup> ${Hc(exprOf(fn, num, "x", state.pts))} ${Wd("dx")}`,
      `${sumSym(String(sw.k), "i = 1")} ${Hc(names("f(x_i)"))} · ${Wd("Δx")} = <b>${v(sw.sum, 3)}</b>`,
      `I = <b>${v(st.I, 3)}</b>`,
    ]);
  }

  function formulas(st) {
    const sum = st.S / st.dx, n = st.n;
    const sigma = sumSym("n", "i = 1");
    const heights = state.method === "trap" ? Hc(names("(f(x_i) + f(x_{i+1})) / 2")) : Hc(names("f(x_i)"));
    setRows(out, [
      `${Wd("Δx")} = (b − a) / n = (${v(st.b, 1)} − ${v(st.a, 1)}) / ${n} = ${Wd(v(st.dx, 3))}`,
      `${names(`S_${n}`)} = ${sigma} ${heights} · ${Wd("Δx")}`,
      `${names(`S_${n}`)} = ${Hc(v(sum, 3))} · ${Wd(v(st.dx, 3))} = <b>${vu(st.S, 3)}</b>`,
      `<span class="in-lim-row">I = ${lim} ${sigma} ${Hc(names("f(x_i)"))} · ${Wd("Δx")}</span>`,
      `I = ∫<sub>a</sub><sup>b</sup> ${Hc("f(x)")} ${Wd("dx")} = F(b) − F(a)`,
      `I = <b>${vu(st.I, 3)}</b>`,
      names(`${Lb.gap} : S_${n} − I = ${v(st.err, 3)}`),
      names(`A_{+} = ${v(st.above, 3)} ; A_{−} = ${v(st.below, 3)} ; I = ${sg() > 0 ? "A_{+} − A_{−}" : "−(A_{+} − A_{−})"}`),
    ]);
  }

  lesson.go(lesson.index);
  return { svg };
}
