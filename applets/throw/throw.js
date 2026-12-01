// Projectile motion: a ball thrown from O. Its velocity v⃗ (blue) splits into v⃗_x (green) and v⃗_y (red):
// nothing pulls horizontally, so v_x never changes; the weight m · g⃗ pulls down, so v_y goes down by g every second.
// v⃗ is always tangent to the trajectory. Modes: parabolic, horizontal only (sliding on the ground), vertical only.
// A second throw (same v0, angle α₂) can be compared: α and 90° − α land at the same place.

import { el, arrow, arcArrow, label, anchor, autoScaleLabels } from "../../lib/svg.js";
import { animation } from "../../lib/anim.js";
import { segmented, sliderHTML, labelsChoice, labelsName, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { makeTag } from "../../lib/labels.js";
import { drawAxes, signed } from "../../lib/signs.js";
import { createLesson } from "../../lib/lesson.js";
import { G, makeThrow, stateAt } from "./physics.js";

const W = 800;
const K = 29;                        // world scale [px per m]
const X0 = 85, GY = 395;             // O, the launch point, on the ground
const X_MAX = (W - 10 - X0) / K;     // right edge of the view [m] (≈ 24.3)
const Y_MAX = 12;                    // ruler up to 12 [m]
const KV = 10;                       // velocity arrows [px per m/s]
const KF = 5;                        // forces [px per N]
const BALL = 8;
const GT = 500, GB = 632;            // the two graphs v_x(t), v_y(t) under the ground
const H_FULL = 662, H_SMALL = 472;
const V_GRAPH = 16;                  // graphs from −16 to +16 [m/s]
const GRAPHS = [{ key: "vx", x0: 72, x1: 372 }, { key: "vy", x0: 468, x1: 768 }];
const DTS = [0.1, 0.2, 0.25, 0.5, 1];
// the text size (1.5 · the slider "Text size"): vertical gaps between a label and its thing follow it
const ts = () => 1.5 * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--text-k")) || 1);

const px = (x) => X0 + x * K;
const py = (y) => GY - y * K;
const rad = (d) => (d * Math.PI) / 180;

export function createThrowScene({ layout, scene, rich, names, num, units: U, ui, params, startStep, onStep }) {
  const L = scene.labels;
  const state = { mode: "parabolic", v0: 12, alpha: 45, alpha2: 60, m: 1, t: 0, compare: false };
  const show = { v0: false, alpha: true, mg: true, v: true, vx: true, vy: true, tangent: true };
  let images = "off";              // "off" | "pos" | "vec": the ball every Δt (chronophotography), with or without v⃗_x, v⃗_y
  let graphs = true;
  let signMode = "magnitude";
  let labelMode = params?.get("labels") || "names";
  let tag = makeTag(labelMode);
  let speed = 1;
  // ▶ / ⏸ (lib/anim.js): the time runs at the chosen speed until the end
  const anim = animation((dt) => {
    state.t = Math.min(tMax(), state.t + dt * speed);
    if (state.t >= tMax()) anim.halt();
    update();
  });

  /* ---------- SVG ---------- */
  const svg = el("svg", { viewBox: `0 0 ${W} ${H_FULL}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg, { max: 1.5 });
  const world = el("g", {}, svg);
  drawRulers(world);
  drawAxes(svg, 718, 92, { size: 34, rotation: false });
  const graphG = el("g", {}, svg);
  // legend (rule 10b): when forces and velocities share the drawing, each arrow model with its name
  const legend = el("g", {}, svg);
  arrow(legend, "c-velocity", { head: 12, width: 11 }).update(470, 26, 520, 26);
  anchor(label(legend, "small c-velocity"), "start").update(532, 26, L.legendVelocity);
  arrow(legend, "c-weight", { head: 12, width: 15, open: true }).update(470, 52, 520, 52);
  anchor(label(legend, "small c-weight"), "start").update(532, 52, L.legendForce);
  const dyn = el("g", {}, svg);

  /* ---------- display choices ---------- */
  const check = (id, text) => `<label class="pj-check"><input type="checkbox" id="pj-${id}" checked><span>${text}</span></label>`;
  const vecRow = document.createElement("div");
  vecRow.className = "control-row";
  vecRow.innerHTML = `<div class="control-label"><span>${L.show}</span></div>
    <div class="pj-checks">${check("v", `<span class="c-velocity">${names("vec(v)")}</span>`)}${check("vx", `<span class="c-vx">${names("vec(v_x)")}</span>`)}${check("vy", `<span class="c-vy">${names("vec(v_y)")}</span>`)}${check("tangent", L.tangent)}</div>`;
  for (const k of ["v", "vx", "vy", "tangent"]) vecRow.querySelector(`#pj-${k}`).addEventListener("change", (e) => { show[k] = e.target.checked; update(); });
  const imagesCtl = segmented({
    label: L.images,
    options: [{ value: "off", text: L.imagesOff }, { value: "pos", text: L.imagesPos }, { value: "vec", text: L.imagesVec }],
    value: images,
    onChange: (v) => { images = v; update(); },
  });
  // the launch velocity v⃗₀ drawn at O: a display choice, hidden by default
  const v0Ctl = segmented({
    label: L.launchSpeed,
    options: [{ value: "on", text: L.shown }, { value: "off", text: L.hidden }],
    value: "off",
    onChange: (v) => { show.v0 = v === "on"; update(); },
  });
  const graphsCtl = segmented({
    label: L.graphs,
    options: [{ value: "on", text: L.graphsOn }, { value: "off", text: L.graphsOff }],
    value: "on",
    onChange: (v) => { graphs = v === "on"; resize(); update(); },
  });
  const signsCtl = segmented({
    label: ui.signs,
    options: [{ value: "magnitude", text: ui.signsMagnitude }, { value: "axes", text: ui.signsAxes }],
    value: signMode,
    onChange: (v) => { signMode = v; update(); },
  });
  const labelsCtl = labelsChoice(ui, {
    value: labelMode,
    onChange: (v) => { labelMode = v; tag = makeTag(v); update(); },
  });
  layout.presentation.append(vecRow, v0Ctl.el, imagesCtl.el, graphsCtl.el, signsCtl.el, labelsCtl.el);
  layout.onDisplay(() => update());   // the common display settings (text, formulas, lines, width) redraw the scene

  /* ---------- controls ---------- */
  const modeCtl = segmented({
    label: L.motion,
    options: [{ value: "parabolic", text: L.motionParabolic }, { value: "horizontal", text: L.motionHorizontal }, { value: "vertical", text: L.motionVertical }],
    value: state.mode,
    onChange: (v) => { state.mode = v; if (v !== "parabolic") state.compare = false; update(); },
  });
  const playRow = document.createElement("div");
  playRow.className = "control-row pj-play";
  playRow.innerHTML = `<button class="btn btn-primary pj-play-btn" type="button" id="pj-play"></button>`;
  const speedCtl = segmented({
    label: L.speed,
    options: L.speeds.map((text, i) => ({ value: String([1, 0.5, 0.25][i]), text })),
    value: "1",
    onChange: (v) => { speed = +v; },
  });
  playRow.append(speedCtl.el.querySelector(".segmented"));
  const box = document.createElement("div");
  box.innerHTML = `
    ${slider("t", L.sliders.t, 0, 3, 0.01, null)}
    ${slider("v0", L.sliders.v0, 2, 15, 0.5, null)}
    ${slider("alpha", L.sliders.alpha, 5, 85, 1, ui.showOnDrawing)}
    ${slider("m", names(L.sliders.m), 0.2, 2, 0.1, ui.showOnDrawing)}
    ${slider("alpha2", L.sliders.alpha2, 5, 85, 1, L.compareShow)}
    <button class="btn" type="button" id="pj-comp">${names(L.complementary)}</button>`;
  layout.controls.append(modeCtl.el, playRow, box);
  const $ = (s) => layout.controls.querySelector(s);
  $("#pj-play").addEventListener("click", () => (anim.playing ? stop() : play()));
  $("#pj-t").addEventListener("input", (e) => { stop(); state.t = +e.target.value; update(); });
  for (const k of ["v0", "alpha", "m", "alpha2"]) $(`#pj-${k}`).addEventListener("input", (e) => { state[k] = +e.target.value; update(); });
  $("#pj-alpha-show").addEventListener("change", (e) => { show.alpha = e.target.checked; update(); });
  $("#pj-m-show").addEventListener("change", (e) => { show.mg = e.target.checked; update(); });
  $("#pj-alpha2-show").addEventListener("change", (e) => { state.compare = e.target.checked; update(); });
  $("#pj-comp").addEventListener("click", () => { state.compare = true; state.alpha2 = 90 - state.alpha; update(); });

  const zoom = makeZoomable(svg, { stage: layout.stage, labels: ui });
  function resize() { zoom.resize(W, graphs ? H_FULL : H_SMALL); }

  const defsBox = definitionsBox(ui, L.defs, rich);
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
    stop();
    Object.assign(state, { mode: "parabolic", v0: 12, alpha: 45, alpha2: 60, m: 1, t: 0, compare: false }, s.state || {});
    if (s.images) images = s.images;
    if (s.mg !== undefined) { show.mg = s.mg; $("#pj-m-show").checked = s.mg; }
    if (s.graphs !== undefined && s.graphs !== graphs) { graphs = s.graphs; resize(); }
    update();
  }

  /* ---------- play ---------- */
  function play() {
    if (state.t >= tMax() - 1e-6) state.t = 0;
    anim.start();
    update();
  }
  function stop() { if (anim.playing) { anim.halt(); update(); } }

  /* ---------- state ---------- */
  const throws = () => {
    const a = makeThrow({ v0: state.v0, alpha: state.alpha, mode: state.mode, xMax: X_MAX });
    const b = state.compare && state.mode === "parabolic" ? makeThrow({ v0: state.v0, alpha: state.alpha2, mode: "parabolic", xMax: X_MAX }) : null;
    return b ? [a, b] : [a];
  };
  const tMax = () => Math.max(...throws().map((th) => th.T));
  const dtOf = (T) => DTS.find((d) => T / d <= 12) || 1;

  function update() {
    const ths = throws();
    const T = Math.max(...ths.map((th) => th.T));
    state.t = Math.min(state.t, T);
    const parabolic = state.mode === "parabolic";
    // controls
    modeCtl.set(state.mode);
    imagesCtl.set(images);
    graphsCtl.set(graphs ? "on" : "off");
    v0Ctl.set(show.v0 ? "on" : "off");
    signsCtl.set(signMode);
    $("#pj-play").textContent = anim.playing ? L.pause : L.play;
    const t = $("#pj-t");
    t.max = String(Math.ceil(T * 100) / 100);
    t.value = String(state.t);
    $("#pj-t-out").innerHTML = names(`t = ${U.q(state.t, "time", 2)}`);
    $("#pj-v0").value = state.v0;
    $("#pj-v0-out").innerHTML = names(`v_0 = ${U.q(state.v0, "velocity", 1)}`);
    $("#pj-alpha").value = state.alpha;
    $("#pj-alpha").disabled = !parabolic;
    $("#pj-alpha-out").innerHTML = names(`α = ${U.q(ths[0].alpha, "angle", 0)}`);
    $("#pj-m").value = state.m;
    $("#pj-m-out").innerHTML = names(`m = ${U.q(state.m, "mass", 1)}`);
    $("#pj-alpha2").value = state.alpha2;
    $("#pj-alpha2").disabled = !state.compare || !parabolic;
    $("#pj-alpha2-show").checked = state.compare;
    $("#pj-alpha2-show").disabled = !parabolic;
    $("#pj-alpha2-out").innerHTML = `α₂ = ${U.q(state.alpha2, "angle", 0)}`;
    $("#pj-comp").disabled = !parabolic;
    layout.setSummary([
      `${L.images} : ${{ off: L.imagesOff, pos: L.imagesPos, vec: L.imagesVec }[images]}`,
      `${L.launchSpeed} : ${show.v0 ? L.shown : L.hidden}`,
      `${L.graphs} : ${graphs ? L.graphsOn : L.graphsOff}`,
      signMode === "axes" ? ui.signsAxes : ui.signsMagnitude,
      `${ui.labels} : ${labelsName(ui, labelMode)}`,
    ].join(" ; "));   // ";" separates (rule 8: "·" is multiplication)

    const dt = dtOf(T);
    legend.style.display = show.mg ? "" : "none";
    dyn.replaceChildren();
    drawLaunch(ths);
    ths.forEach((th, i) => drawThrow(th, i, ths.length > 1, dt));
    drawRanges(ths);
    graphG.replaceChildren();
    if (graphs) drawGraphs(ths, T);
    formulas(ths, dt);

    const s0 = stateAt(ths[0], state.t);
    const R = ths.map((th) => th.range);
    lesson.update({
      mode: state.mode, compare: ths.length > 1, images, mg: show.mg,
      tFrac: T > 0 ? state.t / T : 0, absVy: Math.abs(s0.vy), vy: s0.vy, landed: s0.landed,
      alpha: state.alpha, alpha2: state.alpha2, m: state.m, v0: state.v0,
      rangeDiff: R.length > 1 ? Math.abs(R[0] - R[1]) : 99,
      alphaGap: Math.abs(state.alpha - state.alpha2),
      newPair: !(Math.min(state.alpha, state.alpha2) === 30 && Math.max(state.alpha, state.alpha2) === 60),
    });
  }

  /* ---------- drawing ---------- */
  function drawRulers(g) {
    el("line", { class: "ground", x1: 10, y1: GY, x2: W - 10, y2: GY }, g);
    for (let x = 0; x <= X_MAX + 1e-9; x += 2) {
      el("line", { class: "line-thin c-guide", x1: px(x), y1: GY, x2: px(x), y2: GY + 5 }, g);
      if (x > 0 && x < 24) label(g, "small c-muted").update(px(x), GY + 15, U.n(x, "length", 0));
    }
    anchor(label(g, "small c-muted"), "end").update(W - 6, GY + 15, `x ${U.u("length")}`);
    const ax = 34;
    el("line", { class: "line-thin c-guide", x1: ax, y1: GY, x2: ax, y2: py(Y_MAX) }, g);
    for (let y = 2; y <= Y_MAX; y += 2) {
      el("line", { class: "line-thin c-guide", x1: ax - 4, y1: py(y), x2: ax, y2: py(y) }, g);
      anchor(label(g, "small c-muted"), "end").update(ax - 6, py(y), U.n(y, "length", 0));
    }
    anchor(label(g, "small c-muted"), "start").update(ax + 8, py(Y_MAX) - 4, `y ${U.u("length")}`);
    label(g, "small c-pivot").update(X0, GY + 15, "O");
  }

  // the parameters at O: v⃗₀ (and v⃗₀ of the 2nd throw) and the angle α (α₂), its reference side the ground (x)
  function drawLaunch(ths) {
    ths.forEach((th, i) => {
      const a = rad(th.alpha), len = th.v0 * KV;
      const ex = X0 + Math.cos(a) * len, ey = GY - Math.sin(a) * len;
      if (show.v0) {
        arrow(dyn, "c-velocity pj-faint", { head: 12, width: 10 }).update(X0, GY, ex, ey);
        const name = ths.length > 1 ? `vec(v_{0${i + 1}})` : "vec(v_0)";
        anchor(label(dyn, "small c-velocity"), "start").update(ex + 8, ey - 2, tag(name, U.q(th.v0, "velocity", 1)));
      }
      if (show.alpha && th.mode === "parabolic") {
        const r = 34 + i * 18;
        el("line", { class: "line-thin dotted c-angle", x1: X0, y1: GY - 1, x2: X0 + r + 16, y2: GY - 1 }, dyn);
        arcArrow(dyn, "thin c-angle", { head: 7 }).update(X0, GY, r, 0, th.alpha);
        const m = rad(th.alpha / 2), rl = r + 10 + 8 * ts();
        label(dyn, "small c-angle").update(X0 + Math.cos(m) * rl + 10, GY - Math.sin(m) * rl, tag(i ? "α_2" : "α", U.q(th.alpha, "angle", 0)));
      }
    });
  }

  function drawThrow(th, i, two, dt) {
    const pathPts = [], N = 90;
    for (let k = 0; k <= N; k++) {
      const s = stateAt(th, (th.T * k) / N);
      pathPts.push([px(s.x), py(s.y)]);
    }
    const now = stateAt(th, state.t);
    const kNow = Math.round((now.t / (th.T || 1)) * N);
    const pts = (arr) => arr.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
    el("polyline", { class: `line-thin dashed c-guide`, points: pts(pathPts), fill: "none" }, dyn);
    if (kNow > 0) el("polyline", { class: `pj-path${i ? " pj-path-2" : ""}`, points: pts([...pathPts.slice(0, kNow), [px(now.x), py(now.y)]]), fill: "none" }, dyn);

    // the ball every Δt (up to now): equal steps along x (v_x constant), unequal along y
    if (images !== "off") {
      for (let k = 0; k * dt < now.t - 1e-6; k++) {
        const s = stateAt(th, k * dt);
        const cx = px(s.x), cy = py(s.y);
        if (!i && !th.onGround && th.vx > 0) el("line", { class: "line-thin dotted c-vx", x1: cx, y1: cy, x2: cx, y2: GY }, dyn);
        if (!i && th.vx === 0) el("line", { class: "line-thin dotted c-vy", x1: cx, y1: cy, x2: X0 - 30, y2: cy }, dyn);
        el("circle", { class: "pj-ghost", cx, cy, r: BALL - 2 }, dyn);
        if (images === "vec") {
          if (show.vx) arrow(dyn, "thin c-vx", { head: 8, width: 7 }).update(cx, cy, cx + s.vx * KV, cy);
          if (show.vy) arrow(dyn, "thin c-vy", { head: 8, width: 7 }).update(cx, cy, cx, cy - s.vy * KV);
        }
      }
    }

    const bx = px(now.x), by = py(now.y);
    const tipX = bx + now.vx * KV, tipY = by - now.vy * KV;
    if (show.tangent && now.v > 0.05) {
      const ux = now.vx / now.v, uy = -now.vy / now.v, l = 70;
      el("line", { class: "line-thin dashed c-velocity", x1: bx - ux * l, y1: by - uy * l, x2: bx + ux * (now.v * KV + l), y2: by + uy * (now.v * KV + l), opacity: 0.6 }, dyn);
    }
    // the parallelogram (a rectangle here): v⃗ = v⃗_x + v⃗_y
    if (show.v && show.vx && show.vy && Math.abs(now.vx) > 0.05 && Math.abs(now.vy) > 0.05) {
      el("line", { class: "line-thin dotted c-guide", x1: bx + now.vx * KV, y1: by, x2: tipX, y2: tipY }, dyn);
      el("line", { class: "line-thin dotted c-guide", x1: bx, y1: tipY, x2: tipX, y2: tipY }, dyn);
    }
    el("circle", { class: "pj-ball", cx: bx, cy: by, r: BALL }, dyn);
    if (two) anchor(label(dyn, "small c-muted"), "end").update(bx - 10, by - 6 * ts(), i ? "②" : "①");

    const idx = two ? (i ? "2" : "1") : "";
    const nm = (base, comp) => (idx ? (comp ? `vec(v_{${idx}${comp}})` : `vec(v_${idx})`) : comp ? `vec(v_${comp})` : "vec(v)");
    const val = (x) => (signMode === "axes" ? `${signed(x, U.n(x, "velocity", 1))} ${U.u("velocity")}` : U.q(Math.abs(x), "velocity", 1));
    // weight m · g⃗ (pink in this applet, the owner's choice), applied at the centre of gravity of the ball; drawn under the velocities
    const fLen = state.m * G * KF;
    if (show.mg) {
      const fx = bx;
      arrow(dyn, "c-weight", { head: 14, width: 18, open: true }).update(fx, by, fx, by + fLen);
      el("circle", { class: "solid c-weight", cx: fx, cy: by, r: 2 }, dyn);
      label(dyn, "small c-weight").update(fx, by + fLen + 9 * ts(), tag("m·vec(g)", U.q(state.m * G, "force", 1)));
      if (th.onGround) {
        // sliding on the ground: the ground holds it up, R⃗ (a support reaction) cancels m · g⃗
        const rx = bx;
        arrow(dyn, "c-reaction", { head: 14, width: 18, open: true }).update(rx, GY, rx, GY - fLen);
        el("circle", { class: "solid c-reaction", cx: rx, cy: GY, r: 2 }, dyn);
        anchor(label(dyn, "small c-reaction"), "end").update(rx - 8, GY - fLen + 4, tag("vec(R)", U.q(state.m * G, "force", 1)));
      }
    }
    if (show.vx && Math.abs(now.vx) > 0.05) {
      arrow(dyn, "c-vx", { head: 12, width: 11 }).update(bx, by, bx + now.vx * KV, by);
      label(dyn, "small c-vx").update(bx + (now.vx * KV) / 2, by + (now.vy > 0.05 && !th.onGround ? 1 : -1) * 10 * ts(), tag(nm("", "x"), val(now.vx)));
    }
    if (show.vy && Math.abs(now.vy) > 0.05) {
      arrow(dyn, "c-vy", { head: 12, width: 11 }).update(bx, by, bx, by - now.vy * KV);
      anchor(label(dyn, "small c-vy"), now.vy > 0 ? "end" : "start").update(bx + (now.vy > 0 ? -8 : 8), by - (now.vy * KV) / 2, tag(nm("", "y"), val(now.vy)));
    }
    if (show.v && now.v > 0.05) {
      arrow(dyn, "c-velocity", { head: 14, width: 12 }).update(bx, by, tipX, tipY);
      const ux = now.vx / now.v, uy = -now.vy / now.v;
      anchor(label(dyn, "small c-velocity"), ux >= 0 ? "start" : "end").update(tipX + ux * 10 + (ux >= 0 ? 6 : -6), tipY + uy * 10 - 4, tag(nm("", ""), U.q(now.v, "velocity", 1)));
    }
  }

  // where each throw lands: R (dimension line under the ground); the same R for α and 90° − α
  function drawRanges(ths) {
    if (state.mode !== "parabolic") return;
    const same = ths.length > 1 && Math.abs(ths[0].range - ths[1].range) < 0.005;
    const rows = same ? [ths[0]] : ths;
    rows.forEach((th, i) => {
      const y = GY + 30 + i * 16 * ts(), x1 = px(th.range);
      el("line", { class: "line-thin c-distance", x1: X0, y1: y, x2: x1, y2: y }, dyn);
      for (const x of [X0, x1]) el("line", { class: "line-thin c-distance", x1: x, y1: y - 5, x2: x, y2: y + 5 }, dyn);
      el("line", { class: "line-thin dotted c-distance", x1, y1: GY, x2: x1, y2: y }, dyn);
      const name = same ? "R_1 = R_2" : ths.length > 1 ? `R_${i + 1}` : "R";
      label(dyn, "small c-distance").update((X0 + x1) / 2, y + 8 * ts(), tag(name, U.q(th.range, "length", 2)));
    });
  }

  // v_x(t) is flat (slope a_x = 0), v_y(t) is a straight line going down (slope a_y = −g)
  function drawGraphs(ths, T) {
    const tView = Math.max(0.5, Math.ceil(T * 2) / 2);
    const vDisp = U.v(V_GRAPH, "velocity"), step = vDisp > 30 ? 10 : 5;
    const k = (GB - GT) / 2 / V_GRAPH, mid = (GT + GB) / 2;
    for (const g of GRAPHS) {
      const gx = (t) => g.x0 + (t / tView) * (g.x1 - g.x0);
      const gy = (v) => mid - v * k;
      el("rect", { class: "pj-plot", x: g.x0, y: GT, width: g.x1 - g.x0, height: GB - GT }, graphG);
      arrow(graphG, "thin c-guide", { head: 8, width: 7 }).update(g.x0, mid, g.x1 + 16, mid);
      el("line", { class: "line-thin c-guide", x1: g.x0, y1: GB, x2: g.x0, y2: GT }, graphG);
      for (let v = -Math.floor(vDisp / step) * step; v <= vDisp; v += step) {
        const y = gy(v / U.v(1, "velocity"));
        el("line", { class: "line-thin c-guide", x1: g.x0 - 4, y1: y, x2: g.x0, y2: y }, graphG);
        anchor(label(graphG, "small c-muted"), "end").update(g.x0 - 6, y, num(v, 0));
      }
      const tStep = tView > 2.5 ? 1 : 0.5;
      for (let t = tStep; t <= tView + 1e-9; t += tStep) {
        el("line", { class: "line-thin c-guide", x1: gx(t), y1: mid, x2: gx(t), y2: mid + 4 }, graphG);
        label(graphG, "small c-muted").update(gx(t), mid + 13, num(t, 1));
      }
      label(graphG, "small c-muted").update(g.x1 + 4, mid - 14, `t ${U.u("time")}`);
      const cls = g.key === "vx" ? "c-vx" : "c-vy";
      label(graphG, `small ${cls}`).update(g.x0 + 44, GT - 10, `${g.key === "vx" ? "v_x" : "v_y"} ${U.u("velocity")}`);
      ths.forEach((th, i) => {
        const v = (t) => (g.key === "vx" ? th.vx : stateAt(th, t).vy);
        el("line", { class: `line-thin ${cls}${i ? " dashed" : ""}`, x1: gx(0), y1: gy(v(0)), x2: gx(th.T), y2: gy(v(th.T)) }, graphG);
        const tn = Math.min(state.t, th.T);
        el("line", { class: `pj-graph-line ${cls}${i ? " dashed" : ""}`, x1: gx(0), y1: gy(v(0)), x2: gx(tn), y2: gy(v(tn)) }, graphG);
        el("circle", { class: `solid ${cls}`, cx: gx(tn), cy: gy(v(tn)), r: 4 }, graphG);
      });
      // the slope = the acceleration: 0 horizontally, −g vertically (or 0 on the ground)
      const th = ths[0];
      const slope = g.key === "vx" ? "a_x = 0" : th.onGround ? "a_y = 0" : `a_y = −g = −${U.n(G, "accel", 2)} ${U.u("accel")}`;
      const lx = g.key === "vx" ? g.x1 - 60 : g.x1 - 90;
      const ly = g.key === "vx" ? gy(th.vx) + (th.vx > 11 ? 1 : -1) * 10 * ts() : GB - 8 * ts();
      label(graphG, `small ${cls}`).update(lx, ly, slope);
      el("line", { class: "line-thin dotted c-guide", x1: gx(Math.min(state.t, T)), y1: GT, x2: gx(Math.min(state.t, T)), y2: GB }, graphG);
    }
  }

  /* ---------- formulas ---------- */
  function formulas(ths, dt) {
    const th = ths[0], s = stateAt(th, state.t);
    const sp = (cls, t) => `<span class="${cls}">${names(t)}</span>`;
    const v = (cls, t) => sp(`num ${cls}`, t);
    const res = (cls, x, dim, dec) => `<span class="result">= ${v(cls, U.n(x, dim, dec))} <span class="unit">${U.u(dim)}</span></span>`;
    const row = (html) => `<span class="formula-row">${html}</span>`;
    const g = U.n(G, "accel", 2), tt = U.n(s.t, "time", 2);
    const arrowY = (x) => (x > 0.005 ? " ↑" : x < -0.005 ? " ↓" : "");
    const VX = sp("c-vx", "v_x"), VY = sp("c-vy", "v_y"), V = sp("c-velocity", "v"), V0 = sp("c-velocity", "v_0"), V0Y = sp("c-vy", "v_{0y}");
    const rows = [];
    if (th.mode === "parabolic") {
      const c = Math.cos(rad(th.alpha)), sn = Math.sin(rad(th.alpha));
      rows.push(
        row(`${VX} = ${V0} · cos α = ${v("", U.n(th.v0, "velocity", 1))} · ${v("", num(c, 3))} ${res("c-vx", th.vx, "velocity", 2)}`),
        row(`${V0Y} = ${V0} · sin α = ${v("", U.n(th.v0, "velocity", 1))} · ${v("", num(sn, 3))} ${res("c-vy", th.vy0, "velocity", 2)}`),
        row(`${VY} = ${V0Y} − g · t`),
        row(`= ${v("", U.n(th.vy0, "velocity", 2))} − ${g} · ${tt} ${res("c-vy", s.vy, "velocity", 2)}${arrowY(s.vy)}`),
      );
    } else if (th.mode === "horizontal") {
      rows.push(
        row(`${VX} = ${V0} ${res("c-vx", th.vx, "velocity", 2)}`),
        row(`${VY} = 0 <span class="formula-note">${rich(L.groundNote)}</span>`),
        row("&nbsp;"), row("&nbsp;"),
      );
    } else {
      rows.push(
        row(`${VX} = 0`),
        row(`${V0Y} = ${V0} ${res("c-vy", th.vy0, "velocity", 2)}`),
        row(`${VY} = ${V0Y} − g · t`),
        row(`= ${v("", U.n(th.vy0, "velocity", 2))} − ${g} · ${tt} ${res("c-vy", s.vy, "velocity", 2)}${arrowY(s.vy)}`),
      );
    }
    rows.push(row(`${V} = √(${VX}² + ${VY}²) ${res("c-velocity", s.v, "velocity", 2)}`));
    const beta = s.v > 0.005 ? s.beta : 0;
    const betaTxt = signMode === "axes" ? signed(beta, U.n(beta, "angle", 0)) : U.n(Math.abs(beta), "angle", 0);
    rows.push(row(`tan β = ${VY} / ${VX} → β = ${v("c-velocity", betaTxt)} <span class="unit">${U.u("angle")}</span>${signMode === "axes" ? "" : beta > 0.5 ? " ↗" : beta < -0.5 ? " ↘" : ""}`));
    rows.push(row(`x = ${VX} · t = ${v("", U.n(th.vx, "velocity", 2))} · ${tt} ${res("c-distance", s.x, "length", 2)}`));
    rows.push(th.onGround
      ? row(`y = 0`)
      : row(`y = ${V0Y} · t − g · t² / 2 ${res("c-distance", s.y, "length", 2)}`));
    // the causes: why v_x stays, why v_y changes (same lines in every mode, so nothing jumps)
    const why = `<p class="formula-note pj-why">${rich(L.whyX)}</p>
      <p class="formula-note pj-why">${rich((th.onGround ? L.whyYGround : L.whyY).replace("{g}", `${g} ${U.u("velocity")}`))}</p>`;
    // where it lands (parabolic): R = v0² · sin(2α) / g, the same for α and 90° − α
    let end = "";
    if (th.mode === "parabolic") {
      const Rrow = (t, i) => `R${i} = ${U.q(t.range, "length", 2)} ; T${i} = ${U.q(t.T, "time", 2)}`;
      end = `<div class="formula pj-end">
        ${row(`R = ${V0}² · sin(2α) / g ; T = 2 · ${V0Y} / g`)}
        ${ths.map((t, i) => row(names(Rrow(t, ths.length > 1 ? `_${i + 1}` : "")))).join("")}
      </div>${ths.length > 1 ? `<p class="formula-note">${rich(L.compareNote)}</p>` : ""}`;
    }
    calc.innerHTML = `${why}<div class="formula pj-formula">${rows.join("")}</div>${end}
      <p class="formula-note">${names(`Δt = ${U.q(dt, "time", 2)}`)} ; g = ${U.q(G, "accel", 2)}${ths.length > 1 ? ` ; ${rich(L.calcFor1)}` : ""}</p>`;
  }

  lesson.go(lesson.index);
  return { svg };
}

const slider = (key, text, min, max, step, show) => sliderHTML({ id: `pj-${key}`, text, min, max, step, show });
