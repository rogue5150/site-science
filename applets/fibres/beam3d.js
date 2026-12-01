// The beam seen as fibres: a 3D view (drag to turn it), a side view (profile) and the cross-section.
// Qualitative only: N, V, M are intensities (−1…+1), the deformation is exaggerated.

import { el, arrow, arcArrow, label, autoScaleLabels } from "../../lib/svg.js";
import { turn3d } from "../../lib/view3d.js";
import { segmented, selectRow, sliderHTML, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { sectionInfo, deformation, fibreState, outlineEdges, stressField, SHAPE_IDS, BEAM_LENGTH as LB } from "../../shared/fibres/model.js";

const W = 1100, H = 760;
const V3 = { cx: 540, cy: 215, s: 110 };                 // 3D view: centre, pixels per unit
const SC = 105;                                          // profile and section: same scale, same height
const PR = { x0: 175, cy: 590 };                         // profile: left end, axis height
const SE = { cx: 850, cy: 590 };                         // section: centre (G)
const STRAIN_X = 1000;                                   // diagram of the lengthening of the fibres
const SLICES = 5;                                        // sections drawn along the beam
const STEPS = 16;                                        // points along each fibre
const LOADS = ["N", "V", "M"];
const LOADS3 = ["Vz", "My", "T"];                     // out of the plane (optional 3D view)
const CLS = { N: "c-normal", V: "c-shear", M: "c-bending", Vz: "c-shear", My: "c-bending", T: "c-bending" };
const SYM = { N: "N", V: "V", M: "M", Vz: "V_z", My: "M_y", T: "M_x" };

export function createFibreScene({ layout, scene, rich, names, num, units: U, ui, startStep, onStep }) {
  const Lb = scene.labels;
  const state = { shape: "I", weak: false, N: 0, V: 0, M: 0, Vz: 0, My: 0, T: 0, warp: false, amp: 1 };
  const show = { N: true, V: true, M: true, Vz: true, My: true, T: true };
  let slices = true, show3d = false, yDown = false;
  // stresses on the two end faces (σ normal, τ shear), τ mean or real distribution
  // shown on the right face only (the one the cross-section shows) or on both; their resultants T and C
  let stresses = false, stressBoth = false, tauReal = false, showRes = false;
  const faces = () => (stressBoth ? [0, LB] : [LB]);
  const onFace = (end) => stresses && faces().includes(end);
  let view = { yaw: -32, pitch: 22 };
  layout.stage.closest(".scene")?.classList.add("fb-wide");

  /* ---------- SVG ---------- */
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  const g3 = el("g", {}, svg);
  let gP = el("g", {}, svg);
  const gS = el("g", {}, svg);
  label(svg, "small c-muted").update(W / 2, 22, Lb.view3d);
  label(svg, "small c-muted").update(PR.x0 + (LB * SC) / 2, 448, Lb.viewProfile);
  label(svg, "small c-muted").update(SE.cx + 40, 448, Lb.viewSection);
  el("line", { class: "line-thin c-guide", x1: 20, y1: 430, x2: W - 20, y2: 430, opacity: 0.5 }, svg);
  // the 3D view turns (mouse: drag; trackpad: click-drag; touch: hold, then drag), see lib/zoom.js
  const turn = el("rect", { x: 0, y: 30, width: W, height: 395, fill: "transparent", class: "fb-orbit" }, svg);
  let grab = null;
  const orbit = {
    area: turn,
    onStart: () => { grab = { ...view }; },
    onMove: (dx, dy) => {
      if (!grab) return;
      const k = 0.4 * (W / (svg.getBoundingClientRect().width || W));   // the same turn per drawing unit as before
      view = { yaw: grab.yaw + dx * k, pitch: Math.max(-80, Math.min(80, grab.pitch + dy * k)) };
      draw();
    },
    onEnd: () => { grab = null; },
  };

  /* ---------- controls ---------- */
  const shapeCtl = selectRow({
    id: "fb-shape", label: Lb.shape,
    options: SHAPE_IDS.map((id) => ({ value: id, text: Lb.shapes[id] })),
    value: state.shape,
    onChange: (v) => { state.shape = v; update(); },
  });
  const axisCtl = segmented({
    label: Lb.axis,
    options: [{ value: "strong", text: Lb.axisStrong }, { value: "weak", text: Lb.axisWeak }],
    value: "strong",
    onChange: (v) => { state.weak = v === "weak"; update(); },
  });
  const sliders = document.createElement("div");
  const loadSlider = (k) => sliderHTML({ id: `fb-${k}`, text: names(Lb.sliders[k]), min: -1, max: 1, step: 0.05, show: ui.showOnDrawing, def: 0 });
  sliders.innerHTML = `
    <details class="fb-group" open><summary>${Lb.group2d}</summary>${LOADS.map(loadSlider).join("")}</details>
    <details class="fb-group"><summary>${Lb.show3d}</summary>
      <label class="fb-3d-check"><input type="checkbox" id="fb-3d"> <span>${Lb.show3dOn}</span></label>
      <div id="fb-3d-box" hidden>${LOADS3.map(loadSlider).join("")}</div>
    </details>
    ${sliderHTML({ id: "fb-amp", text: Lb.amp, min: 0.25, max: 2, step: 0.25 })}<button type="button" class="btn" id="fb-zero">${Lb.zero}</button>`;
  layout.controls.append(shapeCtl.el, axisCtl.el, sliders);
  const q$ = (s) => layout.controls.querySelector(s);
  q$("#fb-3d").addEventListener("change", (e) => {
    show3d = e.target.checked;
    q$("#fb-3d-box").hidden = !show3d;
    if (!show3d) Object.assign(state, { Vz: 0, My: 0, T: 0 });
    update();
  });
  for (const k of [...LOADS, ...LOADS3]) {
    q$(`#fb-${k}`).addEventListener("input", (e) => { state[k] = +e.target.value; update(); });
    // typed in [%] of the largest load (rule 31): −100 … 100
    Object.assign(q$(`#fb-${k}`), { toDisplay: (v) => v * 100, fromDisplay: (n) => n / 100 });
    q$(`#fb-${k}-show`).addEventListener("change", (e) => { show[k] = e.target.checked; update(); });
  }
  q$("#fb-amp").addEventListener("input", (e) => { state.amp = +e.target.value; update(); });
  q$("#fb-zero").addEventListener("click", () => { Object.assign(state, { N: 0, V: 0, M: 0, Vz: 0, My: 0, T: 0 }); update(); });

  const warpCtl = segmented({
    label: Lb.warp,
    options: [{ value: "plane", text: Lb.warpPlane }, { value: "real", text: Lb.warpReal }],
    value: "plane",
    onChange: (v) => { state.warp = v === "real"; update(); },
  });
  const slicesCtl = segmented({
    label: Lb.slices,
    options: [{ value: "on", text: Lb.on }, { value: "off", text: Lb.off }],
    value: "on",
    onChange: (v) => { slices = v === "on"; update(); },
  });
  const yCtl = segmented({
    label: Lb.yAxis,
    options: [{ value: "up", text: Lb.yUp }, { value: "down", text: Lb.yDown }],
    value: "up",
    onChange: (v) => { yDown = v === "down"; update(); },
  });
  const stressCtl = segmented({
    label: Lb.stresses,
    options: [{ value: "off", text: Lb.stressOff }, { value: "right", text: Lb.stressRight }, { value: "on", text: Lb.stressBoth }],
    value: "off",
    onChange: (v) => { stresses = v !== "off"; stressBoth = v === "on"; update(); },
  });
  const resCtl = segmented({
    label: Lb.resultants,
    options: [{ value: "off", text: Lb.off }, { value: "on", text: Lb.on }],
    value: "off",
    onChange: (v) => { showRes = v === "on"; update(); },
  });
  const tauCtl = segmented({
    label: Lb.tau,
    options: [{ value: "mean", text: Lb.tauMean }, { value: "real", text: Lb.tauReal }],
    value: "mean",
    onChange: (v) => { tauReal = v === "real"; update(); },
  });
  layout.presentation.append(yCtl.el, warpCtl.el, slicesCtl.el, stressCtl.el, tauCtl.el, resCtl.el);
  layout.onDisplay(() => update());   // the common display settings (text, formulas, lines, width) redraw the scene
  const { hintText } = makeZoomable(svg, { stage: layout.stage, labels: ui, orbit, hint: false });
  // the gestures, in grey at the top left of the 3D view (where they are needed): one gesture per line,
  // so every line stays short and clear of the zoom buttons, even on a phone
  {
    const t = el("text", { x: 20, y: 52, class: "fb-hint no-export" }, svg);
    hintText.split(" ; ").filter(Boolean).forEach((line, i) => el("tspan", { x: 20, dy: i ? "1.3em" : 0 }, t).append(line[0].toUpperCase() + line.slice(1)));
  }

  // Definitions, then what is seen (the "formulas" box holds the qualitative observations)
  const defs = definitionsBox(ui, Object.values(Lb.defs), rich);
  const obs = document.createElement("div");
  obs.className = "observations";
  layout.formulas.append(defs, obs);

  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (step, i) => { onStep?.(i); Object.assign(state, { shape: "I", weak: false, N: 0, V: 0, M: 0, Vz: 0, My: 0, T: 0 }, step.setup || {}); update(); },
  });

  /* ---------- update ---------- */
  let sec, def, edges, mid, dy = 1, field;
  function update() {
    sec = sectionInfo(state.shape, state.weak);
    edges = outlineEdges(sec);
    // y down: z turns too (right-handed axes); V_z and M_y follow the axes, N, V, M do not (beam convention)
    dy = yDown ? -1 : 1;
    def = deformation(sec, { ...state, Vz: dy * state.Vz, My: dy * state.My });
    mid = def.point(LB, sec.yG)[1] / 2;             // keeps the deformed beam roughly centred in its view
    field = stressField(sec, { ...state, Vz: dy * state.Vz, My: dy * state.My }, tauReal, def.strain);   // σ = E · ε
    stressCtl.set(!stresses ? "off" : stressBoth ? "on" : "right");
    resCtl.set(showRes ? "on" : "off");
    resCtl.setDisabled(!stresses);
    tauCtl.set(tauReal ? "real" : "mean");
    shapeCtl.set(state.shape);
    axisCtl.set(state.weak ? "weak" : "strong");
    warpCtl.set(state.warp ? "real" : "plane");
    slicesCtl.set(slices ? "on" : "off");
    yCtl.set(yDown ? "down" : "up");
    for (const k of [...LOADS, ...LOADS3]) {
      q$(`#fb-${k}`).value = state[k];
      q$(`#fb-${k}-out`).innerHTML = names(loadText(k, state[k]));
    }
    q$("#fb-amp").value = state.amp;
    q$("#fb-amp-out").textContent = `k = ${U.n(state.amp, "none", 2)}`;
    layout.setSummary([
      `${Lb.yAxis} : ${yDown ? Lb.yDown : Lb.yUp}`,
      `${Lb.warp} : ${state.warp ? Lb.warpReal : Lb.warpPlane}`,
      `${Lb.slices} : ${slices ? Lb.on : Lb.off}`,
      `${Lb.stresses} : ${!stresses ? Lb.stressOff : stressBoth ? Lb.stressBoth : Lb.stressRight}`,
    ].join(" ; "));   // ";" separates (rule 8: "·" is multiplication)
    draw();
    observations();
    lesson.update(fibreState(state));
  }
  // the sign (what the step is about) and the size, in [%] of the largest load: N > 0 ; 35 [%]
  const loadText = (k, v) => (Math.abs(v) < 1e-9 ? `${SYM[k]} = 0` : `${SYM[k]} ${v > 0 ? ">" : "<"} 0 ; ${num(Math.abs(v) * 100, 0)} [%]`);

  // colour of a fibre: grey when it keeps its length, more and more saturated (and bright) red or blue
  const tint = (y, z) => {
    const t = def.level(y, z), a = Math.abs(t);
    if (a < 0.02) return "var(--c-fibre)";
    const c = t > 0 ? "var(--c-tension)" : "var(--c-compression)";
    return `color-mix(in oklch, ${c} ${Math.round(100 * a ** 0.6)}%, var(--c-fibre))`;
  };

  function draw() {
    for (const g of [g3, gP, gS]) g.replaceChildren();
    draw3d();
    drawProfile();
    drawSection();
  }
  const path = (pts) => pts.map((p, i) => `${i ? "L" : "M"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");

  /** Axes x, y (and z, or the third one seen ⊙ / ⊗) at a point of a view */
  function axes(g, o, dirs, len = 42) {
    for (const [name, [dx, dy], text] of dirs) {
      const n = Math.hypot(dx, dy);
      if (n < 0.15) {
        // axis seen end-on: ⊙ (towards the viewer) or ⊗ (away), drawn at the origin, where the other two meet
        el("circle", { cx: o[0], cy: o[1], r: 7, class: "line-thin c-guide", fill: "none" }, g);
        if (text === "⊙") el("circle", { cx: o[0], cy: o[1], r: 1.8, class: "solid c-guide" }, g);
        else el("path", { d: `M ${o[0] - 4.5} ${o[1] - 4.5} L ${o[0] + 4.5} ${o[1] + 4.5} M ${o[0] - 4.5} ${o[1] + 4.5} L ${o[0] + 4.5} ${o[1] - 4.5}`, class: "line-thin c-guide" }, g);
        label(g, "small c-guide").update(o[0] - 16, o[1] + 16, name);
        continue;
      }
      arrow(g, "c-guide", { head: 8, width: 6 }).update(o[0], o[1], o[0] + (len * dx) / n, o[1] + (len * dy) / n);
      label(g, "small c-guide").update(o[0] + ((len + 12) * dx) / n, o[1] + ((len + 12) * dy) / n, name);
    }
  }

  /* ---------- 3D view ---------- */
  function project(p) {
    const [x1, sy, depth] = turn3d(p, view.yaw, view.pitch);
    return [V3.cx + V3.s * x1, V3.cy - V3.s * sy, depth];
  }
  // world point of material point (x along the beam, section point z, y); beam centred on x = L/2
  const world = (x, z, y) => { const [X, Y, Z] = def.point(x, y, z); return [X - LB / 2, Y - mid, Z]; };

  function outlineLoops(x, n = 48) {
    const loops = [];
    for (const p of sec.parts) {
      if (p.type === "rect") loops.push([[p.z0, p.y0], [p.z1, p.y0], [p.z1, p.y1], [p.z0, p.y1]]);
      else for (const r of [p.r1, p.r0]) if (r > 0) loops.push([...Array(n)].map((_, k) => [r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n)]));
    }
    return loops.map((loop) => loop.map(([z, y]) => project(world(x, z, y))));
  }
  function face(g, x, cls) {
    // filled without stroke (no seams between the rectangles), then its outer edges
    el("path", { d: outlineLoops(x).map((l) => `${path(l)} Z`).join(" "), class: cls, "fill-rule": "evenodd" }, g);
    sliceLine(g, x, "fb-slice");
  }
  function sliceLine(g, x, cls) {
    const d = edges.map(([a, b]) => path([project(world(x, ...a)), project(world(x, ...b))])).join(" ");
    el("path", { d, class: cls, fill: "none" }, g);
  }

  function draw3d() {
    const dL = project(world(0, 0, sec.yG))[2], dR = project(world(LB, 0, sec.yG))[2];
    const [far, near] = dL > dR ? [LB, 0] : [0, LB];
    face(g3, far, "fb-face");
    // the neutral layer (where the fibres keep their length), slightly longer than the beam
    if (def.neutralInside && def.neutralLine) {
      const [[za, ya], [zb, yb]] = def.neutralLine, ext = 0.12;
      const dz = zb - za, dy = yb - ya, n = Math.hypot(dz, dy) || 1;
      const A = [za - (ext * dz) / n, ya - (ext * dy) / n], B = [zb + (ext * dz) / n, yb + (ext * dy) / n];
      const xs = [...Array(STEPS + 1)].map((_, i) => -0.25 + ((LB + 0.5) * i) / STEPS);
      const pts = [...xs.map((x) => project(world(x, ...A))), ...xs.reverse().map((x) => project(world(x, ...B)))];
      el("path", { d: `${path(pts)} Z`, class: "fb-neutral-layer" }, g3);
    }
    // fibres, the farthest first
    const fibres = sec.fibres.map(([z, y]) => {
      const pts = [];
      for (let i = 0; i <= STEPS; i++) pts.push(project(world((LB * i) / STEPS, z, y)));
      return { pts, y, z, depth: pts.reduce((s, p) => s + p[2], 0) / pts.length };
    }).sort((a, b) => a.depth - b.depth);
    for (const f of fibres) {
      el("path", { d: path(f.pts), fill: "none", style: `stroke:${tint(f.y, f.z)}; stroke-width:1.9px`, "stroke-linecap": "round" }, g3);
    }
    if (slices) for (let i = 1; i < SLICES - 1; i++) sliceLine(g3, (LB * i) / (SLICES - 1), "fb-slice");
    face(g3, near, "fb-face fb-face-near");
    loads3d();                                    // N, V, M always; V_z, M_y, M_x when their sliders are not zero
    if (stresses) stresses3d();
    // axes of the 3D view, in a corner
    const o = project([0, 0, 0]), d = (v) => { const p = project(v); return [p[0] - o[0], p[1] - o[1]]; };
    axes(g3, [80, dy > 0 ? 380 : 340], [["x", d([1, 0, 0])], ["y", d([0, dy, 0])], ["z", d([0, 0, dy])]], 38);
  }

  /* ---------- profile (side view) ---------- */
  const P = ([X, Y]) => [PR.x0 + SC * X, PR.cy - SC * (Y - mid)];
  function drawProfile() {
    const along = (y, a = 0, b = LB, z = sec.zG) => [...Array(STEPS + 1)].map((_, i) => P(def.point(a + ((b - a) * i) / STEPS, y, z)));
    const top = along(sec.ymax), bottom = along(sec.ymin);
    body = el("path", { d: `${path(top)} ${path(bottom.slice().reverse()).replace("M", "L")} Z`, class: "fb-profile-body" }, gP);
    taken = [[575, 664, 720, H]];                        // the axes of the side view
    // one fibre per height: the one nearest to the viewer (largest z), coloured by its lengthening
    const front = new Map();
    for (const [z, y] of sec.fibres) { const k = y.toFixed(3); if (!front.has(k) || z > front.get(k)[0]) front.set(k, [z, y]); }
    for (const [z, y] of front.values()) el("path", { d: path(along(y, 0, LB, z)), fill: "none", style: `stroke:${tint(y, z)}; stroke-width:2.1px` }, gP);
    // sections (straight lines, or "S" curves when warped)
    const sectionAt = (x) => [...Array(13)].map((_, j) => P(def.point(x, sec.ymin + ((sec.ymax - sec.ymin) * j) / 12)));
    for (let i = 0; i < SLICES; i++) {
      if (!slices && i > 0 && i < SLICES - 1) continue;
      el("path", { d: path(sectionAt((LB * i) / (SLICES - 1))), class: "fb-section-line", fill: "none" }, gP);
    }
    // the neutral fibre, slightly longer than the beam
    // (seen from the front: where the front fibres keep their length)
    const yn = Math.abs(def.kz) > 1e-9 ? sec.yG + (def.aN + def.ky * (sec.zmax - sec.zG)) / def.kz : null;
    if (def.neutralInside && yn !== null && yn > sec.ymin && yn < sec.ymax) {
      const n = along(yn, -0.3, LB + 0.3, sec.zmax);
      el("path", { d: path(n), class: "line dashed c-pivot", fill: "none" }, gP);
      label(gP, "small c-pivot").update(n[5][0], n[5][1] - 15, Lb.neutralFibre);
    }
    rightAngle();
    if (stresses) stressesProfile();      // first: N, V, M are then placed where nothing is drawn yet
    loads();
    axes(gP, [610, yDown ? 690 : 728], [["x", [1, 0]], ["y", [0, -dy]], ["z", [0, 0], yDown ? "⊗" : "⊙"]], 34);
  }

  // the angle between a section and the fibre at G, in the middle of the beam: right (□) or not (γ)
  function rightAngle() {
    const x = LB / 2, h = 1e-3;
    const o = def.point(x, sec.yG);
    const fx = def.point(x + h, sec.yG), sy = def.point(x, sec.yG + h);
    const u = [fx[0] - o[0], fx[1] - o[1]], v = [sy[0] - o[0], sy[1] - o[1]];
    const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v));
    const [ox, oy] = P(o), a = Math.atan2(u[1], u[0]), b = Math.atan2(v[1], v[0]);
    if (Math.abs(cos) < 0.02) {
      const s = 12, p1 = [ox + s * Math.cos(a), oy - s * Math.sin(a)], p3 = [ox + s * Math.cos(b), oy - s * Math.sin(b)];
      el("polyline", { points: `${p1} ${p1[0] + p3[0] - ox},${p1[1] + p3[1] - oy} ${p3}`, class: "line-thin c-angle", fill: "none" }, gP);
    } else {
      const r = 22, d = (t) => [ox + r * Math.cos(t), oy - r * Math.sin(t)];
      const [x0, y0] = d(a), [x1, y1] = d(b);
      el("path", { d: `M ${x0} ${y0} A ${r} ${r} 0 0 ${b > a ? 0 : 1} ${x1} ${y1}`, class: "line-thin c-angle", fill: "none" }, gP);
      label(gP, "small c-angle").update(ox + 36 * Math.cos((a + b) / 2), oy - 36 * Math.sin((a + b) / 2), Lb.notRight);
    }
  }

  // a big + or − next to the name of a load
  const sign = (g, cls, x, y, v) => el("text", { x, y, class: `fb-sign ${cls}`, "text-anchor": "middle", "dominant-baseline": "middle" }, g).append(v > 0 ? "+" : "−");
  // a label and its sign side by side, the sign just after the text
  // align: "center" = the name centred on x; "start" = the name begins at x; "end" = its sign ends at x
  function named(g, cls, x, y, text, v, align = "center") {
    const l = label(g, `small ${cls}`).update(x, y, text);
    let w = 24;
    try { const b = l.getBBox(); if (b.width) w = b.width; } catch { /* not rendered */ }
    const cx = align === "start" ? x + w / 2 : align === "end" ? x - w / 2 - 30 : x - 15;   // centre: name and sign together
    if (cx !== x) l.update(cx, y, text);
    sign(g, cls, cx + w / 2 + 15, y, v);
    return l;
  }

  // N, V, M on the two end faces of the piece (same conventions as the internal-forces applet);
  // the length of each arrow (the sweep of the moment's arc) grows with its intensity
  function loads() {
    // next to the face (beyond the stresses) V⃗, then N⃗ on its line through G; their names and the arc of M⃗
    // (a free vector) go to the first free spot among a few, so nothing is ever drawn over anything else
    for (const end of [0, LB]) {
      const o = def.point(end, sec.yG);
      const fx = def.point(end + 1e-3, sec.yG), t = [fx[0] - o[0], fx[1] - o[1]], nt = Math.hypot(...t);
      const ux = t[0] / nt, uy = -t[1] / nt;                     // svg direction of the fibres
      const out = end === 0 ? -1 : 1;                            // outward from the face
      const sh = profileRoom(end), [ox, oy] = [P(o)[0] + out * sh * ux, P(o)[1] + out * sh * uy];
      const at = (d) => [ox + out * d * ux, oy + out * d * uy];   // d px further out along the fibre
      const nameBox = (x, y, w = 62) => [x - w / 2, y - 11, x + w / 2, y + 11];   // a name and its sign (centred block)
      let d0 = 10;
      // M⃗ always at the same place: its arc right beside the end, at the height of G (open towards the beam), its name
      // above it; then N⃗ beyond it on its line through G
      const hasV = show.V && Math.abs(state.V) > 1e-9, r = 30, cM = at((hasV ? 34 : 10) + r + 4);
      if (show.M && Math.abs(state.M) > 1e-9) {
        // M > 0: ↺ on the right face, ↻ on the left face
        const ccw = (end === 0 ? -1 : 1) * Math.sign(state.M) > 0;
        const sweep = 40 + 240 * Math.abs(state.M), base = Math.atan2(-uy * out, ux * out) * 180 / Math.PI;
        const g = arcArrow(gP, CLS.M).update(cM[0], cM[1], r, base - (ccw ? 1 : -1) * sweep / 2, ccw ? sweep : -sweep);
        taken.push([cM[0] - r - 6, cM[1] - r - 6, cM[0] + r + 6, cM[1] + r + 6]);
        take(named(gP, CLS.M, cM[0], cM[1] - r - 16, `vec(M) ${ccw ? "↺" : "↻"}`, state.M), 18);
      }
      if (show.V && Math.abs(state.V) > 1e-9) {
        // V > 0: down on the right face, up on the left face
        const dir = (end === 0 ? 1 : -1) * Math.sign(state.V), L = 12 + 70 * Math.abs(state.V);
        const [bx, by] = at(d0), tip = [bx, by - (dir * L) / 2];
        take(arrow(gP, CLS.V).update(bx, by + (dir * L) / 2, tip[0], tip[1]), 3);
        const c = choose([[0, -dir * 14], [out * 40, -dir * 4], [-out * 40, -dir * 4], [out * 40, dir * L], [out * 40, dir * L / 2], [0, -dir * 36]].map(([dx, dy]) => {
          const x = tip[0] + dx, y = tip[1] + dy; return { x, y, boxes: [nameBox(x, y)] };
        }));
        named(gP, CLS.V, c.x, c.y, "vec(V)", state.V);
        d0 += 24;
      }
      d0 += 2 * r + 16;
      if (show.N && Math.abs(state.N) > 1e-9) {
        const L = 14 + 60 * Math.abs(state.N), a = at(d0), b = at(d0 + L), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const g = state.N > 0 ? arrow(gP, CLS.N).update(a[0], a[1], b[0], b[1]) : arrow(gP, CLS.N).update(b[0], b[1], a[0], a[1]);
        take(g, 3);
        named(gP, CLS.N, m[0], m[1] + 22, "vec(N)", state.N);
      }
    }
  }

  /* ---------- cross-section ---------- */
  // seen by an observer on the right of the side view, looking towards −x: z points to the left
  const S = (z, y) => [SE.cx - SC * (z - sec.zG), SE.cy - SC * (y - sec.yG)];
  function drawSection() {
    for (const p of sec.parts) {
      if (p.type === "rect") {
        const [xa, y0] = S(p.z0, p.y1), [xb, y1] = S(p.z1, p.y0);
        el("rect", { x: Math.min(xa, xb), y: y0, width: Math.abs(xb - xa), height: y1 - y0, class: "fb-section" }, gS);
      } else {
        const [cx, cy] = S(0, 0), circle = (r) => `M ${cx - SC * r} ${cy} a ${SC * r} ${SC * r} 0 1 0 ${2 * SC * r} 0 a ${SC * r} ${SC * r} 0 1 0 ${-2 * SC * r} 0 Z`;
        el("path", { d: circle(p.r1) + (p.r0 > 0 ? ` ${circle(p.r0)}` : ""), class: "fb-section", "fill-rule": "evenodd" }, gS);
      }
    }
    el("path", { d: edges.map(([a, b]) => path([S(...a), S(...b)])).join(" "), class: "fb-section-edge", fill: "none" }, gS);
    // fibres: dots (colour, and size if chosen)
    for (const [z, y] of sec.fibres) {
      const [x, yy] = S(z, y);
      el("circle", { cx: x, cy: yy, r: stresses ? 0 : 3.2, style: `fill:${tint(y, z)}` }, gS);
    }
    if (stresses) stressesSection();
    // axes y, z through G (x seen end-on), and G
    const [gx, gy] = S(sec.zG, sec.yG);
    // seen from the right: y up → z to the left; y down → z to the right; x always towards the observer (⊙), through G
    axes(gS, [gx, gy], [["y", [0, -dy]], ["z", [-dy, 0]]], 72);
    el("circle", { cx: gx, cy: gy, r: 9, class: "line-thin c-guide", fill: "none" }, gS);
    label(gS, "small c-guide").update(gx + 18, gy + 18, "x");
    el("circle", { cx: gx, cy: gy, r: 3.5, class: "solid c-pivot" }, gS);
    label(gS, "small c-pivot").update(gx - 14, gy + 14, "G");
    // neutral axis (if it crosses the section): horizontal, or inclined when M_y acts too
    if (def.neutralInside && def.neutralLine) {
      const [[za, ya], [zb, yb]] = def.neutralLine, dz = zb - za, dy = yb - ya, n = Math.hypot(dz, dy) || 1, e = 0.28;
      const A = S(za - (e * dz) / n, ya - (e * dy) / n), B = S(zb + (e * dz) / n, yb + (e * dy) / n);
      el("line", { x1: A[0], y1: A[1], x2: B[0], y2: B[1], class: "line dashed c-pivot" }, gS);
      const R = A[0] < B[0] ? B : A;          // right end: the left one is where the z axis is named
      label(gS, "small c-pivot").update(R[0] + 8, R[1] - 15, Lb.neutralAxis);
    } else if (Math.abs(state.M) > 1e-9 || Math.abs(state.My) > 1e-9) {
      label(gS, "small c-muted").update(SE.cx, H - 20, Lb.noNeutral);
    }
    // lengthening of the fibres along y, in coloured bands
    // not clipped; 40 px per unit, reduced only if it would leave the drawing (±95 px of room)
    const top = S(0, sec.ymax)[1], bot = S(0, sec.ymin)[1];
    const peak = Math.max(1e-9, ...[sec.ymax, sec.ymin].map((y) => Math.abs(def.levelRaw(y, sec.zG))));
    // with the stresses shown, ε and σ side by side (σ = E · ε: the same shape), each a little narrower
    const both = stresses && hasSigma(), XE = both ? STRAIN_X - 28 : STRAIN_X;
    const k = Math.min(both ? 30 : 40, (both ? 36 : 95) / peak);
    const n = 40, ys = (i) => sec.ymax - ((sec.ymax - sec.ymin) * i) / n;
    const bands = (X0, val, colour, k2) => {
      for (let i = 0; i < n; i++) {
        const ya = ys(i), yb = ys(i + 1), pa = S(0, ya)[1], pb = S(0, yb)[1], ea = val(ya) * k2, eb = val(yb) * k2;
        el("polygon", { points: `${X0},${pa} ${X0 + ea},${pa} ${X0 + eb},${pb} ${X0},${pb}`, style: `fill:${colour((ya + yb) / 2)}; stroke:none` }, gS);
      }
      el("line", { x1: X0, y1: top - 8, x2: X0, y2: bot + 8, class: "line-thin c-guide" }, gS);
      label(gS, "small c-tension").update(X0 + 18, top - 18, "+");
      label(gS, "small c-compression").update(X0 - 18, top - 18, "−");
    };
    bands(XE, (y) => def.levelRaw(y, sec.zG), (y) => tint(y, sec.zG), k);
    label(gS, "small c-muted").update(XE, bot + 22, "ε");
    if (both) {
      const XS = STRAIN_X + 50, sPeak = Math.max(1e-9, ...[sec.ymax, sec.ymin].map((y) => Math.abs(sigmaAt(y))));
      bands(XS, sigmaAt, (y) => (sigmaAt(y) > 0 ? "var(--c-tension)" : "var(--c-compression)"), 36 / sPeak);
      label(gS, "small c-muted").update(XS, bot + 22, "σ");
    }
  }

  /* ---------- the six internal forces in the 3D view (optional) ---------- */
  // on the right face the positive directions are +x, −y (V, beam convention), +z, and the moments +x, +y, +z;
  // on the left face, the opposite. Moments are drawn as double-headed vectors, set beside G (free vectors).
  function loads3d() {
    const items = [
      ["N", [1, 0, 0], false, [0, 0, 0]], ["V", [0, -1, 0], false, [0, 0, 0]], ["Vz", [0, 0, dy], false, [0, 0, 0]],
      // moments: [distance of the centre of the arc from the face, radius]
      ["T", [1, 0, 0], true, [0.3, 0.68]], ["M", [0, 0, 1], true, [0.95, 0.32]], ["My", [0, dy, 0], true, [1.75, 0.32]],
    ];
    for (const end of [0, LB]) {
      const out = end === 0 ? -1 : 1, g = def.point(end, sec.yG, sec.zG);
      const room = onFace(end) ? SIG + 0.1 : 0;          // the σ arrows sit next to the face
      const o = [g[0] - LB / 2 + out * (0.12 + room), g[1] - mid, g[2]];
      for (const [k, dir, moment, off] of items) {
        const v = state[k];
        if (!show[k] || Math.abs(v) < 1e-9) continue;
        const d = dir.map((c) => c * out * Math.sign(v));
        let b;
        if (moment) b = turning(dir, d, [o[0] + out * off[0], o[1], o[2]], off[1], Math.abs(v), CLS[k], k === "M" ? out : 0);
        else {
          const len = 0.25 + 0.75 * Math.abs(v), base = o, tip = base.map((c, i) => c + d[i] * len), a = project(base);
          b = project(tip);
          arrow(g3, CLS[k], { head: 20, width: 20 }).update(a[0], a[1], b[0], b[1]);
        }
        // name and sign on both ends, on the outer side
        const ly = b[1] + (k === "N" ? 18 : -12);       // N below its arrow, clear of the moment discs
        named(g3, CLS[k], b[0] + out * 16 - (out < 0 ? 30 : 0), ly, `vec(${SYM[k]})`, v);
      }
    }
  }

  // a moment in 3D: a turning arrow (right-hand rule about d) in a light disc of the same colour, the plane it turns in
  // face (±1): the in-plane moment M is drawn like in the side view, the arc centred on the outward side
  // of the face, its open side towards the beam
  function turning(dir, d, c, r, size, cls, face = 0) {
    const ax = dir.findIndex((x) => x !== 0), e1 = [0, 0, 0], e2 = [0, 0, 0];
    e1[(ax + 1) % 3] = 1;
    e2[(ax + 2) % 3] = Math.sign(d[ax]);                 // e1 × e2 = d: increasing angle turns about d
    const at = (th, rr = r) => project(c.map((ci, i) => ci + rr * (Math.cos(th) * e1[i] + Math.sin(th) * e2[i])));
    const ring = [...Array(41)].map((_, i) => at((2 * Math.PI * i) / 40, r * 1.3));
    el("path", { d: `${path(ring)} Z`, class: `fb-moment-plane ${cls}` }, g3);
    const sweep = (0.7 + 1.0 * size) * Math.PI;
    const th0 = (face ? (face > 0 ? 0 : Math.PI) : Math.PI / 2) - sweep / 2;   // for M, e1 = x: angle 0 is +x
    const pts = [...Array(31)].map((_, i) => at(th0 + (sweep * i) / 30));
    el("path", { d: path(pts), class: `line fb-turn ${cls}`, fill: "none" }, g3);
    const [ex, ey] = pts[30], dx = ex - pts[27][0], dy2 = ey - pts[27][1], dn = Math.hypot(dx, dy2) || 1;
    arrow(g3, cls, { head: 20, width: 20 }).update(ex - (24 * dx) / dn, ey - (24 * dy2) / dn, ex, ey);   // full-size head even on a short last bit
    return pts[30];
  }

  /* ---------- stresses on the end faces ---------- */
  // σ is drawn in the colours of the fibres (red: it pulls, tension; blue: it pushes, compression), τ in the
  // colour of V (in the plane of the section). Qualitative:
  // σ = ±1 and τ (mean) = ±1 give arrows of SIG / TAU units; small arrows, one per fibre (one per ΔA)
  const SIG = 0.32, TAU = 0.1;
  const SHEAD = { head: 10, width: 11 };   // stress arrows: a bit thicker than the fibres, wide heads (well seen)      // a τ arrow never longer than the gap between two fibres (they stay distinct)
  const stressPoints = () => sec.fibres;
  // the longest τ arrow stays readable: when the real τ peaks well above its mean (web of an I),
  // all τ arrows are scaled down together, so their proportions stay true
  const tauScale = () => 1 / Math.max(1, ...stressPoints().map(([, y]) => Math.hypot(field.tauY(y), field.tauZ())));
  function stresses3d() {
    const ts = tauScale();
    for (const end of faces()) {
      const out = end === 0 ? -1 : 1;
      let topSig = null, botTau = null;
      for (const [z, y] of stressPoints()) {
        const p0 = world(end, z, y), a = project(p0);
        // σ is perpendicular to the face itself (turned by bending, curved when the section warps):
        // its normal from two directions in the face, oriented outward (the side the fibre leaves by)
        const h = 1e-3, sub = (a2, b2) => a2.map((c, i) => c - b2[i]);
        const dyv = sub(world(end, z, y + h), world(end, z, y - h)), dzv = sub(world(end, z + h, y), world(end, z - h, y));
        let nv = [dyv[1] * dzv[2] - dyv[2] * dzv[1], dyv[2] * dzv[0] - dyv[0] * dzv[2], dyv[0] * dzv[1] - dyv[1] * dzv[0]];
        const t = sub(world(end + out * h, z, y), p0);
        if (nv.reduce((a2, c, i) => a2 + c * t[i], 0) < 0) nv = nv.map((c) => -c);
        const nn = Math.hypot(...nv) || 1, ux = nv.map((c) => c / nn);
        const sg = field.sigma(y, z);
        if (Math.abs(sg) > 0.02) {
          const tip = p0.map((c, i) => c + ux[i] * SIG * sg), b = project(tip);
          // from the face: tension outward (it pulls), compression into the piece (it pushes)
          arrow(g3, `fb-stress ${sg > 0 ? "c-tension" : "c-compression"}`, SHEAD).update(a[0], a[1], b[0], b[1]);
          if (!topSig || b[1] < topSig[1]) topSig = b;
        }
        // τ in the plane of the face: −y on the right face for V > 0 (beam convention), +z for V_z > 0
        const ty = -out * field.tauY(y), tz = out * dy * field.tauZ();
        if (Math.hypot(ty, tz) > 0.02) {
          const tip = [p0[0], p0[1] + ty * TAU * ts, p0[2] + tz * TAU * ts], b = project(tip);
          arrow(g3, `fb-stress ${CLS.V}`, SHEAD).update(a[0], a[1], b[0], b[1]);
          if (!botTau || b[1] > botTau[1]) botTau = b;
        }
      }
      if (topSig) label(g3, "small").update(topSig[0] + out * 14, topSig[1] - 12, "σ");
      if (botTau) label(g3, `small ${CLS.V}`).update(botTau[0] + out * 14, botTau[1] + 14, "τ");
    }
  }
  // side view: the distribution of σ along the height on the end faces (arrows and their envelope),
  // its largest value σ_max and where it is zero; on demand, the resultants T (of the σ that pull) and
  // C (of those that push), and the internal lever arm d between them: they form the couple M
  const SIG_K = 0.45 * SC;
  const sigmaAt = (y) => field.sigma(y, sec.zG);
  const hasSigma = () => [...Array(13)].some((_, j) => Math.abs(sigmaAt(sec.ymin + ((sec.ymax - sec.ymin) * j) / 12)) > 0.03);
  // T and C: sums of σ · ΔA over the fibres (one fibre per ΔA), as mean values, and the height where each acts
  function resultants() {
    let t = 0, ty = 0, c = 0, cy = 0;
    for (const [z, y] of sec.fibres) {
      const sg = field.sigma(y, z);
      if (sg > 0) { t += sg; ty += sg * y; } else { c -= sg; cy -= sg * y; }
    }
    const n = sec.fibres.length;
    return { T: t / n, yT: t ? ty / t : null, C: c / n, yC: c ? cy / c : null };
  }
  const resLen = (v) => { const r = resultants(), big = Math.max(r.T, r.C, 1e-9); return 14 + 50 * (v / big); };
  // room taken next to a face by what is drawn there (px), so N, V, M go beyond it
  function profileRoom(end) {
    // the most the stresses can take beside the face (σ ≤ 1, T ≤ 64 px and d): a CONSTANT room, so N, V and M stay
    // where they are while the loads change
    if (!onFace(end)) return 0;
    return showRes ? 64 + 34 : SIG_K + 16;
  }
  // a hollow arrow (outline only): a summary of the small arrows it stands for, not one more force
  function hollowArrow(g, cls, [x1, y1], [x2, y2]) {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, hw = 4, hh = 10, head = Math.min(16, L * 0.6);
    const nx = x2 - ux * head, ny = y2 - uy * head, px = -uy, py = ux;
    const pts = [[x1 + px * hw, y1 + py * hw], [nx + px * hw, ny + py * hw], [nx + px * hh, ny + py * hh], [x2, y2],
      [nx - px * hh, ny - py * hh], [nx - px * hw, ny - py * hw], [x1 - px * hw, y1 - py * hw]];
    el("polygon", { class: `fb-resultant ${cls}`, points: pts.map((p) => p.map((c) => c.toFixed(1)).join(",")).join(" ") }, g);
  }
  /* ---------- side view: nothing over anything ---------- */
  // boxes already used (x0, y0, x1, y1); a spot is free if it meets none, stays in the side view, keeps clear of
  // the section view, and (for the arc of M) does not cross the beam
  let body = null, taken = [];
  const FRAME = [6, 456, SE.cx - 120, H - 6];
  const meets = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const boxOf = (node, pad = 2) => {
    try { const b = node.getBBox(); if (b.width || b.height) return [b.x - pad, b.y - pad, b.x + b.width + pad, b.y + b.height + pad]; } catch { /* hidden */ }
    return null;
  };
  const take = (node, pad) => { const b = boxOf(node, pad); if (b) taken.push(b); return b; };
  const inFrame = (b) => b[0] >= FRAME[0] && b[2] <= FRAME[2] && b[1] >= FRAME[1] && b[3] <= FRAME[3];
  const onBeam = (pts) => {
    if (!body?.isPointInFill) return false;
    try { return pts.some(([x, y]) => body.isPointInFill(new DOMPoint(x, y))); } catch { return false; }
  };
  // the first candidate whose boxes are all free (else the one meeting the fewest), and mark it taken
  function choose(cands) {
    let best = null;
    for (const c of cands) {
      const bad = c.boxes.reduce((n, b) => n + taken.filter((t) => meets(b, t)).length + (inFrame(b) ? 0 : 2), 0) + (c.pts && onBeam(c.pts) ? 3 : 0);
      if (!best || bad < best.bad) best = { ...c, bad };
      if (bad === 0) break;
    }
    taken.push(...best.boxes);
    return best;
  }
  function faceFrame(end, y) {
    const out = end === 0 ? -1 : 1, h = 1e-3, a = P(def.point(end, y));
    const up = P(def.point(end, y + h)), f = P(def.point(end + out * h, y));
    let t = [up[0] - a[0], up[1] - a[1]];
    const tn = Math.hypot(...t) || 1;
    t = [t[0] / tn, t[1] / tn];                          // along the face, towards +y
    let nv = [-t[1], t[0]];
    if (nv[0] * (f[0] - a[0]) + nv[1] * (f[1] - a[1]) < 0) nv = [-nv[0], -nv[1]];
    return { a, n: nv, t };                              // point, outward normal, along the face
  }
  function stressesProfile() {
    const n = 12;
    if (!hasSigma()) return;
    for (const end of faces()) {
      const out = end === 0 ? -1 : 1, env = [];
      const g = el("g", { class: showRes ? "fb-faded" : "" }, gP);   // (the envelope kept, light, under T and C)
      let max = null, zero = null, prev = null;
      for (let j = 0; j <= n; j++) {
        const y = sec.ymin + ((sec.ymax - sec.ymin) * j) / n, sg = sigmaAt(y);
        const { a: [ax, ay], n: nv } = faceFrame(end, y), L = SIG_K * sg;
        const ex = ax + nv[0] * L, ey = ay + nv[1] * L;      // perpendicular to the face, from it (compression: into the beam)
        env.push([ex, ey]);
        if (!max || Math.abs(sg) > Math.abs(max.sg) + 1e-6) max = { sg, ex, ey, fx: ax, fy: ay, nv };
        if (prev && prev.sg * sg < 0) {                     // σ changes sign between two heights: zero there
          const f = prev.sg / (prev.sg - sg), yz = prev.y + (y - prev.y) * f;
          zero = P(def.point(end, yz));
        } else if (Math.abs(sg) < 1e-6 && j > 0 && j < n) zero = [ax, ay];
        prev = { sg, y };
        if (Math.abs(sg) < 0.03 || showRes) continue;       // under the resultants: only the envelope (the distribution)
        // tension pulls away from the face, compression pushes on it (arrows on the outer side in both cases)
        arrow(g, `fb-stress ${sg > 0 ? "c-tension" : "c-compression"}`, SHEAD).update(ax, ay, ex, ey);
      }
      el("path", { d: path(env), class: "line-thin c-guide", fill: "none" }, g);   // envelope of the arrows (crosses the face at σ = 0)
      // σ_max at the longest arrow (the top one when they are equal), σ = 0 where it changes sign
      const top = env[n], sTop = sigmaAt(sec.ymax);
      const ft = faceFrame(end, sec.ymax);
      const m = Math.abs(sTop) >= Math.abs(max.sg) - 1e-3 ? { sg: sTop, ex: top[0], ey: top[1], fx: ft.a[0], fy: ft.a[1], nv: ft.n } : max;
      const [bx, by] = m.sg > 0 ? [m.ex, m.ey] : [m.fx, m.fy];
      if (!showRes) take(label(gP, `small ${m.sg > 0 ? "c-tension" : "c-compression"}`).update(bx + m.nv[0] * 26, by + m.nv[1] * 26, "σ_max"));
      if (zero && !showRes) { const nz = faceFrame(end, sec.yG).n; take(label(gP, "small c-muted").update(zero[0] + nz[0] * 26, zero[1] + nz[1] * 26, "σ = 0")); }
      if (showRes) drawResultants(end);
      for (const ch of g.children) take(ch, 2);           // each arrow on its own: the free room between them stays usable
    }
  }
  function drawResultants(end) {
    const r = resultants(), pts = [], gP0 = gP, gR = el("g", {}, gP);
    gP = gR;
    try { resultantsIn(end, r, pts); } finally { gP = gP0; for (const ch of gR.children) take(ch, 2); }
  }
  function resultantsIn(end, r, pts) {
    // a label beside an arrow, on the side away from the other resultant (along the face)
    const side = (fr, sgn, L, text, cls) => label(gP, `small ${cls}`).update(
      fr.a[0] + fr.n[0] * L * 0.6 + fr.t[0] * 17 * sgn, fr.a[1] + fr.n[1] * L * 0.6 + fr.t[1] * 17 * sgn, text);
    if (r.yT !== null) {                                  // T pulls: from the face outward, perpendicular to it
      const fr = faceFrame(end, r.yT), L = resLen(r.T);
      hollowArrow(gP, "c-tension", fr.a, [fr.a[0] + fr.n[0] * L, fr.a[1] + fr.n[1] * L]);
      side(fr, r.yC !== null && r.yC > r.yT ? -1 : 1, L, "vec(T)", "c-tension");
      pts.push(fr.a);
    }
    if (r.yC !== null) {                                  // C pushes: its tip on the face
      const fr = faceFrame(end, r.yC), L = resLen(r.C);
      hollowArrow(gP, "c-compression", fr.a, [fr.a[0] - fr.n[0] * L, fr.a[1] - fr.n[1] * L]);   // from the face, into the beam
      side(fr, r.yT !== null && r.yT > r.yC ? -1 : 1, -L, "vec(C)", "c-compression");
      pts.push(fr.a);
    }
    if (pts.length < 2) return;
    // the internal lever arm d: a dimension line parallel to the face, between the lines of action of T and C
    const { n: nG } = faceFrame(end, sec.yG), off = resLen(r.T) + 14;
    const [p1, p2] = pts.map((q) => [q[0] + nG[0] * off, q[1] + nG[1] * off]);
    const tick = (q) => `M ${q[0] - nG[0] * 5} ${q[1] - nG[1] * 5} L ${q[0] + nG[0] * 5} ${q[1] + nG[1] * 5}`;
    el("path", { d: `M ${p1[0]} ${p1[1]} L ${p2[0]} ${p2[1]} ${tick(p1)} ${tick(p2)}`, class: "line-thin c-distance", fill: "none" }, gP);
    label(gP, "small c-distance").update((p1[0] + p2[0]) / 2 + nG[0] * 11, (p1[1] + p2[1]) / 2 + nG[1] * 11 - (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) < 40 ? 0 : 18), "d");
  }
  // the section (the right end face, seen from the right): σ ⊙ (tension, towards the viewer) or ⊗
  // (compression), the bigger the stronger; τ as small arrows in the plane
  // the smallest distance between two fibres of the section (px)
  const gap = () => {
    let d = Infinity;
    const f = sec.fibres;
    for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) d = Math.min(d, Math.hypot(f[i][0] - f[j][0], f[i][1] - f[j][1]));
    return SC * (Number.isFinite(d) ? d : 0.1);
  };
  function stressesSection() {
    const ts = tauScale();
    const rMax = Math.max(3.5, 0.47 * gap());
    for (const [z, y] of stressPoints()) {
      const [x, yy] = S(z, y), sg = field.sigma(y, z), a = Math.min(1, Math.abs(sg)), r = rMax * (0.45 + 0.55 * a);
      if (Math.abs(sg) > 0.02) {
        const cls = sg > 0 ? "c-tension" : "c-compression";
        el("circle", { cx: x, cy: yy, r, class: `fb-sigma-ring ${cls}` }, gS);
        if (sg > 0) el("circle", { cx: x, cy: yy, r: Math.max(1.4, r * 0.3), class: `solid ${cls}` }, gS);       // ⊙ pulls (towards the viewer)
        else { const q = r * 0.62; el("path", { d: `M ${x - q} ${yy - q} L ${x + q} ${yy + q} M ${x - q} ${yy + q} L ${x + q} ${yy - q}`, class: `fb-sigma-cross ${cls}` }, gS); }   // ⊗ pushes
      }
      const ty = field.tauY(y), tz = dy * field.tauZ();
      if (Math.hypot(ty, tz) > 0.02) {
        // right face: V > 0 down (screen down), V_z along +z (screen left, z points left)
        const L = TAU * SC * ts, dxs = -tz * L, dys = ty * L;
        arrow(gS, `fb-stress ${CLS.V}`, SHEAD).update(x, yy, x + dxs, yy + dys);
      }
    }
  }

  /* ---------- observations ---------- */
  function observations() {
    const o = Lb.obs, list = [];
    const n = Math.abs(state.N) > 1e-9, v = Math.abs(state.V) > 1e-9, m = Math.abs(state.M) > 1e-9;
    if (!n && !v && !m) list.push(o.none);
    if (n && !m) list.push(state.N > 0 ? o.tension : o.compression);
    if (m && !n) list.push(state.M > 0 ? o.bendingPos : o.bendingNeg, Math.abs(sec.yG - (sec.ymin + sec.ymax) / 2) > 1e-3 ? o.neutralOffCentre : o.neutralCentre);
    if (m && n) list.push(def.neutralInside ? o.neutralMoved : o.neutralOut);
    if (m && state.weak) list.push(o.weakAxis);
    if (v) list.push(o.shear, state.warp ? o.warpReal : o.warpPlane);
    if (show3d) {
      if (Math.abs(state.My) > 1e-9) list.push(m ? o.bendingInclined : o.bendingY);
      if (Math.abs(state.Vz) > 1e-9) list.push(o.shearZ);
      if (Math.abs(state.T) > 1e-9) list.push(state.shape === "round" || state.shape === "roundHollow" ? o.torsionRound : o.torsion);
    }
    list.push(v ? o.bernoulliV : o.bernoulli);
    if (stresses) {
      if (n || m || Math.abs(state.My) > 1e-9) list.push(m ? o.sigmaM : o.sigmaN, o.sigmaEps);
      if (showRes && (n || m || Math.abs(state.My) > 1e-9)) list.push(m && !n ? o.resM : o.resN);
      if (v || Math.abs(state.Vz) > 1e-9) list.push(tauReal ? o.tauReal : o.tauMean);
      if (v) list.push(o.tauM);
    }
    if (state.shape.startsWith("L") && m) list.push(o.angleL);
    obs.innerHTML = `<ul>${list.map((t) => `<li>${rich(t)}</li>`).join("")}</ul>`;
  }

  lesson.go(lesson.index);
  return { svg };
}
