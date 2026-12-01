// Scene "accumulate": the area from a to x, A(x) = ∫_a^x f(t) dt, drawn as a function of x under the curve
// of f. Moving x by Δx adds a thin strip ΔA ≈ f(x) · Δx, so ΔA / Δx → f(x) when Δx → 0: the slope of A is f,
// A′(x) = f(x) (the link between the integral and the derivative).
import { el, label, autoScaleLabels } from "../../lib/svg.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { TYPED_DEFAULT, lowest, funcOf, exact, accState, FREE_Y, X_MIN, X_MAX } from "../../shared/integration/model.js";
import { makePlot, rangeOf, handle, freeHandles, sliderHTML, functionChooser, definitions, displayBox, rows, setRows, exprOf, equationPanel, player } from "../../shared/integration/common.js";

const W = 1000, H = 860;
const DX_MIN = 0.01, DX_MAX = 1;

export function createAccumulateScene({ layout, scene, rich, names, num, ui, params, startStep, onStep }) {
  const Lb = scene.labels;
  // f(x) (a height) in the colour of f, Δx and dx (widths) in the colour of Δx, ΔA and dA in the yellow of the strip
  const Hc = (t) => `<span class="c-func">${t}</span>`, Wd = (t) => `<span class="c-dx">${t}</span>`, Pc = (t) => `<span class="in-piece-text">${t}</span>`;
  const lim = `<span class="in-lim"><span>lim</span><span class="in-lim-sub">${Wd("Δx")} → 0</span></span>`;
  const state = { fn: "line", expr: TYPED_DEFAULT, a: 0, x: 3, dx: 0.5, pts: [...FREE_Y] };

  /* ---------- drawing: f on top, A under it, the same x scale ---------- */
  const svg = el("svg", { class: "in-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  const Pf = makePlot(svg, { x: 80, y: 50, w: 860, h: 330 });
  const PA = makePlot(svg, { x: 80, y: 480, w: 860, h: 330 });
  const gLink = el("g", {}, svg), gH = el("g", {}, svg);
  makeZoomable(svg, { stage: layout.stage, labels: ui });
  const eq = equationPanel(svg);
  const snap = (v) => Math.round(v * 100) / 100;
  const hA = handle(gH, Pf, "c-guide in-bound", (x) => { state.a = Math.round(Math.max(X_MIN, Math.min(X_MAX, x)) * 10) / 10; update(); });
  const hX = handle(gH, Pf, "c-area in-x", (x) => { play.stop(); state.x = snap(Math.max(X_MIN, Math.min(X_MAX - state.dx, x))); update(); });
  const hFree = freeHandles(gH, Pf, state, () => update());

  const display = displayBox({ layout, ui, params, onChange: () => update() });

  /* ---------- controls ---------- */
  const fnCtl = functionChooser({ id: "ac-fn", Lb, onChange: (v) => { state.fn = v; update(); }, onExpr: (t) => { state.expr = t; update(); } });
  const box = document.createElement("div");
  box.innerHTML = sliderHTML("ac-a", names(Lb.sliders.a), X_MIN, X_MAX, 0.1) + sliderHTML("ac-x", names(Lb.sliders.x), X_MIN, X_MAX - DX_MIN, 0.01)
    + sliderHTML("ac-dx", names(Lb.sliders.dx), DX_MIN, DX_MAX, 0.01);
  // ▶: x runs from a to the end of the window; the area accumulates and A(x) is drawn as it goes (about 6 s)
  const xStart = () => Math.max(state.a, lowest(funcOf(state.fn, state.pts, state.expr))), xEnd = () => X_MAX - state.dx;
  const play = player({ play: Lb.play, pause: Lb.pause, ms: () => 6000,
    from: () => Math.max(0, Math.min(1, (state.x - xStart()) / (xEnd() - xStart()))),
    onFrame: (t) => { state.x = snap(xStart() + t * (xEnd() - xStart())); update(); } });
  const playRow = document.createElement("div");
  playRow.className = "in-play-row";
  playRow.append(play.el);
  layout.controls.append(fnCtl.el, box, playRow);
  const q$ = (s) => layout.controls.querySelector(s);
  q$("#ac-a").addEventListener("input", (e) => { play.stop(); state.a = +e.target.value; update(); });
  q$("#ac-x").addEventListener("input", (e) => { play.stop(); state.x = Math.min(+e.target.value, X_MAX - state.dx); update(); });
  q$("#ac-dx").addEventListener("input", (e) => { state.dx = +e.target.value; state.x = Math.min(state.x, snap(X_MAX - state.dx)); update(); });

  const defs = definitions(ui, Lb.defs, { names, rich });
  const out = document.createElement("div");
  out.className = "formula-block";
  layout.formulas.append(defs, out);

  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (step, i) => { onStep?.(i); play.stop(); Object.assign(state, { pts: [...FREE_Y] }, step.setup || {}); update(); },
  });

  const v = (x, d = 2) => num(x, d);
  const vu = (x, d = 2) => num(x, d);   // no [ø] in this applet (owner's choice)
  function update() {
    const fn = funcOf(state.fn, state.pts, state.expr);
    state.a = Math.max(state.a, lowest(fn)); state.x = Math.max(state.x, lowest(fn));   // ln: only where it exists
    const st = accState(state);
    fnCtl.set(state.fn, fn.expr ? names(fn.expr(num)) : names(Lb.freeExpr), state.expr);
    q$("#ac-a").value = state.a; q$("#ac-a-out").innerHTML = names(`a = ${vu(state.a, 1)}`);
    q$("#ac-x").value = state.x; q$("#ac-x-out").innerHTML = names(`x = ${vu(state.x, 2)}`);
    q$("#ac-dx").value = state.dx; q$("#ac-dx-out").innerHTML = names(`Δx = ${vu(state.dx, 2)}`);
    layout.setSummary(display.summary());
    draw(fn, st);
    formulas(st);
    equation(st);
    lesson.update(st);
  }

  function draw(fn, st) {
    const tag = display.tag, { a, x, dx } = state, A = (t) => exact(fn, a, t);
    for (const P of [Pf, PA]) P.clear();
    gLink.replaceChildren();
    Pf.frame({ yr: rangeOf(fn.f, { min: -1, max: 2, lo: lowest(fn) }), xName: "x", yName: "f(x)", num });
    PA.frame({ yr: rangeOf(A, { min: -1, max: 2, lo: lowest(fn) }), xName: "x", yName: "A(x)", num });

    // top: the area from a to x (signed), the strip ΔA from x to x + Δx in the yellow of the piece being added
    if (x >= a) Pf.area(fn.f, a, x); else Pf.area(fn.f, x, a, "in-reversed", -1);   // x < a: A(x) = −∫_x^a, the colours swap
    const strip = [];
    for (let i = 0; i <= 40; i++) { const t = x + (dx * i) / 40; strip.push(`${Pf.X(t)},${Pf.Y(fn.f(t))}`); }
    el("polygon", { class: "in-piece", points: `${Pf.X(x)},${Pf.Y(0)} ${strip.join(" ")} ${Pf.X(x + dx)},${Pf.Y(0)}` }, Pf.g);
    // the rectangle f(x) · Δx that approaches it (dashed outline)
    el("rect", { class: "in-rect c-func", x: Pf.X(x), width: Pf.X(x + dx) - Pf.X(x), y: Math.min(Pf.Y(st.fx), Pf.Y(0)), height: Math.abs(Pf.Y(st.fx) - Pf.Y(0)) }, Pf.g);
    // its height f(x) in the colour of f, its width Δx in the colour of Δx (as in the formulas)
    el("line", { class: "in-rect-h", x1: Pf.X(x), x2: Pf.X(x), y1: Pf.Y(0), y2: Pf.Y(st.fx) }, Pf.top);
    el("line", { class: "in-rect-w", x1: Pf.X(x), x2: Pf.X(x + dx), y1: Pf.Y(0), y2: Pf.Y(0) }, Pf.top);
    Pf.curve(fn.f, "in-curve c-func");
    Pf.signs(fn.f, Math.min(a, x), Math.max(a, x), x >= a ? 1 : -1);
    el("line", { class: "line-thin c-guide dashed", x1: Pf.X(a), x2: Pf.X(a), y1: Pf.Y(0), y2: Pf.Y(fn.f(a)) }, Pf.top);
    label(Pf.top, "c-guide").update(Pf.X(a), Pf.Y(0) + (fn.f(a) < 0 ? -26 : 58), tag("a", vu(a, 1)));
    label(Pf.top, "c-area").update(Pf.X(x), Pf.Y(0) + 84, tag("x", vu(x, 2)));
    // f(x): the height of the rectangle, beside it; ΔA above the strip
    const fxY = Pf.Y(st.fx);
    label(Pf.top, "small c-func").update(Pf.X(x) - 6, (fxY + Pf.Y(0)) / 2, tag("f(x)", v(st.fx, 2))).querySelector("text").setAttribute("text-anchor", "end");
    const yTop = st.fx >= 0 ? Math.min(fxY, Pf.Y(fn.f(x + dx))) - 16 : Math.max(fxY, Pf.Y(fn.f(x + dx))) + 16;
    label(Pf.top, "small in-piece-text").update(Pf.X(x + dx / 2), yTop, tag("ΔA", v(st.dA, 3)));
    // the name of A (the area) inside the area, when there is room
    if (Math.abs(Pf.X(x) - Pf.X(a)) > 60) {
      const m = (a + x) / 2;
      label(Pf.top, "c-area in-area-name").update(Pf.X(m), Pf.Y(fn.f(m) * (Math.abs(Pf.Y(fn.f(m)) - Pf.Y(0)) >= 70 ? 0.8 : 0.5)), "A(x)");   // its value is written once, at its point on the lower drawing
    }
    hA.place(a, 0); hX.place(x, 0);
    label(Pf.top, "c-func").update(Pf.X(X_MAX - 0.4), clampPx(Pf, Pf.Y(fn.f(X_MAX - 0.4)) - 22), "f");

    // bottom: A(x) on the whole window (light), solid from a to x; the point (x, A(x)), the step ΔA and the tangent
    PA.curve(A, "in-curve c-area in-ghost");
    PA.curve(A, "in-curve c-area", Math.min(a, x), Math.max(a, x));
    const px = PA.X(x), py = PA.Y(st.A), px2 = PA.X(x + dx), py2 = PA.Y(st.A + st.dA);
    // tangent at x: slope f(x), drawn over ±1.2 in x, in the colour of f (its slope IS f(x))
    const t0 = x - 1.2, t1 = x + 1.2;
    el("line", { class: "line c-func dashed in-tangent", x1: PA.X(t0), y1: PA.Y(st.A + st.fx * (t0 - x)), x2: PA.X(t1), y2: PA.Y(st.A + st.fx * (t1 - x)) }, PA.g);
    // the small triangle: Δx along, ΔA up (in the yellow of the strip)
    el("line", { class: "in-rect-w", x1: px, y1: py, x2: px2, y2: py }, PA.top);
    el("line", { class: "line in-piece-line", x1: px2, y1: py, x2: px2, y2: py2 }, PA.top);
    el("circle", { class: "c-area solid", cx: px, cy: py, r: 6 }, PA.top);
    el("circle", { class: "c-area solid", cx: px2, cy: py2, r: 4 }, PA.top);
    label(PA.top, "small c-dx").update((px + px2) / 2, py + (st.dA >= 0 ? 16 : -16), tag("Δx", v(dx, 2)));
    label(PA.top, "small in-piece-text").update(px2 + 8, (py + py2) / 2, tag("ΔA", v(st.dA, 3))).querySelector("text").setAttribute("text-anchor", "start");
    label(PA.top, "c-area").update(px - 10, py - 22, tag("A(x)", vu(st.A, 2))).querySelector("text").setAttribute("text-anchor", "end");
    label(PA.top, "small c-func").update(PA.X(t1), clampPx(PA, PA.Y(st.A + st.fx * (t1 - x)) - 16), Lb.slopeTag.replace("{v}", v(st.fx, 2)));
    // x in both plots: a vertical guide from the top plot down to the point (x, A(x))
    el("line", { class: "line-thin c-area dotted", x1: Pf.X(x), x2: Pf.X(x), y1: Pf.Y(0), y2: py }, gLink);
    loupe(A, st, tag);
    hFree.forEach((h, i) => { h.style.display = state.fn === "free" ? "" : "none"; h.place([0, 2, 4, 6][i], state.pts[i]); });
  }

  // The magnifier: A near x, enlarged so that the step Δx always has the same size. The smaller Δx, the more it
  // zooms in, and the more the curve of A looks like its tangent (slope f(x)): what A′ = f means.
  const LW = 250, LH = 170;
  let corner = null, cornerKey = "";
  function loupe(A, st, tag) {
    const B = PA.box, { x, dx } = state;
    // the corner of the plot the curve of A crosses least (chosen per curve, so it never jumps while x moves)
    const key = `${state.fn}|${state.a}|${state.pts.join(",")}`;
    const covers = (c) => c && PA.X(x) > c[0] - 90 && PA.X(x) < c[0] + LW + 90 && PA.Y(st.A) > c[1] - 50 && PA.Y(st.A) < c[1] + LH + 50;
    if (key !== cornerKey || covers(corner)) {
      cornerKey = key;
      const corners = [[B.x + 10, B.y + 10], [B.x + B.w - LW - 10, B.y + 10], [B.x + 10, B.y + B.h - LH - 10], [B.x + B.w - LW - 10, B.y + B.h - LH - 10]];
      const hits = corners.map(([cx, cy]) => {
        let n = 0;
        for (let i = 0; i <= 200; i++) { const t = X_MIN + ((X_MAX - X_MIN) * i) / 200, px = PA.X(t), py = PA.Y(A(t)); if (px > cx - 8 && px < cx + LW + 8 && py > cy - 8 && py < cy + LH + 8) n++; }
        return n;
      });
      // the point and its labels stay visible: a corner over the point is never chosen
      const score = corners.map((c, i) => hits[i] + (covers(c) ? 1e6 : 0));
      corner = corners[score.indexOf(Math.min(...score))];
    }
    const wx = 1.6 * dx, kx = LW / 2 / wx, k = kx / (PA.box.w / (X_MAX - X_MIN));
    if (k < 1.5) return;                                   // a large step is already visible: no magnifier
    const [lx, ly] = corner, g = el("g", { class: "in-loupe-g" }, PA.top);
    const ky = Math.abs(st.dA) * kx > 0.62 * LH ? (0.62 * LH) / Math.abs(st.dA) : kx;
    const cx = x + dx / 2, cy = st.A + st.dA / 2;
    const X = (t) => lx + LW / 2 + (t - cx) * kx, Y = (y) => ly + LH / 2 - (y - cy) * ky;
    // where it looks, on the plot: a small dotted frame around the point
    const hw = wx, hh = LH / 2 / ky;
    el("rect", { class: "in-loupe-mark", x: PA.X(cx - hw), y: PA.Y(cy + hh), width: Math.max(4, PA.X(cx + hw) - PA.X(cx - hw)), height: Math.max(4, PA.Y(cy - hh) - PA.Y(cy + hh)) }, g);
    el("rect", { class: "in-loupe", x: lx, y: ly, width: LW, height: LH, rx: 8 }, g);
    const id = "in-loupe-clip";
    svg.querySelector(`#${id}`)?.remove();
    el("rect", { x: lx, y: ly, width: LW, height: LH, rx: 8 }, el("clipPath", { id }, g));
    const inner = el("g", { "clip-path": `url(#${id})` }, g);
    const pts = [];
    for (let i = 0; i <= 80; i++) { const t = cx - 2 * wx + (4 * wx * i) / 80, y = A(t); if (Number.isFinite(y)) pts.push(`${X(t)},${Y(y)}`); }
    const t0 = cx - 2 * wx, t1 = cx + 2 * wx;
    el("line", { class: "line c-func dashed in-tangent", x1: X(t0), y1: Y(st.A + st.fx * (t0 - x)), x2: X(t1), y2: Y(st.A + st.fx * (t1 - x)) }, inner);
    el("polyline", { class: "in-curve c-area", points: pts.join(" "), fill: "none" }, inner);
    el("line", { class: "in-rect-w", x1: X(x), y1: Y(st.A), x2: X(x + dx), y2: Y(st.A) }, inner);
    el("line", { class: "line in-piece-line", x1: X(x + dx), y1: Y(st.A), x2: X(x + dx), y2: Y(st.A + st.dA) }, inner);
    el("circle", { class: "c-area solid", cx: X(x), cy: Y(st.A), r: 5 }, inner);
    el("circle", { class: "c-area solid", cx: X(x + dx), cy: Y(st.A + st.dA), r: 4 }, inner);
    label(inner, "small c-dx").update((X(x) + X(x + dx)) / 2, Y(st.A) + (st.dA >= 0 ? 14 : -14), "Δx");   // names only: the values are beside the point
    label(inner, "small in-piece-text").update(X(x + dx) + 8, Y(st.A + st.dA / 2), "ΔA").querySelector("text").setAttribute("text-anchor", "start");
    label(g, "small c-guide in-loupe-title").update(lx + 10, ly + 14, Lb.loupe.replace("{k}", num(k, k < 10 ? 1 : 0))).querySelector("text").setAttribute("text-anchor", "start");
  }
  const clampPx = (P, y) => Math.max(P.box.y + 14, Math.min(P.box.y + P.box.h - 14, y));

  // the big formula under the drawing: A is the primitive of f from a; the strip ΔA ≈ f(x) · Δx; so f = dA / dx
  function equation(st) {
    const fn = funcOf(state.fn, state.pts, state.expr);
    setRows(eq, [
      `A(x) = ∫<sub>a</sub><sup>x</sup> ${Hc("f(t)")} ${Wd("dt")}`,
      `A(${v(st.x, 2)}) = ∫<sub>${v(st.a, 1)}</sub><sup>${v(st.x, 2)}</sup> ${Hc(exprOf(fn, num, "t", state.pts))} ${Wd("dt")} = <b>${v(st.A, 3)}</b>`,
      `${Pc("ΔA")} ≈ ${Hc("f(x)")} · ${Wd("Δx")} &nbsp;⇒&nbsp; ${Hc("f(x)")} = ${Pc("dA")} / ${Wd("dx")}`,
    ]);
  }

  function formulas(st) {
    setRows(out, [
      `A(x) = ∫<sub>a</sub><sup>x</sup> ${Hc("f(t)")} ${Wd("dt")} = <b>${vu(st.A, 3)}</b>`,
      `${Pc("ΔA")} = A(x + ${Wd("Δx")}) − A(x) = ${Pc(v(st.dA, 3))}`,
      `${Pc("ΔA")} ≈ ${Hc("f(x)")} · ${Wd("Δx")} = ${Hc(v(st.fx, 3))} · ${Wd(v(st.dx, 2))} = ${v(st.rect, 3)}`,
      `${Pc("ΔA")} / ${Wd("Δx")} = ${Pc(v(st.dA, 3))} / ${Wd(v(st.dx, 2))} = <b>${v(st.ratio, 3)}</b>`,
      `${Hc("f(x)")} = <b>${vu(st.fx, 3)}</b>`,
      `<span class="in-lim-row">${Hc("f(x)")} = ${lim} ${Pc("ΔA")} / ${Wd("Δx")} = ${Pc("dA")} / ${Wd("dx")}</span>`,
      rich(Lb.primitive),
    ]);
  }

  lesson.go(lesson.index);
  return { svg };
}
