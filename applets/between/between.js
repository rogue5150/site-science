// Scene "between": the integral between two curves f and g on [a, b].
//   signed: I = ∫_a^b (f(x) − g(x)) dx: where g is above f, the strips count negative;
//   area:   A = ∫_a^b |f(x) − g(x)| dx, always computed as ∫ (top − bottom) dx on each piece between two crossings.
// The calculation (signed / area) is the method menu at the top of the formulas box (rule 15); the drawing follows it.
// Strips of width Δx between the curves, added one by one along [a, b] (position x, ▶), like the area scene.
import { el, label, arrow, autoScaleLabels } from "../../lib/svg.js";
import { segmented } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { TYPED_DEFAULT, lowest, funcOf, betweenState, FREE_Y, FREE_X, X_MIN, X_MAX } from "../../shared/integration/model.js";
import { makePlot, rangeOf, handle, freeHandles, sliderHTML, functionChooser, definitions, displayBox, setRows, sumSym,
  exprOf, equationPanel, player } from "../../shared/integration/common.js";

const W = 1000, H = 560;
const DX = [0.02, 0.025, 0.04, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2];

export function createBetweenScene({ layout, scene, rich, names, num, ui, params, startStep, onStep }) {
  const Lb = scene.labels;
  const Fc = (t) => `<span class="c-func">${t}</span>`, Gc = (t) => `<span class="c-func2">${t}</span>`, Wd = (t) => `<span class="c-dx">${t}</span>`;
  const state = { f: "dome", g: "square", exprF: TYPED_DEFAULT, exprG: "2 - x/2", a: 0, b: 4, dx: 0.5, t: 1, mode: "signed", ptsF: [...FREE_Y], ptsG: [0, 1, 2, -1] };
  const v = (x, d = 2) => num(x, d);

  /* ---------- drawing ---------- */
  const svg = el("svg", { class: "in-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  const P = makePlot(svg, { x: 80, y: 50, w: 860, h: 450 });
  const gH = el("g", {}, svg);
  const clampY = (py) => Math.max(P.box.y + 14, Math.min(P.box.y + P.box.h - 14, py));
  makeZoomable(svg, { stage: layout.stage, labels: ui });
  const eq = equationPanel(svg);
  const r1 = (x) => Math.round(Math.max(X_MIN, Math.min(X_MAX, x)) * 10) / 10;
  const hA = handle(gH, P, "c-guide in-bound", (x) => { state.a = Math.min(r1(x), state.b - 0.1); update(); });
  const hB = handle(gH, P, "c-guide in-bound", (x) => { state.b = Math.max(r1(x), state.a + 0.1); update(); });
  // two free curves, each with its own 4 points
  const proxy = (key) => ({ get pts() { return state[key]; }, set pts(p) { state[key] = p; } });
  const hFreeF = freeHandles(gH, P, proxy("ptsF"), () => update(), "c-func");
  const hFreeG = freeHandles(gH, P, proxy("ptsG"), () => update(), "c-func2");
  const hX = handle(gH, P, "c-area in-x", (x) => { play.stop(); state.t = Math.max(0, Math.min(1, (x - state.a) / (state.b - state.a))); update(); });

  const display = displayBox({ layout, ui, params, onChange: () => update() });

  /* ---------- controls ---------- */
  const fCtl = functionChooser({ id: "bt-f", Lb, label: Lb.functionF, cls: "c-func", name: "f", onChange: (k) => { state.f = k; update(); }, onExpr: (t) => { state.exprF = t; update(); } });
  const gCtl = functionChooser({ id: "bt-g", Lb, label: Lb.functionG, cls: "c-func2", name: "g", onChange: (k) => { state.g = k; update(); }, onExpr: (t) => { state.exprG = t; update(); } });
  const box = document.createElement("div");
  box.innerHTML = sliderHTML("bt-a", names(Lb.sliders.a), X_MIN, X_MAX, 0.1) + sliderHTML("bt-b", names(Lb.sliders.b), X_MIN, X_MAX, 0.1)
    + sliderHTML("bt-dx", names(Lb.sliders.dx), 0, DX.length - 1, 1) + sliderHTML("bt-t", names(Lb.sliders.t), 0, 1, 0.005);
  const play = player({ play: Lb.play, pause: Lb.pause, ms: () => (n() > 20 ? 6000 : 4000), from: () => state.t,
    onFrame: (t) => { state.t = t; update(); } });
  const playRow = document.createElement("div");
  playRow.className = "in-play-row";
  playRow.append(play.el);
  layout.controls.append(fCtl.el, gCtl.el, box, playRow);
  const q$ = (s) => layout.controls.querySelector(s);
  q$("#bt-a").addEventListener("input", (e) => { state.a = Math.min(+e.target.value, state.b - 0.1); update(); });
  q$("#bt-b").addEventListener("input", (e) => { state.b = Math.max(+e.target.value, state.a + 0.1); update(); });
  q$("#bt-dx").addEventListener("input", (e) => { state.dx = DX[+e.target.value]; update(); });

  // typing a value (rule 31): x is typed as a position (not the fraction t of the slider), Δx is the nearest allowed width
  const nearestIdx = (list, v) => list.reduce((best, d, i) => (Math.abs(d - v) < Math.abs(list[best] - v) ? i : best), 0);
  Object.assign(q$("#bt-t"), { toDisplay: (t) => state.a + t * (state.b - state.a), fromDisplay: (x) => (x - state.a) / ((state.b - state.a) || 1) });
  Object.assign(q$("#bt-dx"), { toDisplay: (i) => DX[Math.round(i)], fromDisplay: (d) => nearestIdx(DX, d) });
  q$("#bt-dx").dataset.typed = "nearest";   // Δx = (b − a) / n, n whole: a typed Δx goes to the nearest possible one
  q$("#bt-t").addEventListener("input", (e) => { play.stop(); state.t = +e.target.value; update(); });

  /* ---------- formulas: the calculation first (signed / area), the definitions, the calculation ---------- */
  // signed / area: two buttons side by side, both visible (never a drop-down for a few choices)
  const modeCtl = segmented({ label: Lb.mode, options: [{ value: "signed", text: Lb.modeSigned }, { value: "area", text: Lb.modeArea }],
    value: state.mode, onChange: (m) => { state.mode = m; update(); } });
  modeCtl.el.id = "bt-mode";
  const defs = definitions(ui, Lb.defs, { names, rich });
  const out = document.createElement("div");
  out.className = "formula-block";
  layout.formulas.append(defs, out);
  // no setting in the formulas box (owner): the calculation sits with the controls, under the two functions
  modeCtl.el.classList.add("in-choice");
  layout.controls.insertBefore(modeCtl.el, box);

  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (step, i) => { onStep?.(i); play.stop(); Object.assign(state, { t: 1, ptsF: [...FREE_Y], ptsG: [0, 1, 2, -1] }, step.setup || {}); update(); },
  });

  const n = () => Math.max(1, Math.min(200, Math.round((state.b - state.a) / state.dx)));
  const fns = () => [funcOf(state.f, state.ptsF, state.exprF), funcOf(state.g, state.ptsG, state.exprG)];

  function update() {
    const [f, g] = fns();
    const lo = Math.max(lowest(f), lowest(g));                // ln: only where both curves exist
    state.a = Math.max(state.a, lo); state.b = Math.max(state.b, Math.round((state.a + 0.1) * 10) / 10);
    const st = betweenState({ ...state });
    fCtl.set(state.f, f.expr ? names(f.expr(num)) : names(Lb.freeExprF), state.exprF);
    gCtl.set(state.g, g.expr ? names(g.expr(num).replace(/^f\(x\)/, "g(x)")) : names(Lb.freeExprG), state.exprG);
    modeCtl.set(state.mode);
    const sw = sweep(f, g);
    q$("#bt-a").value = state.a; q$("#bt-a-out").textContent = `a = ${v(state.a, 1)}`;
    q$("#bt-b").value = state.b; q$("#bt-b-out").textContent = `b = ${v(state.b, 1)}`;
    q$("#bt-dx").value = DX.indexOf(state.dx); q$("#bt-dx-out").innerHTML = `${Wd("Δx")} = ${v(sw.dx, 3)}`;
    q$("#bt-t").value = state.t; q$("#bt-t-out").textContent = `x = ${v(sw.X, 2)} (${sw.k} / ${sw.n})`;
    layout.setSummary(display.summary());
    draw(f, g, st, sw);
    formulas(st, sw);
    equation(f, g, st, sw);
    lesson.update(st);
  }

  // the strips (midpoint), the ones already added (those that end before x), their sum: f − g (signed) or top − bottom (area)
  function sweep(f, g) {
    const N = n(), dx = (state.b - state.a) / N, X = state.a + state.t * (state.b - state.a), strips = [];
    for (let i = 0; i < N; i++) {
      const x0 = state.a + i * dx, xm = x0 + dx / 2;
      strips.push({ x0, x1: x0 + dx, xm, yf: f.f(xm), yg: g.f(xm) });
    }
    const k = strips.filter((s) => s.x1 <= X + 1e-9).length;
    const h = (s) => (state.mode === "area" ? Math.abs(s.yf - s.yg) : s.yf - s.yg);
    return { strips, n: N, dx, X, k, sum: strips.slice(0, k).reduce((t, s) => t + h(s) * dx, 0) };
  }

  function draw(f, g, st, sw) {
    P.clear();
    const [lf, hf] = rangeOf(f.f, { min: -1, max: 2, lo: lowest(f) }), [lg, hg] = rangeOf(g.f, { min: -1, max: 2, lo: lowest(g) });
    P.frame({ yr: [Math.min(lf, lg), Math.max(hf, hg)], xName: "x", yName: "y", num });
    const { a, b } = state, { strips, k, X, dx } = sw, tag = display.tag, area = state.mode === "area", y0 = P.Y(0);
    const pos = (s) => area || s.yf >= s.yg;
    // the exact region between the curves from a to x (light), its parts where f is on top (+) and where g is (−, or + for the area)
    betweenFill(f, g, a, X, area);
    strips.forEach((s, i) => {
      const cls = i < k ? `in-strip ${pos(s) ? "in-area-pos" : "in-area-neg"}` : i === k ? "in-strip in-strip-now" : "in-strip-todo";
      el("polygon", { class: cls, points: [[s.x0, s.yg], [s.x0, s.yf], [s.x1, s.yf], [s.x1, s.yg]].map(([x, y]) => `${P.X(x)},${P.Y(y)}`).join(" ") }, P.g);
    });
    P.curve(f.f, "in-curve c-func");
    P.curve(g.f, "in-curve c-func2");
    // the current strip: its height (top − bottom, or f − g) and its width Δx, on its lower edge
    const c = strips[Math.min(k, strips.length - 1)], top = Math.max(c.yf, c.yg), bot = Math.min(c.yf, c.yg);
    el("line", { class: "in-height-bt", x1: P.X(c.xm), x2: P.X(c.xm), y1: P.Y(bot), y2: P.Y(top) }, P.top);
    el("line", { class: "in-width", x1: P.X(c.x0), x2: P.X(c.x1), y1: P.Y(bot), y2: P.Y(bot) }, P.top);
    if (Math.abs(P.X(c.x1) - P.X(c.x0)) > 34) {
      const yd = Math.min(P.Y(bot) + 30, P.box.y + P.box.h - 12);
      el("line", { class: "line-thin c-dx", x1: P.X(c.x0), x2: P.X(c.x0), y1: yd - 7, y2: yd + 7 }, P.top);
      arrow(P.top, "c-dx thin in-dx-arrow", { head: 12, width: 10 }).update(P.X(c.x0), yd, P.X(c.x1), yd);
      label(P.top, "small c-dx").update((P.X(c.x0) + P.X(c.x1)) / 2, yd + 20, tag("Δx", v(dx, 2)));
    }
    if (Math.abs(P.Y(top) - P.Y(bot)) > 34) {
      const name = area ? Lb.heightArea : "f(x_i) − g(x_i)";
      const t = label(P.top, "small in-nohalo in-height-text").update(P.X(c.xm) + 8, (P.Y(top) + P.Y(bot)) / 2, tag(name, v(area ? top - bot : c.yf - c.yg, 2)));
      t.querySelector("text").setAttribute("text-anchor", "start");
    }
    // the crossings f = g: a dot and its name x₁, x₂… (the pieces of the area start and end there)
    st.roots.forEach((x, i) => {
      el("circle", { class: "c-guide solid", cx: P.X(x), cy: P.Y(f.f(x)), r: 5 }, P.top);
      el("line", { class: "line-thin c-guide dashed", x1: P.X(x), x2: P.X(x), y1: y0, y2: P.Y(f.f(x)) }, P.top);
      label(P.top, "c-guide").update(P.X(x), clampY(P.Y(f.f(x)) - 26), tag(`x_${i + 1}`, v(x, 2)));   // above the crossing, clear of the axis numbers
    });
    // on each piece: + / − (signed) or which curve is on top, "f − g" / "g − f" (area)
    for (const p of st.pieces) {
      if (Math.abs(P.X(p.x1) - P.X(p.x0)) < 60 || p.x0 >= X) continue;
      const m = (p.x0 + Math.min(p.x1, X)) / 2, ym = (f.f(m) + g.f(m)) / 2;
      if (Math.abs(P.Y(f.f(m)) - P.Y(g.f(m))) < 40) continue;
      if (area) label(P.top, "in-piece-name").update(P.X(m), P.Y(ym), p.top === "f" ? "f − g" : "g − f");
      else el("text", { class: `in-sign ${p.top === "f" ? "in-sign-pos" : "in-sign-neg"}`, x: P.X(m), y: P.Y(ym) + 10, "text-anchor": "middle" }, P.top).append(p.top === "f" ? "+" : "−");
    }
    // the bounds and the current position x
    for (const [x, nm] of [[a, "a"], [b, "b"]]) {
      el("line", { class: "line-thin c-guide dashed", x1: P.X(x), x2: P.X(x), y1: y0, y2: P.Y(Math.max(f.f(x), g.f(x))) }, P.top);
      label(P.top, "c-guide").update(P.X(x), y0 + 58, tag(nm, v(x, 1)));
    }
    hA.place(a, 0); hB.place(b, 0);
    el("line", { class: "line-thin c-area dotted", x1: P.X(X), x2: P.X(X), y1: y0, y2: P.Y((f.f(X) + g.f(X)) / 2) }, P.top);
    label(P.top, "c-area").update(P.X(X), y0 + 84, tag("x", v(X, 2)));
    hX.place(X, Math.max(P.yr[0], Math.min(P.yr[1], (f.f(X) + g.f(X)) / 2)));
    // the names of the curves at the right end
    label(P.top, "c-func").update(P.X(X_MAX - 0.4), clampY(P.Y(f.f(X_MAX - 0.4)) - 22), "f");
    label(P.top, "c-func2").update(P.X(X_MAX - 0.4), clampY(P.Y(g.f(X_MAX - 0.4)) + 24), "g");
    hFreeF.forEach((h, i) => { h.style.display = state.f === "free" ? "" : "none"; h.place(FREE_X[i], state.ptsF[i]); });
    hFreeG.forEach((h, i) => { h.style.display = state.g === "free" ? "" : "none"; h.place(FREE_X[i], state.ptsG[i]); });
  }

  // the region between f and g from x0 to x1, coloured by which curve is on top (area: always the + colour)
  function betweenFill(f, g, x0, x1, area) {
    if (x1 - x0 < 1e-9) return;
    const N = 240;
    for (const sign of [1, -1]) {
      const up = [], down = [];
      for (let i = 0; i <= N; i++) {
        const x = x0 + ((x1 - x0) * i) / N, yf = f.f(x), yg = g.f(x), on = sign > 0 ? yf >= yg : yf < yg;
        up.push(`${P.X(x)},${P.Y(on ? yf : yg)}`); down.unshift(`${P.X(x)},${P.Y(yg)}`);
      }
      const cls = area || sign > 0 ? "in-area-pos" : "in-area-neg";
      el("polygon", { class: `${cls} in-exact`, points: [...up, ...down].join(" ") }, P.g);
    }
  }

  function formulas(st, sw) {
    const roots = st.roots.length ? st.roots.map((x) => v(x, 2)).join(" ; ") : Lb.noCrossing;
    setRows(out, [
      `${Wd("Δx")} = (b − a) / n = (${v(st.b, 1)} − ${v(st.a, 1)}) / ${sw.n} = ${Wd(v(sw.dx, 3))}`,
      `${Fc("f")} = ${Gc("g")} : x = ${roots}`,
      `∫<sub>a</sub><sup>b</sup> ${Fc("f(x)")} dx − ∫<sub>a</sub><sup>b</sup> ${Gc("g(x)")} dx = ${v(st.intF, 3)} − ${v(st.intG, 3)}`,
      names(`A_{+} = ${v(st.above, 3)} ; A_{−} = ${v(st.below, 3)}`),
      names(`I = A_{+} − A_{−} = <b>${v(st.I, 3)}</b>`),
      names(`A = A_{+} + A_{−} = <b>${v(st.A, 3)}</b>`),
    ]);
  }

  // the big formula under the drawing: what is integrated, with the values, the sum so far, the result
  function equation(f, g, st, sw) {
    const exF = exprOf(f, num, "x", state.ptsF), exG = exprOf(g, num, "x", state.ptsG);
    const lim = (x0, x1) => `∫<sub>${v(x0, 2)}</sub><sup>${v(x1, 2)}</sup>`;
    if (state.mode === "signed") {
      setRows(eq, [
        `I = ∫<sub>a</sub><sup>b</sup> (${Fc("f(x)")} − ${Gc("g(x)")}) ${Wd("dx")}`,
        `I = ${lim(st.a, st.b)} (${Fc(exF)} − ${Gc(exG)}) ${Wd("dx")}`,
        `${sumSym(String(sw.k), "i = 1")} (${Fc(names("f(x_i)"))} − ${Gc(names("g(x_i)"))}) · ${Wd("Δx")} = <b>${v(sw.sum, 3)}</b>`,
        `I = <b>${v(st.I, 3)}</b>`,
      ]);
    } else {
      const piece = (p) => `${lim(p.x0, p.x1)} (${p.top === "f" ? `${Fc("f")} − ${Gc("g")}` : `${Gc("g")} − ${Fc("f")}`}) ${Wd("dx")}`;
      setRows(eq, [
        `A = ∫<sub>a</sub><sup>b</sup> |${Fc("f(x)")} − ${Gc("g(x)")}| ${Wd("dx")} = ∫ (${Lb.top} − ${Lb.bottom}) ${Wd("dx")}`,
        `A = ${st.pieces.map(piece).join(" + ")}`,
        `${sumSym(String(sw.k), "i = 1")} (${Lb.top} − ${Lb.bottom}) · ${Wd("Δx")} = <b>${v(sw.sum, 3)}</b>`,
        `A = ${st.pieces.length > 1 ? `${st.pieces.map((p) => v(p.value, 3)).join(" + ")} = ` : ""}<b>${v(st.A, 3)}</b>`,
      ]);
    }
  }

  lesson.go(lesson.index);
  return { svg };
}
