// F = m · a along a straight line: a block pushed on the floor, a car, a bike. A driving force, friction and air
// resistance act on the object; their sum ΣF gives the acceleration a = ΣF / m, and a changes the velocity v.
// The three quantities are drawn apart, each with its own arrow (rule 10b): v⃗ classic (filled head), a⃗ two parallel
// strokes, forces open heads, the resultant ΣF⃗ hollow (a summary of the forces). Graphs ΣF(t), a(t), v(t) under the road
// show that ΣF and a always have the same shape, while v is another story (MRU: v constant, a = 0, ΣF = 0).

import { el, arrow, hollowArrow, label, anchor, autoScaleLabels } from "../../lib/svg.js";
import { animation } from "../../lib/anim.js";
import { segmented, sliderHTML, labelsChoice, labelsName, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { makeTag } from "../../lib/labels.js";
import { signed } from "../../lib/signs.js";
import { frac } from "../../lib/mathhtml.js";
import { createLesson } from "../../lib/lesson.js";
import { OBJECTS, simulate, motionKind } from "./physics.js";

const W = 800;
const GY = 196;                         // the road
const X0 = 70, X1 = 760;                // the road from x = 0 to the farthest point reached in the duration shown
const ROAD_H = 270, PANEL_H = 84, PANEL_GAP = 30, H_FULL = ROAD_H + 3 * (PANEL_H + PANEL_GAP) + 40;
const SIZES = { block: { w: 58, h: 42 }, car: { w: 104, h: 46 }, bike: { w: 78, h: 62 } };
const LANE = 200;                       // comparing: the road of situation B, this much under the road of A
const CAP = 300;                        // no arrow longer than this [px]
// the largest value of the experiment (A and B together) gets a LONG arrow, so lengthening and shortening are well seen
const LONG = { v: 190, F: 170, a: 140 };

export function createNewtonScene({ layout, scene, rich, names, units: U, ui, params, startStep, onStep }) {
  const L = scene.labels;
  let object = "block";
  // two situations A and B (owner, 2026-12-05: "compare two situations where one parameter changes"); the sliders set the
  // chosen one; both are drawn on the same scales, fitted live to the two together
  const sits = { A: {}, B: {} };        // m, F, f, c, v0, T
  let compare = false, sel = "A", p = sits.A, linked = false;   // linked: a slider sets A and B together
  const show = { v: true, a: true, sum: true, F: true, f: true, c: true };
  let images = "off", graphs = true, signMode = "magnitude";
  let labelMode = params?.get("labels") || "names";
  let tag = makeTag(labelMode);
  let runs = { A: [], B: [] }, samples = [], i = 0, speed = 1, scale = null;
  const anim = animation((dt) => {
    i = Math.min(samples.length - 1, idx(samples[i].t + dt * speed));
    if (i >= samples.length - 1) anim.halt();
    update();
  });

  /* ---------- drawing ---------- */
  const roadH = () => ROAD_H + (compare ? LANE + 12 : 0);
  const H = () => roadH() + (graphs ? H_FULL - ROAD_H : 0);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H()}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg, { max: 1.3 });
  const road = el("g", {}, svg);
  const dyn = el("g", {}, svg);
  const graphG = el("g", {}, svg);
  // legend (rule 10b): three kinds of arrows share the drawing, each named
  const legend = el("g", {}, svg);
  const LX = 40;                        // top left: the zoom buttons take the top right
  arrow(legend, "c-velocity", { head: 11, width: 10 }).update(LX, 18, LX + 40, 18);
  anchor(label(legend, "small c-velocity"), "start").update(LX + 50, 18, L.legendVelocity);
  arrow(legend, "c-accel", { head: 11, width: 12, double: true }).update(LX, 40, LX + 40, 40);
  anchor(label(legend, "small c-accel"), "start").update(LX + 50, 40, L.legendAccel);
  arrow(legend, "c-force", { head: 11, width: 14, open: true }).update(LX, 62, LX + 40, 62);
  anchor(label(legend, "small c-force"), "start").update(LX + 50, 62, L.legendForce);
  hollowArrow(legend, "c-net").update(LX, 84, LX + 40, 84, 10);
  anchor(label(legend, "small c-net"), "start").update(LX + 50, 84, L.legendSum);
  const zoom = makeZoomable(svg, { stage: layout.stage, labels: ui });

  /* ---------- display choices ---------- */
  const check = (id, html) => `<label class="pj-check"><input type="checkbox" id="nw-${id}" checked><span>${html}</span></label>`;
  const showRow = document.createElement("div");
  showRow.className = "control-row";
  showRow.innerHTML = `<div class="control-label"><span>${L.show}</span></div>
    <div class="pj-checks">${check("v", `<span class="c-velocity">${names("vec(v)")}</span>`)}${check("a", `<span class="c-accel">${names("vec(a)")}</span>`)}${check("sum", `<span class="c-net">${names("Σvec(F)")}</span>`)}</div>`;
  for (const k of ["v", "a", "sum"]) showRow.querySelector(`#nw-${k}`).addEventListener("change", (e) => { show[k] = e.target.checked; update(); });
  const imagesCtl = segmented({
    label: L.images, options: [{ value: "off", text: L.imagesOff }, { value: "pos", text: L.imagesPos }], value: images,
    onChange: (v) => { images = v; update(); },
  });
  const graphsCtl = segmented({
    label: L.graphs, options: [{ value: "on", text: L.shown }, { value: "off", text: L.hidden }], value: "on",
    onChange: (v) => { graphs = v === "on"; zoom.resize(W, H()); update(); },
  });
  const signsCtl = segmented({
    label: ui.signs, options: [{ value: "magnitude", text: ui.signsMagnitude }, { value: "axes", text: ui.signsAxes }], value: signMode,
    onChange: (v) => { signMode = v; update(); },
  });
  const labelsCtl = labelsChoice(ui, { value: labelMode, onChange: (v) => { labelMode = v; tag = makeTag(v); update(); } });
  layout.presentation.append(showRow, imagesCtl.el, graphsCtl.el, signsCtl.el, labelsCtl.el);
  layout.onDisplay(() => update());

  /* ---------- controls ---------- */
  const objectCtl = segmented({
    label: L.object, options: ["block", "car", "bike"].map((v) => ({ value: v, text: L.objects[v] })), value: object,
    onChange: (v) => { setObject(v); resimulate(true); i = 0; update(); },
  });
  // compare: B starts as a copy of A, and the sliders go to B (change one parameter, see what it does)
  const compareCtl = segmented({
    label: L.situations, options: [{ value: "one", text: L.sitOne }, { value: "two", text: L.sitTwo }], value: "one",
    onChange: (v) => { setCompare(v === "two"); resimulate(true); update(); },
  });
  const selCtl = segmented({
    label: L.setting, options: [{ value: "A", text: "A" }, { value: "B", text: "B" }], value: "A",
    onChange: (v) => { if (compare) { sel = v; p = sits[v]; samples = runs[v]; } update(); },
  });
  // "link": the slider moved sets that parameter in A and B (the other differences stay)
  selCtl.el.insertAdjacentHTML("beforeend", `<label class="pj-check nw-link"><input type="checkbox" id="nw-link"><span>${L.link}</span></label>`);
  selCtl.el.querySelector("#nw-link").addEventListener("change", (e) => { linked = e.target.checked; });
  // copy every setting of one situation into the other
  const copyRow = document.createElement("div");
  copyRow.className = "control-row nw-copy";
  copyRow.innerHTML = `<div class="control-label"><span>${L.copy}</span></div>
    <div class="nw-copy-btns"><button class="btn" type="button" data-copy="AB">A → B</button><button class="btn" type="button" data-copy="BA">B → A</button></div>`;
  copyRow.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => {
    const [from, to] = b.dataset.copy;
    Object.assign(sits[to], sits[from]); resimulate(); update();
  }));
  const playRow = document.createElement("div");
  playRow.className = "control-row pj-play";
  playRow.innerHTML = `<button class="btn btn-primary pj-play-btn" type="button" id="nw-play"></button>`;
  const speedCtl = segmented({
    label: L.speed, options: L.speeds.map((text, k) => ({ value: String([1, 0.5, 0.25][k]), text })), value: "1",
    onChange: (v) => { speed = +v; },
  });
  playRow.append(speedCtl.el.querySelector(".segmented"));
  const box = document.createElement("div");
  layout.controls.append(objectCtl.el, compareCtl.el, selCtl.el, copyRow, playRow, box);
  const $ = (s) => layout.controls.querySelector(s);
  const KEYS = ["m", "F", "f", "c", "v0"];
  const DIMS = { m: "mass", F: "force", f: "force", c: "drag", v0: "velocity" };
  const NAMES = { m: "m", F: "F_mot", f: "F_frott", c: "c", v0: "v_0" };
  const CHECK = { F: true, f: true, c: true };
  function buildSliders() {
    const o = OBJECTS[object];
    box.innerHTML = sliderHTML({ id: "nw-t", text: L.sliders.t, min: 0, max: o.T, step: 0.02 })
      + KEYS.map((k) => sliderHTML({ id: `nw-${k}`, text: names(L.sliders[k]), min: o[k][1], max: o[k][2], step: o[k][3], show: CHECK[k] ? ui.showOnDrawing : undefined, def: o[k][0], factor: U.v(1, DIMS[k]) })).join("");
    $("#nw-t").addEventListener("input", (e) => { stop(); i = idx(+e.target.value); update(); });
    for (const k of KEYS) {
      $(`#nw-${k}`).addEventListener("input", (e) => { p[k] = +e.target.value; if (compare && linked) sits.A[k] = sits.B[k] = p[k]; resimulate(); update(); });
      if (CHECK[k]) { $(`#nw-${k}-show`).checked = show[k]; $(`#nw-${k}-show`).addEventListener("change", (e) => { show[k] = e.target.checked; update(); }); }
    }
  }
  function setObject(v) {
    object = v;
    const o = OBJECTS[v];
    for (const q of [sits.A, sits.B]) { for (const k of KEYS) q[k] = o[k][0]; q.T = o.T; }
    buildSliders();
  }
  function setCompare(on) {
    if (on && !compare) Object.assign(sits.B, sits.A);
    compare = on; sel = on ? "B" : "A"; p = sits[sel];
    zoom.resize(W, H());
  }
  $("#nw-play").addEventListener("click", () => (anim.playing ? stop() : play()));

  /* ---------- formulas ---------- */
  const why = document.createElement("div");
  why.className = "nw-why";
  why.innerHTML = L.three.map((t) => `<p class="formula-note">${rich(t)}</p>`).join("");
  const calc = document.createElement("div");
  layout.formulas.append(definitionsBox(ui, L.defs, rich), why, calc);

  /* ---------- steps ---------- */
  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (step, k) => { onStep?.(k); enter(step); },
  });
  function enter(step) {
    const s = step.setup || {};
    stop();
    setObject(s.object || "block");
    compare = false; setCompare(false);
    Object.assign(sits.A, s.params || {});
    if (s.compare) { setCompare(true); Object.assign(sits.B, s.paramsB || {}); }
    if (s.images) images = s.images;
    resimulate(true);
    i = 0;
    update();
  }

  /* ---------- time ---------- */
  const idx = (t) => Math.max(0, Math.min(samples.length - 1, Math.round(t / 0.02)));
  // both situations (same object, same duration: the same time index); the scales fit the two together, live
  // Scales: comparing A and B, fitted live to the two (they share it: the comparison is on the drawing). One situation:
  // fitted when it starts (step, object, back to A only) and then KEPT while a slider moves, so a change shows (owner,
  // 2026-12-05: twice the mass, same force: the a⃗ arrow halves); refitted only when something would leave the drawing.
  function resimulate(refit = false) {
    const t = samples[i]?.t ?? 0;
    runs = { A: simulate(sits.A), B: compare ? simulate(sits.B) : [] };
    samples = runs[sel];
    i = idx(t);
    const all = [...runs.A, ...runs.B];
    if (refit || compare || !scale || overflows(all)) scale = fitScale(all);
  }
  function overflows(all) {
    const { KV, KF, KA, xMax, graph } = scale;
    const out = (v, [lo, hi]) => v > hi + 1e-9 || v < lo - 1e-9;
    return all.some((q) => q.x > xMax * 0.92 || q.v * KV > CAP || Math.max(q.F, q.fr, q.air, Math.abs(q.sum)) * KF > CAP || Math.abs(q.a) * KA > CAP
      || out(q.sum, graph.sum) || out(q.a, graph.a) || out(q.v, graph.v));
  }
  // the scales that fit this experiment: the farther object ends at about 3/4 of the road, the largest v, force and a get long arrows
  function fitScale(all) {
    const samples = all;
    const xEnd = Math.max(...samples.map((q) => q.x));
    const max = (f) => Math.max(1e-9, ...samples.map(f));
    const o = OBJECTS[object];
    const vMax = max((q) => q.v), FMax = max((q) => Math.max(q.F, q.fr, q.air, Math.abs(q.sum))), aMax = max((q) => Math.abs(q.a));
    const nice = (x) => { if (x <= 1e-9) return 0; const p10 = 10 ** Math.floor(Math.log10(x)); return [1, 2, 2.5, 5, 10].map((k) => k * p10).find((v) => v >= x * 0.999); };
    const lim = (f) => { const vals = samples.map(f); let hi = nice(Math.max(0, ...vals)), lo = -nice(-Math.min(0, ...vals)); if (hi - lo < 1e-9) { hi = 1; lo = 0; } return [lo, hi]; };
    const KV = LONG.v / (vMax > 1e-6 ? vMax : o.vRef), KF = LONG.F / (FMax > 1e-6 ? FMax : o.FRef), KA = LONG.a / (aMax > 1e-6 ? aMax : o.aRef);
    // room on the left of x = 0 for the arrows that point backwards (braking)
    const back = Math.max(0, ...samples.map((q) => Math.max(q.fr * KF, q.air * KF, -q.sum * KF, -q.a * KA)));
    return {
      xMax: Math.max(xEnd * 1.4, object === "block" ? 10 : 50), x0: Math.min(360, Math.max(X0, back + 16)), KV, KF, KA,
      graph: { sum: lim((q) => q.sum), a: lim((q) => q.a), v: lim((q) => q.v) },
    };
  }
  function play() { if (i >= samples.length - 1) i = 0; anim.start(); update(); }
  function stop() { if (anim.playing) { anim.halt(); update(); } }

  /* ---------- update ---------- */
  const X = (x) => scale.x0 + (x / scale.xMax) * (X1 - scale.x0);
  const val = (x, dim, dec) => (signMode === "axes" ? `${signed(x, U.n(x, dim, dec))} ${U.u(dim)}` : U.q(Math.abs(x), dim, dec));
  function update() {
    const s = samples[i], o = OBJECTS[object];
    objectCtl.set(object); compareCtl.set(compare ? "two" : "one"); selCtl.set(sel); selCtl.setDisabled(!compare);
    $("#nw-link").disabled = !compare; copyRow.querySelectorAll("button").forEach((b) => { b.disabled = !compare; });
    imagesCtl.set(images); graphsCtl.set(graphs ? "on" : "off"); signsCtl.set(signMode);
    $("#nw-play").textContent = anim.playing ? L.pause : L.play;
    $("#nw-t").max = String(o.T); $("#nw-t").value = String(s.t);
    $("#nw-t-out").innerHTML = names(`t = ${U.q(s.t, "time", 2)}`);
    const dec = { m: 0, F: 0, f: 0, c: 2, v0: 1 };
    for (const k of KEYS) { $(`#nw-${k}`).value = p[k]; $(`#nw-${k}-out`).innerHTML = names(`${NAMES[k]} = ${U.q(p[k], DIMS[k], dec[k])}`); }
    layout.setSummary([
      `${L.images} : ${images === "pos" ? L.imagesPos : L.imagesOff}`,
      `${L.graphs} : ${graphs ? L.shown : L.hidden}`,
      signMode === "axes" ? ui.signsAxes : ui.signsMagnitude,
      `${ui.labels} : ${labelsName(ui, labelMode)}`,
    ].join(" ; "));
    road.replaceChildren(); dyn.replaceChildren();
    const lanes = compare ? [["A", GY], ["B", GY + LANE]] : [["A", GY]];
    for (const [k, G] of lanes) {
      drawRoad(G);
      if (compare) anchor(label(road, "nw-lane"), "start").update(12, G - 26, k);
      drawObject(runs[k][i], runs[k], sits[k], G);
    }
    graphG.setAttribute("transform", `translate(0 ${roadH() - ROAD_H})`);
    graphG.replaceChildren();
    if (graphs) drawGraphs();
    formulas(s);
    const kind = motionKind(s, p);
    const B = compare ? Object.fromEntries(Object.entries(sits.B).map(([k, v]) => [`${k}B`, v])) : {};
    lesson.update({
      object, t: s.t, tFrac: s.t / o.T, v: s.v, a: s.a, sumF: s.sum, absSumF: Math.abs(s.sum), absA0: Math.abs(samples[0].a),
      started: samples.at(-1).v > 0.01, kind, compare, ...sits.A, ...B,
    });
  }

  function drawRoad(GY) {
    el("line", { class: "ground", x1: 10, y1: GY, x2: W - 10, y2: GY }, road);
    // the distance ruler under the road, in round steps
    const target = scale.xMax / 6, pow = 10 ** Math.floor(Math.log10(target));
    const step = [1, 2, 5, 10].map((k) => k * pow).find((v) => v >= target);
    for (let x = 0; x <= scale.xMax + 1e-9; x += step) {
      el("line", { class: "line-thin c-guide", x1: X(x), y1: GY, x2: X(x), y2: GY + 5 }, road);
      label(road, "small c-muted").update(X(x), GY + 16, U.n(x, "length", 0));
    }
    anchor(label(road, "small c-muted"), "end").update(W - 10, GY + 34, `x ${U.u("length")}`);
  }

  // the object at x (fixed size on the screen, not to scale)
  function shape(g, kind, cx, ghost, GY) {
    const { w, h } = SIZES[kind];
    const cls = ghost ? "nw-ghost" : "body";
    if (kind === "block") {
      el("rect", { class: cls, x: cx - w / 2, y: GY - h, width: w, height: h, rx: 4 }, g);
      if (!ghost) label(g, "small c-muted").update(cx, GY - h / 2, "m");
    } else if (kind === "car") {
      el("path", { class: cls, d: `M ${cx - w / 2} ${GY - 12} L ${cx - w / 2} ${GY - 30} L ${cx - w / 4} ${GY - 32} L ${cx - w / 8} ${GY - h} L ${cx + w / 5} ${GY - h} L ${cx + w / 3} ${GY - 30} L ${cx + w / 2} ${GY - 26} L ${cx + w / 2} ${GY - 12} Z` }, g);
      for (const dx of [-w / 3, w / 3]) el("circle", { class: ghost ? "nw-ghost" : "nw-wheel", cx: cx + dx, cy: GY - 10, r: 10 }, g);
    } else {
      for (const dx of [-24, 24]) el("circle", { class: ghost ? "nw-ghost" : "nw-tyre", cx: cx + dx, cy: GY - 15, r: 15 }, g);
      el("polyline", { class: ghost ? "nw-ghost" : "nw-frame", points: `${cx - 24},${GY - 15} ${cx - 4},${GY - 15} ${cx + 10},${GY - 40} ${cx - 12},${GY - 40} ${cx - 4},${GY - 15}`, fill: "none" }, g);
      el("line", { class: ghost ? "nw-ghost" : "nw-frame", x1: cx + 10, y1: GY - 40, x2: cx + 24, y2: GY - 15 }, g);
      if (!ghost) {
        el("line", { class: "nw-frame", x1: cx - 10, y1: GY - 42, x2: cx - 4, y2: GY - 58 }, g);
        el("circle", { class: "body", cx: cx - 2, cy: GY - h + 2, r: 5 }, g);
      }
    }
  }

  function drawObject(s, samples, p, GY) {
    const o = OBJECTS[object], { w, h } = SIZES[object];
    const { KV, KF, KA } = scale;
    const len = (x, k, x0 = cx) => Math.max(-CAP, Math.max(8 - x0, Math.min(CAP, Math.min(W - 8 - x0, x * k))));
    // the object every Δt (multi-flash photo): equal steps = MRU, growing steps = speeding up
    if (images === "pos") {
      const dt = o.T / 10;
      for (let t = 0; t < s.t - 1e-6; t += dt) {
        const q = samples[idx(t)];
        shape(dyn, object, X(q.x), true, GY);
        el("line", { class: "line-thin c-velocity", x1: X(q.x), y1: GY - 4, x2: X(q.x), y2: GY + 4 }, dyn);
      }
    }
    const cx = X(s.x), cy = GY - h / 2, top = GY - h;
    // beyond the road (never with fitted scales; kept as a guard): a mark at the edge says where it is
    if (cx > W - 20) {
      arrow(dyn, "thin c-muted", { head: 9, width: 9 }).update(W - 60, GY - 24, W - 14, GY - 24);
      anchor(label(dyn, "small c-muted"), "end").update(W - 14, GY - 42, `x = ${U.q(s.x, "length", 0)}`);
      return;
    }
    shape(dyn, object, cx, false, GY);
    // a name beyond the tip, or above it near the right edge (never cut)
    const place = (tip, y, right, below = false) => (right && tip > W - 150 ? { x: tip, y: y + (below ? 13 : -13), a: "end" }
      : !right && tip < 120 ? { x: tip, y: y + (below ? 13 : -13), a: "start" }
      : { x: tip + (right ? 8 : -8), y, a: right ? "start" : "end" });
    const k15 = 11;
    // forces (open heads, rule 10b): the driving force at the centre, friction at the contact, the air at the centre
    const force = (key, cls, name, x0, y0, value, sideUp) => {
      if (!show[key] || Math.abs(value) < 1e-9) return;
      const l = len(value, KF);
      arrow(dyn, cls, { head: 12, width: 16, open: true }).update(x0, y0, x0 + l, y0);
      el("circle", { class: `solid ${cls}`, cx: x0, cy: y0, r: 2 }, dyn);
      const q = place(x0 + l, y0 + (sideUp ? -k15 * 0.6 : k15 * 2.7), l >= 0, !sideUp);   // friction: under the ruler's numbers
      anchor(label(dyn, `small ${cls}`), q.a).update(q.x, q.y, tag(`vec(${name})`, val(value, "force", 0)));
    };
    force("F", "c-force", "F_mot", cx, cy, s.F, true);
    force("f", "c-bending", "F_frott", cx, GY, -s.fr, false);
    force("c", "c-bending", "F_air", cx, cy - 10, -s.air, true);
    // the resultant (a summary of the forces, not one more force): hollow, under the road
    if (show.sum) {
      const l = len(s.sum, KF), y = GY + 52;
      if (Math.abs(l) >= 2) hollowArrow(dyn, "c-net").update(cx, y, cx + l, y, 12);
      else el("circle", { class: "solid c-net", cx, cy: y, r: 3 }, dyn);
      const q = place(cx + l, y, l >= 0, true);   // under its tip when it is cut short: never on the friction's name
      anchor(label(dyn, "small c-net"), q.a).update(q.x, q.y, tag("Σvec(F)", val(s.sum, "force", 0)));
    }
    // the velocity and the acceleration above the object: two other quantities, two other arrows
    if (show.v) {
      const l = len(s.v, KV), y = top - 16;
      if (l >= 1) arrow(dyn, "c-velocity", { head: 12, width: 11 }).update(cx, y, cx + l, y);
      const q = place(cx + Math.max(l, 0), y, true);
      anchor(label(dyn, "small c-velocity"), q.a).update(q.x, q.y, tag("vec(v)", val(s.v, "velocity", 1)));
    }
    if (show.a) {
      const l = len(s.a, KA), y = top - 44;
      if (Math.abs(l) >= 1) arrow(dyn, "c-accel", { head: 12, width: 13, double: true }).update(cx, y, cx + l, y);
      const q = place(cx + l, y, l >= 0);
      anchor(label(dyn, "small c-accel"), q.a).update(q.x, q.y, tag("vec(a)", val(s.a, "accel", 2)));
    }
  }

  // ΣF(t), a(t), v(t): ΣF and a always have the same shape (a = ΣF / m); v grows where a > 0, stays where a = 0
  function drawGraphs() {
    const o = OBJECTS[object], s = runs.A[i];
    const both = compare ? [["A", runs.A, ""], ["B", runs.B, " dashed"]] : [["A", runs.A, ""]];
    const gx = (t) => X0 + (t / o.T) * (X1 - X0);
    const series = [
      { key: "sum", cls: "c-net", name: "ΣF", dim: "force", get: (q) => q.sum },
      { key: "a", cls: "c-accel", name: "a", dim: "accel", get: (q) => q.a },
      { key: "v", cls: "c-velocity", name: "v", dim: "velocity", get: (q) => q.v },
    ];
    series.forEach((ser, n) => {
      const top = ROAD_H + n * (PANEL_H + PANEL_GAP) + 16, bottom = top + PANEL_H;
      // round limits for A and B together (fitScale): the two curves compare
      const [lo, hi] = scale.graph[ser.key], pad = 0;
      const gy = (v) => bottom - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (bottom - top);
      el("rect", { class: "nw-plot", x: X0, y: top, width: X1 - X0, height: PANEL_H }, graphG);
      el("line", { class: "line-thin c-guide", x1: X0, y1: gy(0), x2: X1, y2: gy(0) }, graphG);
      anchor(label(graphG, `small ${ser.cls}`), "start").update(X0 + 4, top - 9, `${ser.name}(t) ${U.u(ser.dim)}`);
      if (compare && n === 0) {   // which curve is which: A solid, B dashed
        for (const [k, x, d] of [["A", X1 - 150, ""], ["B", X1 - 60, " dashed"]]) {
          el("line", { class: `nw-curve c-muted${d}`, x1: x, y1: top - 9, x2: x + 30, y2: top - 9 }, graphG);
          anchor(label(graphG, "small c-muted"), "start").update(x + 36, top - 9, k);
        }
      }
      for (const v of [hi - pad, lo < 0 ? lo + pad : null].filter((v) => v !== null && Math.abs(v) > 1e-9)) {
        el("line", { class: "line-thin c-guide", x1: X0 - 4, y1: gy(v), x2: X0, y2: gy(v) }, graphG);
        anchor(label(graphG, "small c-muted"), "end").update(X0 - 6, gy(v), U.n(v, ser.dim, ser.dim === "force" ? 0 : 1));
      }
      anchor(label(graphG, "small c-muted"), "end").update(X0 - 6, gy(0), "0");
      for (const [, run, d] of both) {
        const pts = run.map((q) => `${gx(q.t).toFixed(1)},${gy(ser.get(q)).toFixed(1)}`);
        el("polyline", { class: `line-thin ${ser.cls}${d}`, points: pts.join(" "), fill: "none", opacity: 0.45 }, graphG);
        el("polyline", { class: `nw-curve ${ser.cls}${d}`, points: pts.slice(0, i + 1).join(" "), fill: "none" }, graphG);
        el("circle", { class: `solid ${ser.cls}`, cx: gx(run[i].t), cy: gy(ser.get(run[i])), r: 4 }, graphG);
      }
    });
    const last = ROAD_H + 3 * (PANEL_H + PANEL_GAP) - PANEL_GAP + 16;
    el("line", { class: "line-thin dotted c-guide", x1: gx(s.t), y1: ROAD_H + 16, x2: gx(s.t), y2: last }, graphG);
    for (let t = 0; t <= o.T + 1e-9; t += o.T / 5) label(graphG, "small c-muted").update(gx(t), last + 12, U.n(t, "time", 0));
    anchor(label(graphG, "small c-muted"), "end").update(W - 10, last + 30, `t ${U.u("time")}`);
  }

  function formulas(s) {
    const sp = (cls, t) => `<span class="${cls}">${names(t)}</span>`;
    const v = (cls, t) => sp(`num ${cls}`, t);
    const row = (html) => `<span class="formula-row">${html}</span>`;
    const res = (cls, x, dim, dec) => `<span class="result">= ${v(cls, signMode === "axes" ? signed(x, U.n(x, dim, dec)) : U.n(x, dim, dec))} <span class="unit">${U.u(dim)}</span></span>`;
    const F = sp("c-force", "F_mot"), Fr = sp("c-bending", "F_frott"), Fa = sp("c-bending", "F_air"), S = sp("c-net", "ΣF");
    const n = (x, dim, dec) => U.n(x, dim, dec);
    const pr = (x, dim, dec) => (x < -1e-9 ? `(${n(x, dim, dec)})` : n(x, dim, dec));
    const sumRow = signMode === "axes"
      ? row(`${S} = ${F} + ${Fr} + ${Fa} = ${n(s.F, "force", 0)} + ${pr(-s.fr, "force", 0)} + ${pr(-s.air, "force", 0)} ${res("c-net", s.sum, "force", 0)}`)
      : row(`${S} = ${F} − ${Fr} − ${Fa} = ${n(s.F, "force", 0)} − ${n(s.fr, "force", 0)} − ${n(s.air, "force", 0)} ${res("c-net", s.sum, "force", 0)}`);
    const kind = motionKind(s, p);
    const kindText = rich(L.kinds[kind].replace("{a}", U.q(Math.abs(s.a), "accel", 2)).replace("{dv}", U.q(Math.abs(s.a), "velocity", 2)));
    const head = compare ? `<p class="formula-note">${L.calcFor} ${sel}</p>` : "";
    const cmp = compare ? ["A", "B"].map((k) => { const q = runs[k][i];
      return row(`${k} : ${sp("c-accel", "a")} ${res("c-accel", q.a, "accel", 2)} ; ${sp("c-velocity", "v")} ${res("c-velocity", q.v, "velocity", 2)} ; x ${res("c-distance", q.x, "length", 1)}`); }).join("") : "";
    calc.innerHTML = `${head}<div class="formula nw-formula">
      ${row(`${Fa} = c · v² = ${n(p.c, "drag", 2)} · ${n(s.v, "velocity", 2)}² ${res("c-bending", s.air, "force", 1)}`)}
      ${row(s.still ? `${Fr} = ${F} <span class="formula-note">${rich(L.staticNote)}</span>` : `${Fr} ${res("c-bending", s.fr, "force", 0)}`)}
      ${sumRow}
      ${row(`${sp("c-accel", "a")} = ${frac(S, "m")} = ${frac(signMode === "axes" ? signed(s.sum, n(s.sum, "force", 0)) : n(s.sum, "force", 0), n(p.m, "mass", 0))} ${res("c-accel", s.a, "accel", 2)}`)}
      ${row(`${sp("c-velocity", "v")} ${res("c-velocity", s.v, "velocity", 2)} ; x ${res("c-distance", s.x, "length", 1)}`)}
    </div>
    <p class="nw-kind">${kindText}</p>${cmp ? `<div class="formula nw-formula nw-compare">${cmp}</div>` : ""}`;
  }

  setObject("block");
  resimulate();
  lesson.go(lesson.index);
}
