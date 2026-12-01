// Scene 2 — the normal force N in a bar: the tensile test. ε = ΔL / L_0, σ = N / A_0, Hooke's law σ = E · ε, then the whole
// stress–strain curve as in the course: zones (elastic: proportionality; plastic: yield, hardening, necking), σ_e, σ_u, σ_r0,
// σ_r (real section, dashed), ε_e, ε_u, ε_r; unloading on a new elastic line → ε_pp; aluminium (σ_p, σ_0,2); cast iron
// (brittle); the qualities of a material (stiff / flexible, hard / soft, strong / weak, brittle / ductile).
// The point moves on the curve while the bar is pulled (▶, or the ΔL slider), released (back down the line of slope E)
// and pulled again (up the same line, then on along the curve).

import { el, arrow, label, anchor, autoScaleLabels } from "../../lib/svg.js";
import { segmented, sliderHTML, labelsChoice, labelsName, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { makeTag } from "../../lib/labels.js";
import { createLesson } from "../../lib/lesson.js";
import { animation } from "../../lib/anim.js";
import { hookeState, stressAt, realStressAt, MATERIALS } from "../../shared/efforts/physics.js";

const W = 900, H = 725;
const L0 = 0.2;                          // gauge length [m] (200 mm)
const BAR_X = 150, BAR_Y = 175;          // left end of the gauge length, bar axis
// the bar is drawn with an exaggerated elongation (owner): about 1 [cm] on a laptop screen (0,5 [cm] on a phone) from the start
// to the end of the elastic zone, then the plastic zone across the width of the drawing (the most ductile material: all of it)
const BAR_LEN = 240, BAR_EL = 45, BAR_PL = 325, DUCTILE = 0.26;
const D_PX_PER_MM = 3;                   // bar thickness scale
const P = { x0: 140, x1: 830, y0: 665, y1: 395, sMax: 600e6 };   // σ–ε plot area (σ up to 600 MPa, the same for every material)
const ZONE_Y = [305, 341];               // the two rows of zone arrows (elastic / plastic, then the sub-zones)
const DETAIL = 0.007, FULL = 0.3;        // ε range of the "start" and "to scale" axes
const SPLIT = 500, PMAX = 1000, EPS_SPLIT = 0.01, EPS_MAX = 0.3;   // slider: fine steps up to 1 %
const PULL_SPEED = 37;                   // ▶: drawing units of the schematic scale per second (the elastic zone in 1,2 [s], all in 10 [s])
const PAUSE = 0.6;                       // ▶: the pause at the top before the release [s]
const RELEASE_TIME = 1.5;                // release: down the unloading line in 1,5 [s]

const epsFromPos = (p) => (p <= SPLIT ? (EPS_SPLIT * p) / SPLIT : EPS_SPLIT + ((EPS_MAX - EPS_SPLIT) * (p - SPLIT)) / (PMAX - SPLIT));
const posFromEps = (e) => (e <= EPS_SPLIT ? (e / EPS_SPLIT) * SPLIT : SPLIT + ((e - EPS_SPLIT) / (EPS_MAX - EPS_SPLIT)) * (PMAX - SPLIT));

// the schematic scale, the same for the bar and for the "Diagram" ε axis (as in the course): the elastic zone takes BAR_EL,
// the plastic zone up to the rupture takes BAR_PL · (its width / that of the most ductile material); linear in each zone,
// so Hooke's line stays straight. Returns drawing units from the start (0 … BAR_EL + BAR_PL).
const schemaUnits = (m, e) => {
  const span = BAR_PL * Math.min(1, (m.eR - m.eE) / DUCTILE);
  return e <= m.eE ? (BAR_EL * e) / m.eE : BAR_EL + (span * (e - m.eE)) / (m.eR - m.eE);
};
const schema = (m, e) => schemaUnits(m, e) / (BAR_EL + BAR_PL);
const schemaEps = (m, u) => {   // the inverse: drawing units → strain
  const span = BAR_PL * Math.min(1, (m.eR - m.eE) / DUCTILE);
  return u <= BAR_EL ? (u / BAR_EL) * m.eE : m.eE + ((u - BAR_EL) / span) * (m.eR - m.eE);
};

export function createHookeScene({ layout, scene, rich, names, num, units: U, ui, params, startStep, onStep }) {
  const Lb = scene.labels;
  const state = { mat: "steel", d: 0.01, pos: 0, peak: 0, broken: false };
  let scale = "schema", qualities = false;
  let labelMode = params?.get("labels") || "names";
  let tag = makeTag(labelMode);
  const visible = { dL: true, d: true };
  let mode = "";                          // the running animation: "pull" | "wait" | "release" | ""
  let play = "", target = 0, waited = 0;  // the ▶ scenario: "elastic" | "plastic" | "break", its strain, the time waited

  /* ---------- SVG ---------- */
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  // the size of the labels (phone: larger; text-size slider): the gaps between stacked labels follow it
  const ls = () => (parseFloat(svg.style.getPropertyValue("--label-scale")) || 1)
    * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--text-k")) || 1);
  let lastLs = 0;
  new ResizeObserver(() => { if (Math.abs(ls() - lastLs) > 0.05) update(); }).observe(svg);
  const defs = el("defs", {}, svg);
  const clip = el("clipPath", { id: "hk-clip" }, defs);
  el("rect", { x: P.x0, y: P.y1 - 20, width: P.x1 - P.x0, height: P.y0 - P.y1 + 20 }, clip);
  const barG = el("g", {}, svg);
  const plotG = el("g", {}, svg);

  /* ---------- controls ---------- */
  const matCtl = segmented({
    label: Lb.material,
    options: ["steel", "alu", "iron", "model"].map((v) => ({ value: v, text: Lb.materials[v] })),
    value: state.mat,
    onChange: (v) => { stop(); state.mat = v; fresh(); update(); },
  });
  const box = document.createElement("div");
  box.innerHTML = `
    ${slider("dL", Lb.sliders.dL, 0, PMAX, 1, ui.showOnDrawing)}
    ${slider("d", Lb.sliders.d, 6, 20, 1, ui.showOnDrawing)}
    <div class="control-row hk-buttons">
      ${["elastic", "plastic", "break"].map((k) => `<button class="btn hk-play" type="button" id="hk-play-${k}" data-play="${k}">${Lb.plays[k]}</button>`).join("")}
    </div>
    <div class="control-row hk-buttons">
      <button class="btn" type="button" id="hk-release">${Lb.release}</button>
      <button class="btn" type="button" id="hk-new">${Lb.newBar}</button>
    </div>`;
  layout.controls.append(matCtl.el, box);
  const $ = (s) => box.querySelector(s);
  // ΔL is not proportional to the slider (fine steps first): typed in [mm], converted (rule 31)
  const range = $("#hk-dL");
  range.toDisplay = (p) => U.v(epsFromPos(p) * L0, "mm");
  range.fromDisplay = (v) => posFromEps(v / U.v(1, "mm") / L0);
  range.addEventListener("input", (e) => { const p = +e.target.value; stop(false); setPos(p); update(); });
  $("#hk-d").addEventListener("input", (e) => { state.d = +e.target.value / 1000; update(); });
  $("#hk-dL-show").addEventListener("change", (e) => { visible.dL = e.target.checked; update(); });
  $("#hk-d-show").addEventListener("change", (e) => { visible.d = e.target.checked; update(); });
  // ▶ a scenario on a new bar (clicked again while it runs: stop): pull before the elastic limit and release; pull into
  // the plastic zone and release; pull until it breaks
  box.querySelectorAll("[data-play]").forEach((b) => b.addEventListener("click", () => {
    if (play === b.dataset.play) { stop(); return; }
    const m = MATERIALS[state.mat];
    stop(false);
    fresh();
    play = b.dataset.play;
    target = play === "elastic" ? 0.8 * (m.eP || m.eE) : play === "plastic" ? m.eE + 0.45 * (m.eU - m.eE) : Infinity;
    waited = 0;
    start("pull");
  }));
  $("#hk-release").addEventListener("click", () => { if (mode !== "release") { play = ""; start("release"); } });   // 1,5 [s], no pause
  $("#hk-new").addEventListener("click", () => { stop(); fresh(); update(); });

  // the machine moves its grip: the bar follows its history (curve, unloading line, rupture)
  function setPos(p) {
    if (state.broken) { state.pos = p; return; }
    const s = hookeState({ mat: state.mat, L0, d: state.d, eps: epsFromPos(p), peak: state.peak });
    state.pos = Math.max(p, posFromEps(s.permanent));      // never shorter than the permanent length (no compression)
    state.peak = s.peak;
    if (s.broken) state.broken = true;
  }
  function fresh() { state.pos = 0; state.peak = 0; state.broken = false; }

  // ▶ pulls at a steady speed until the rupture; "release" goes down the unloading line to σ = 0
  const anim = animation((dt) => {
    const m = MATERIALS[state.mat];
    if (mode === "pull") {
      // a steady speed ON THE DRAWING (schematic scale), so the elastic zone takes as long as it looks
      const e = Math.min(target, schemaEps(m, schemaUnits(m, epsFromPos(state.pos)) + PULL_SPEED * dt));
      setPos(Math.min(PMAX, posFromEps(e)));
      if (state.broken || state.pos >= PMAX) stop(false);
      else if (e >= target) { mode = "wait"; waited = 0; }
    } else if (mode === "wait") {
      waited += dt;
      if (waited >= PAUSE) mode = "release";
    } else if (mode === "release") {
      const s = current();
      const total = Math.max(1e-9, stressAt(state.mat, s.peak).sigma / m.E);   // the whole spring-back
      const e = Math.max(s.permanent, s.eps - (total / RELEASE_TIME) * dt);
      state.pos = posFromEps(e);
      if (e <= s.permanent + 1e-12) { state.pos = posFromEps(s.permanent); stop(false); }
    }
    update();
  });
  function start(m) {
    if (m === "pull" && (state.broken || state.pos >= PMAX)) fresh();
    mode = m;
    anim.start();
    update();
  }
  function stop(redraw = true) { anim.halt(); mode = ""; play = ""; if (redraw) update(); }

  const scaleCtl = segmented({
    label: Lb.scale,
    options: [{ value: "detail", text: Lb.scaleDetail }, { value: "schema", text: Lb.scaleSchema }, { value: "full", text: Lb.scaleFull }],
    value: scale,
    onChange: (v) => { scale = v; update(); },
  });
  const qualRow = document.createElement("label");
  qualRow.className = "control-row hk-qual";
  qualRow.innerHTML = `<span class="control-name"><input type="checkbox" id="hk-qual"><span>${Lb.qualities}</span></span>`;
  qualRow.querySelector("input").addEventListener("change", (e) => { qualities = e.target.checked; update(); });
  const labelsCtl = labelsChoice(ui, {
    value: labelMode,
    onChange: (v) => { labelMode = v; tag = makeTag(v); update(); },
  });
  layout.presentation.append(scaleCtl.el, labelsCtl.el, qualRow);
  layout.onDisplay(() => update());   // the common display settings (text, formulas, lines, width) redraw the scene
  makeZoomable(svg, { stage: layout.stage, labels: ui });

  const defsBox = definitionsBox(ui, Object.values(Lb.defs), rich);
  const calc = document.createElement("div");
  layout.formulas.append(defsBox, calc);

  const lesson = createLesson({
    note: layout.note,
    container: layout.instructions,
    steps: scene.steps,
    rich, ui,
    start: startStep,
    onEnter: (step, i) => { onStep?.(i); enter(step); },
  });

  function enter(step) {
    const s = step.setup || {};
    stop(false);
    state.mat = s.mat || "steel";
    state.d = s.d ?? 0.01;
    fresh();
    setPos(posFromEps(s.eps ?? 0));
    if (s.scale) scale = s.scale;
    if (s.qualities !== undefined) qualities = s.qualities;
    update();
  }

  function current() {
    return hookeState({ mat: state.mat, L0, d: state.d, eps: epsFromPos(state.pos), peak: state.peak, broken: state.broken });
  }

  function update() {
    const s = current();
    matCtl.set(state.mat);
    scaleCtl.set(scale);
    qualRow.querySelector("input").checked = qualities;
    range.value = state.pos;
    $("#hk-d").value = Math.round(state.d * 1000);
    $("#hk-dL-out").innerHTML = names(`ΔL = ${U.q(s.dL, "mm", 2)}`);
    $("#hk-d-out").innerHTML = names(`d = ${U.q(state.d, "mm", 0)}`);
    // the running ▶ is highlighted (its text never changes: nothing moves, rule 17)
    box.querySelectorAll("[data-play]").forEach((b) => { b.classList.toggle("btn-primary", play === b.dataset.play); b.setAttribute("aria-pressed", play === b.dataset.play); });
    $("#hk-release").disabled = s.broken || (s.sigma <= 0 && mode !== "release");
    layout.setSummary([
      `${Lb.scale} : ${{ detail: Lb.scaleDetail, schema: Lb.scaleSchema, full: Lb.scaleFull }[scale]}`,
      `${ui.labels} : ${labelsName(ui, labelMode)}`,
    ].join(" ; "));   // ";" separates (rule 8: "·" is multiplication)
    drawBar(s);
    drawPlot(s);
    formulas(s);
    lesson.update({ ...s, d: state.d, permanentPct: s.permanent * 100 });
  }

  /* ---------- the bar in the testing machine ---------- */
  function drawBar(s) {
    barG.replaceChildren();
    const m = MATERIALS[state.mat];
    const len = BAR_LEN, dl = schemaUnits(m, s.eps);                    // a less ductile material stretches less far
    const xEnd = BAR_X + len + dl;
    const half = (state.d * 1000 * D_PX_PER_MM) / 2;
    // fixed grip (left) and moving grip (right)
    el("rect", { class: "body", x: BAR_X - 70, y: BAR_Y - 46, width: 50, height: 92, rx: 4 }, barG);
    anchor(label(barG, "small c-muted"), "start").update(BAR_X - 70, BAR_Y + 66, Lb.exaggerated);
    for (let i = 0; i < 6; i++) el("line", { class: "line-thin c-pivot", x1: BAR_X - 70, y1: BAR_Y - 40 + i * 16, x2: BAR_X - 82, y2: BAR_Y - 30 + i * 16 }, barG);
    el("rect", { class: "body", x: xEnd + 20, y: BAR_Y - 46, width: 50, height: 92, rx: 4 }, barG);
    // the bar: shoulders in the grips, gauge length in the middle (necking: narrower in the centre, real section A)
    const mid = (BAR_X + xEnd) / 2;
    const hMid = half * Math.sqrt(s.A / s.A0);
    const shape = (x0, x1, h0, h1) => `${x0},${BAR_Y - h0} ${x1},${BAR_Y - h1} ${x1},${BAR_Y + h1} ${x0},${BAR_Y + h0}`;
    el("rect", { class: "body", x: BAR_X - 30, y: BAR_Y - half - 6, width: 30, height: 2 * half + 12 }, barG);
    el("rect", { class: "body", x: xEnd, y: BAR_Y - half - 6, width: 30, height: 2 * half + 12 }, barG);
    if (s.broken) {
      el("polygon", { class: "body", points: shape(BAR_X, mid - 8, half, hMid) }, barG);
      el("polygon", { class: "body", points: shape(mid + 8, xEnd, hMid, half) }, barG);
    } else {
      el("polygon", { class: "body", points: shape(BAR_X, mid, half, hMid) }, barG);
      el("polygon", { class: "body", points: shape(mid, xEnd, hMid, half) }, barG);
    }
    // gauge marks and lengths, on the bar axis
    el("line", { class: "line-thin c-distance", x1: BAR_X, y1: BAR_Y, x2: BAR_X + len, y2: BAR_Y }, barG);
    for (const xx of [BAR_X, BAR_X + len]) el("line", { class: "line-thin c-distance", x1: xx, y1: BAR_Y - 6, x2: xx, y2: BAR_Y + 6 }, barG);
    // a FIXED mark of the initial length L_0, all through the test (owner): a dimension line above the bar, and a dashed line
    // across the bar where its end was at the start; the bar goes past it by ΔL (and stays past it by ε_pp · L_0 once released)
    const yR = BAR_Y - 74;
    for (const xx of [BAR_X, BAR_X + len]) el("line", { class: "line-thin dashed c-distance", x1: xx, y1: yR - 8, x2: xx, y2: BAR_Y + half + 10 }, barG);
    arrow(barG, "thin c-distance", { head: 8, width: 7 }).update(BAR_X + len / 2, yR, BAR_X + 1, yR);
    arrow(barG, "thin c-distance", { head: 8, width: 7 }).update(BAR_X + len / 2, yR, BAR_X + len - 1, yR);
    label(barG, "small c-distance").update(BAR_X + len / 2, yR - 13, tag("L_0", U.q(L0, "mm", 0)));
    if (visible.dL) {
      el("line", { class: "line c-distance", x1: BAR_X + len, y1: BAR_Y, x2: xEnd, y2: BAR_Y }, barG);
      el("line", { class: "line-thin c-distance", x1: xEnd, y1: BAR_Y - 6, x2: xEnd, y2: BAR_Y + 6 }, barG);
      label(barG, "small c-distance").update(Math.max(BAR_X + len + 30, (BAR_X + len + xEnd) / 2), BAR_Y - half - 22, tag("ΔL", U.q(s.dL, "mm", 2)));
    }
    if (visible.d) {
      const xd = BAR_X + 46;
      el("line", { class: "line-thin c-distance", x1: xd, y1: BAR_Y - half, x2: xd, y2: BAR_Y + half }, barG);
      for (const yy of [BAR_Y - half, BAR_Y + half]) el("line", { class: "line-thin c-distance", x1: xd - 5, y1: yy, x2: xd + 5, y2: yy }, barG);
      label(barG, "small c-distance").update(xd + 4, BAR_Y - half - 14, tag("d", U.q(state.d, "mm", 0)));
    }
    // N: the testing machine pulls on both ends (traction)
    const Nmax = m.sU * s.A0;
    const nLen = s.N > 1 ? 20 + 40 * Math.min(1, s.N / Nmax) : 0;
    if (nLen) {
      arrow(barG, "c-normal").update(BAR_X - 76, BAR_Y, BAR_X - 76 - nLen, BAR_Y);
      arrow(barG, "c-normal").update(xEnd + 76, BAR_Y, xEnd + 76 + nLen, BAR_Y);
      // the value goes on the left arrow when the bar reaches the right edge
      const far = xEnd > W - 260;
      label(barG, "small c-normal").update(xEnd + 76 + nLen / 2, BAR_Y - 18, far ? "vec(N)" : tag("vec(N)", U.q(s.N, "force", 0)));
      anchor(label(barG, "small c-normal"), far ? "start" : "middle").update(far ? 10 : BAR_X - 76 - nLen / 2, far ? BAR_Y - 56 : BAR_Y - 18, far ? tag("vec(N)", U.q(s.N, "force", 0)) : "vec(N)");
    }
    // the material and the zone of the point, under the bar (the top right belongs to the zoom buttons)
    anchor(label(barG, "small c-stress"), "start").update(24, 263, `${Lb.materialNames[state.mat]} ; ${Lb.zone} : ${Lb.zones[s.zone]}`);
  }

  /* ---------- the stress–strain curve ---------- */
  function drawPlot(s) {
    plotG.replaceChildren();
    const k = (lastLs = ls());
    const m = MATERIALS[state.mat];
    const brittle = m.kind === "brittle";
    const X = scale === "schema" ? (e) => P.x0 + schema(m, Math.min(e, m.eR * 1.2)) * (P.x1 - P.x0)
      : (e) => P.x0 + (e / (scale === "detail" ? DETAIL : FULL)) * (P.x1 - P.x0);
    const Y = (sg) => P.y0 - (sg / P.sMax) * (P.y0 - P.y1);
    const inPlot = (e) => X(e) <= P.x1 + 0.5;
    const clipped = el("g", { "clip-path": "url(#hk-clip)" }, plotG);

    // zones, as in the course: elastic / plastic, then proportionality, yield, hardening, necking (light bands, arrows)
    const top = brittle ? [] : [["elastic", 0, m.eE], ["plastic", m.eE, m.eR]];
    const sub = brittle ? [] : [["proportional", 0, m.eP], ...(m.kind === "plateau" ? [["yield", m.eP, m.eY]] : []),
      ["hardening", m.kind === "plateau" ? m.eY : m.e02, m.eU], ["necking", m.eU, m.eR]];
    sub.forEach(([, a, b], i) => {
      const xa = X(a), xb = Math.min(X(b), P.x1);
      if (xa < P.x1) el("rect", { class: `zone zone-${i % 2}`, x: xa, y: P.y1, width: Math.max(0, xb - xa), height: P.y0 - P.y1 }, clipped);
    });
    const span = (row, y) => row.forEach(([z, a, b], i) => {
      const xa = X(a), xb = Math.min(X(b), P.x1);
      if (xa >= P.x1 - 2) return;
      const xm = (xa + xb) / 2;
      if (xb - xa > 14) {
        arrow(plotG, "thin c-muted", { head: 7, width: 6 }).update(xm, y, xa + 1, y);
        arrow(plotG, "thin c-muted", { head: 7, width: 6 }).update(xm, y, xb - 1, y);
      }
      // a narrow first (last) zone writes its name from its left (right) end, over the next zone's empty part
      const text = Lb.zoneNames[z], fits = xb - xa > text.length * 6.5;
      if (fits) label(plotG, "small c-muted").update(xm, y - 12, text);
      else if (i === 0) anchor(label(plotG, "small c-muted"), "start").update(xa + 2, y - 12, text);
      else if (i === row.length - 1) anchor(label(plotG, "small c-muted"), "end").update(xb, y - 12, text);
    });
    span(top, ZONE_Y[0]);
    span(sub, ZONE_Y[1]);
    // the borders of the zones, dashed, from the arrows down to the axis
    const borders = brittle ? [m.eR] : [...new Set([m.eP, m.eE, ...(m.eY ? [m.eY] : []), m.eU, m.eR])];
    for (const e of borders) if (inPlot(e)) el("line", { class: "line-thin dashed c-muted", x1: X(e), y1: brittle ? P.y1 : ZONE_Y[0] - 4, x2: X(e), y2: P.y0 }, plotG);

    // axes: σ = N / A_0 [MPa] (as in the course), ε = ΔL / L_0 [%]
    arrow(plotG, "thin c-guide", { head: 9, width: 8 }).update(P.x0, P.y0, P.x1 + 24, P.y0);
    arrow(plotG, "thin c-guide", { head: 9, width: 8 }).update(P.x0, P.y0, P.x0, P.y1 - 24);
    anchor(label(plotG, "small c-stress"), "start").update(8, P.y1 - 26, `σ = N / A_0 ${U.u("stress")}`);
    anchor(label(plotG, "small c-distance"), "end").update(P.x1 + 30, P.y0 + 46, `ε = ΔL / L_0 [%]${scale === "schema" ? ` ; ${Lb.notLinear}` : ""}`);
    // diagram: round values, those too close to the previous one (the axis is not linear) left out
    const ticks = scale === "schema" ? [0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.03, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3]
      .filter((e) => X(e) <= P.x1).filter(function (e) { const ok = X(e) - (this.x ?? P.x0) > 34 * k; if (ok) this.x = X(e); return ok; }, {})
      : [...Array(scale === "detail" ? 7 : 6)].map((_, i) => (i + 1) * (scale === "detail" ? 0.001 : 0.05));
    for (const e of ticks) {
      el("line", { class: "line-thin c-guide", x1: X(e), y1: P.y0, x2: X(e), y2: P.y0 + 5 }, plotG);
      label(plotG, "small c-muted").update(X(e), P.y0 + 17, num(e * 100, e < 0.001 ? 2 : e < 0.01 ? 1 : 0));
    }
    for (let sg = 100e6; sg <= P.sMax + 1; sg += 100e6) {
      el("line", { class: "line-thin c-guide", x1: P.x0 - 5, y1: Y(sg), x2: P.x0, y2: Y(sg) }, plotG);
      anchor(label(plotG, "small c-muted"), "end").update(P.x0 - 9, Y(sg), U.n(sg, "stress", 0));
    }

    // the curve: all of it faint, the part already travelled (up to the largest strain reached) solid
    const pts = (a, b, f = (e) => stressAt(state.mat, e).sigma) => {
      const out = [];
      for (let i = 0; i <= 300; i++) { const e = a + (b - a) * Math.pow(i / 300, 2.2); out.push(`${X(e).toFixed(1)},${Y(f(e)).toFixed(1)}`); }
      return out.join(" ");
    };
    // sampled piece by piece between the corners (end of the elastic line, end of the plateau), so the corners stay sharp
    const curve = (a, b, cls) => {
      if (b <= a) return;
      const knots = [a, ...[m.eP, m.eY].filter((k) => k && k > a && k < b), b];
      const points = knots.slice(1).map((k, i) => pts(knots[i], k)).join(" ");
      el("polyline", { class: cls, points, fill: "none" }, clipped);
    };
    curve(0, m.eR, "line c-stress hk-faint");
    curve(0, Math.min(s.peak, m.eR), "line c-stress");
    // the real stress N / A in the necking zone (dashed, as in the course), up to σ_r
    if (!brittle) {
      const real = (e) => realStressAt(state.mat, e);
      el("polyline", { class: "line dashed c-stress hk-faint", points: pts(m.eU, m.eR, real), fill: "none" }, clipped);
      if (s.peak > m.eU) el("polyline", { class: "line dashed c-stress", points: pts(m.eU, Math.min(s.peak, m.eR), real), fill: "none" }, clipped);
    }
    // the rupture: the end of the curve
    if (inPlot(m.eR)) el("circle", { class: "solid c-stress", cx: X(m.eR), cy: Y(m.sR0), r: 4 }, plotG);

    // the characteristic values, as in the course: dashed to the σ axis (name beside the axis), dashed to the ε axis
    const marks = brittle ? [["σ_u", m.sU, m.eR]]
      : [...(m.kind === "smooth" ? [["σ_p", m.sP, m.eP], ["σ_{0,2}", m.s02, m.e02]] : [["σ_e", m.sE, m.eE]]),
        ["σ_u", m.sU, m.eU], ["σ_r0", m.sR0, m.eR], ["σ_r", m.sR, m.eR]];
    // only the values whose point is on the plot; the names spread apart when values are close (σ_0,2, σ_u, σ_r0)
    const shown = marks.filter(([, , e]) => inPlot(e)).sort((p, q) => p[1] - q[1]);
    let last = Infinity;
    for (const [name, v, e] of shown) {
      el("line", { class: "line-thin dashed c-stress", x1: P.x0, y1: Y(v), x2: X(e), y2: Y(v) }, plotG);
      if (name === "σ_r") el("circle", { class: "solid c-stress", cx: X(e), cy: Y(v), r: 4 }, plotG);
      const y = Math.min(Y(v) - 10, last - 18 * k);
      last = y;
      anchor(label(plotG, "small c-stress"), "start").update(P.x0 + 6, y, tag(name, U.q(v, "stress", 0)));
    }
    const eMarks = brittle ? [["ε_r", m.eR]] : [["ε_e", m.eE], ["ε_u", m.eU], ["ε_r", m.eR]];
    // ε_e, ε_u low; ε_r higher, so ε_u and ε_r (close on the diagram axis) never overlap
    eMarks.forEach(([name, e], i) => {
      // near the right edge, written to the left of its line (never cut by the frame)
      const right = X(e) > P.x1 - 120;
      if (inPlot(e)) anchor(label(plotG, "small c-distance"), right ? "end" : "start").update(X(e) + (right ? -4 : 4), P.y0 - (i === 2 ? 12 + 18 * k : 12), tag(name, `${num(e * 100, e < 0.01 ? 2 : 0)} [%]`));
    });
    // aluminium: σ_0,2 is where the line of slope E drawn from ε = 0,2 [%] meets the curve
    if (m.kind === "smooth") el("line", { class: "line-thin dashed c-angle", x1: X(0.002), y1: P.y0, x2: X(m.e02 + 0.0004), y2: Y(m.E * (m.e02 + 0.0004 - 0.002)) }, clipped);

    // the slope E (start scale): σ = E · ε on the elastic line
    if (scale === "detail") {
      const e1 = m.eP * 0.3 || 0.0004, e2 = m.eP * 0.8 || 0.001;
      el("polyline", { class: "line-thin c-angle", points: `${X(e1)},${Y(m.E * e1)} ${X(e2)},${Y(m.E * e1)} ${X(e2)},${Y(m.E * e2)}`, fill: "none" }, plotG);
      anchor(label(plotG, "small c-angle"), "start").update(X(e2) + 8, Y(m.E * (e1 + e2) / 2), tag("E", U.q(m.E, "stress", 0)));
    }

    // unloading / reloading: the new elastic line (slope E) after a plastic strain, and ε_pp (the permanent strain)
    if (s.permanent > 1e-6 && (!s.onCurve || s.broken)) {
      const top = s.broken ? m.sR0 : stressAt(state.mat, s.peak).sigma, ePeak = s.broken ? m.eR : s.peak;
      el("line", { class: "line c-angle", x1: X(s.permanent), y1: P.y0, x2: X(ePeak), y2: Y(top) }, clipped);
      const xp = Math.min(X(s.permanent), P.x1);
      if (xp - P.x0 > 14) {
        arrow(plotG, "thin c-distance", { head: 7, width: 6 }).update((P.x0 + xp) / 2, P.y0 + 30, P.x0 + 1, P.y0 + 30);
        arrow(plotG, "thin c-distance", { head: 7, width: 6 }).update((P.x0 + xp) / 2, P.y0 + 30, xp - 1, P.y0 + 30);
      }
      anchor(label(plotG, "small c-distance"), "start").update(xp + 6, P.y0 + 30, tag("ε_pp", `${num(s.permanent * 100, 2)} [%]`));
    }

    // the qualities of a material, read on its curve (stiff / flexible, hard / soft, strong / weak, brittle / ductile)
    if (qualities) drawQualities(m, X, Y);

    // the point of the bar now: it moves on the curve while the bar is pulled, on the line of slope E when released
    if (!s.broken) {
      const cx = Math.min(X(s.eps), P.x1), cy = Y(s.sigma);
      el("line", { class: "line-thin dotted c-guide", x1: cx, y1: cy, x2: cx, y2: P.y0 }, plotG);
      el("line", { class: "line-thin dotted c-guide", x1: P.x0, y1: cy, x2: cx, y2: cy }, plotG);
      el("circle", { class: "solid c-stress hk-point", cx, cy, r: 7 }, plotG);
      const right = cx < P.x1 - 170;
      anchor(label(plotG, "small c-stress"), right ? "start" : "end").update(cx + (right ? 14 : -14), cy - 18, tag("σ", U.q(s.sigma, "stress", 0)));
    }
  }

  function drawQualities(m, X, Y) {
    const Q = Lb.qualityNames;
    const arrows = (x, y, dx, dy) => {
      arrow(plotG, "thin c-muted", { head: 7, width: 6 }).update(x, y, x + dx, y + dy);
      arrow(plotG, "thin c-muted", { head: 7, width: 6 }).update(x, y, x - dx, y - dy);
    };
    const text = (x, y, t, end = "middle") => anchor(label(plotG, "small c-muted"), end).update(x, y, t);
    // a value up or down: "a" above the arrow, "b" below
    const vertical = (x, y, a, b) => { arrows(x, y, 0, -20); text(x, y - 32, a); text(x, y + 34, b); };
    // stiffness: the angle α of the elastic line, tg α = E (steep: stiff; flat: flexible)
    const e1 = m.eP || 0.0008, ang = Math.atan2(Y(0) - Y(m.E * e1), X(e1) - X(0)), r = 34;
    el("path", { class: "line-thin c-muted", fill: "none", d: `M ${X(0) + r} ${Y(0)} A ${r} ${r} 0 0 0 ${X(0) + r * Math.cos(ang)} ${Y(0) - r * Math.sin(ang)}` }, plotG);
    text(X(0) + (r + 9) * Math.cos(ang / 2), Y(0) - (r + 9) * Math.sin(ang / 2) + 4, "α");
    text(X(0) + r + 22, Y(0) - 44, `tg α = E : ${Q.stiff} ↔ ${Q.flexible}`, "start");
    if (m.kind !== "brittle") vertical(m.eY ? X(m.eY) - 40 : X(m.eE) + 60, Y(m.sE), Q.hard, Q.soft);   // hardness: σ_e up or down (end of the plateau, clear of the σ names)
    vertical(X(m.eU) - 30, Y(m.sU), Q.strong, Q.weak);                               // strength: σ_u up or down
    // ductility: ε_r to the left (brittle) or to the right (ductile)
    const xr = Math.min(X(m.eR), P.x1 - 60), yr = Y(m.sR0 * 0.6);
    arrows(xr, yr, 22, 0);
    text(xr - 30, yr + 4, Q.brittle, "end");
    text(xr + 30, yr + 4, Q.ductile, "start");
  }

  /* ---------- formulas ---------- */
  function formulas(s) {
    const m = MATERIALS[state.mat];
    const span = (cls, t) => `<span class="${cls}">${names(t)}</span>`;
    const res = (cls, v, u) => `<span class="result">= ${span(`num ${cls}`, v)} <span class="unit">${u}</span></span>`;
    const note = (t) => `<span class="formula-note">${rich(t)}</span>`;
    const epsTxt = num(s.eps, 5);
    const A0 = U.n(s.A0, "area", 1);
    // always the same rows (no layout shift): ε, A_0, σ = N / A_0, Hooke, real stress, ε_pp
    const hooke = s.zone === "elastic"
      ? `${span("c-stress", "σ")} = ${span("c-angle", "E")} · ${span("c-distance", "ε")} = ${U.n(s.E, "stress", 0)} · ${epsTxt} ${res("c-stress", U.n(s.sigma, "stress", 0), U.u("stress"))}`
      : note(s.zone === "unloaded" ? Lb.unloadedRow : s.broken ? Lb.brokenRow : Lb.notHookeRow);
    const real = s.broken
      ? `${span("c-stress", "σ_r")} = ${span("c-normal", "N_r")} / A_r = ${U.n(s.Nr, "force", 0)} / ${U.n(s.A, "area", 1)} ${res("c-stress", U.n(m.sR, "stress", 0), U.u("stress"))}`
      : s.A < s.A0 - 1e-12 && s.N > 0
        ? `${span("c-stress", Lb.realName)} = ${span("c-normal", "N")} / A = ${U.n(s.N, "force", 0)} / ${U.n(s.A, "area", 1)} ${res("c-stress", U.n(s.sigmaTrue, "stress", 0), U.u("stress"))}`
        : note(Lb.realHint);
    const nominal = s.broken
      ? `${span("c-stress", "σ_r0")} = ${span("c-normal", "N_r")} / ${names("A_0")} = ${U.n(s.Nr, "force", 0)} / ${A0} ${res("c-stress", U.n(m.sR0, "stress", 0), U.u("stress"))}`
      : `${span("c-stress", "σ")} = ${span("c-normal", "N")} / ${names("A_0")} = ${U.n(s.N, "force", 0)} / ${A0} ${res("c-stress", U.n(s.sigma, "stress", 0), U.u("stress"))}`;
    calc.innerHTML = `
      <div class="formula">
        <span class="formula-row">${span("c-distance", "ε")} = ${span("c-distance", "ΔL")} / ${span("c-distance", "L_0")} = ${U.n(s.dL, "mm", 2)} / ${U.n(L0, "mm", 0)} ${res("c-distance", epsTxt, "[ø]")}</span>
        <span class="formula-row">${names("A_0")} = π · ${span("c-distance", "d")}² / 4 = π · ${U.n(state.d, "mm", 0)}² / 4 ${res("", A0, U.u("area"))}</span>
        <span class="formula-row">${nominal}</span>
        <span class="formula-row">${hooke}</span>
        <span class="formula-row">${real}</span>
        <span class="formula-row">${span("c-distance", "ε_pp")} ${s.permanent > 1e-6 ? `${res("c-distance", num(s.permanent * 100, 2), "[%]")}` : note(Lb.permanentHint)}</span>
      </div>
      <p class="formula-note">${Lb.zone} : <span class="c-stress">${Lb.zones[s.zone]}</span></p>`;
  }

  lesson.go(lesson.index);
  return { svg };
}

const slider = (key, text, min, max, step, show) => sliderHTML({ id: `hk-${key}`, text, min, max, step, show });

export { epsFromPos, posFromEps, schema, schemaUnits };
