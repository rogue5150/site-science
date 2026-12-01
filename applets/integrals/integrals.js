// How the stresses on a face add up to the internal forces: N = ∫ σ dA, V = ∫ τ dA, M = −∫ y · σ dA.
// Didactic: the face is cut into n pieces ΔAᵢ (horizontal strips), each carries a small force (σᵢ · ΔAᵢ or
// τᵢ · ΔAᵢ), they are added one by one (a "waterfall" of arrows end to end) and the sum gets closer to the
// integral as the pieces get thinner. Views: 2D (side view + the face seen from outside) or 3D (turns);
// right or left end of the piece. Real formulas here (not the qualitative drawing of the fibres scene):
// σ(y) = N / A − M · (y − y_G) / I, τ(y) = V · S(y) / (I · b(y)); y up from G, beam sign convention.

import { el, arrow, arcArrow, label, anchor, autoScaleLabels } from "../../lib/svg.js";
import { turn3d } from "../../lib/view3d.js";
import { animation } from "../../lib/anim.js";
import { segmented, selectRow, sliderHTML, definitionsBox, labelsChoice, labelsName } from "../../lib/controls.js";
import { makeTag } from "../../lib/labels.js";
import { makeZoomable } from "../../lib/zoom.js";
import { createLesson } from "../../lib/lesson.js";
import { sectionInfo, outlineEdges, SHAPE_IDS } from "../../shared/fibres/model.js";

const W = 1100, H = 690, CY = 300;
const PIECES = [2, 4, 8, 16, 32];          // rows of the grid of small pieces (squares)
const COL = { N: "c-normal", V: "c-shear", M: "c-bending" };
const SC0 = 200;                                   // px per unit of length: fixed, so a bigger section is drawn bigger
// fixed scales for the arrows (so doubling N doubles them, a bigger section shrinks σ): ~55 px for the reference
// stress of each sum on the solid rectangle of size 1 (σ = N / A for N = 1; τ_max = 1.5 V / A; σ_max = M · 0.5 / I)
const REF = (() => { const r = sectionInfo("rect"); return { A: r.A, I: r.I, h: r.ymax - r.ymin }; })();
const KSTRESS = { N: 55 * REF.A, V: 55 * REF.A / 1.5, M: 55 * REF.I / (REF.h / 2) };
const CELL_REF = (REF.h / 8) ** 2;                 // a square of the default grid
// a section made bigger or smaller (all lengths · k: A · k², I · k⁴)
function scaledSection(sec, k) {
  const part = (p) => (p.type === "rect" ? { ...p, z0: p.z0 * k, z1: p.z1 * k, y0: p.y0 * k, y1: p.y1 * k } : { ...p, r0: p.r0 * k, r1: p.r1 * k });
  return { ...sec, parts: sec.parts.map(part), A: sec.A * k * k, I: sec.I * k ** 4, Iy: sec.Iy * k ** 4, zG: sec.zG * k, yG: sec.yG * k,
    ymin: sec.ymin * k, ymax: sec.ymax * k, zmin: sec.zmin * k, zmax: sec.zmax * k, fibres: sec.fibres.map(([z, y]) => [z * k, y * k]) };
}

export function createIntegralScene({ layout, scene, rich, names, units: U, ui, params, startStep, onStep }) {
  const Lb = scene.labels;
  const state = { shape: "rect", size: 1, N: 0.8, V: 0, M: 0, sum: "N", n: 8, k: 1, view: "3d", end: "right", arrows: "stress", tau: "mean" };
  let view3 = { yaw: 20, pitch: 20 };   // the piece seen from its side, the face in front (right end)
  layout.stage.closest(".scene")?.classList.add("fb-wide");

  /* ---------- SVG ---------- */
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  const gD = el("g", {}, svg), gS = el("g", {}, svg), gH = el("g", {}, svg);
  el("line", { class: "line-thin c-guide", x1: 625, y1: 40, x2: 625, y2: H - 30, opacity: 0.5 }, svg);
  // the 3D view turns (lib/zoom.js gestures); its area exists only in 3D, so in 2D a drag moves the drawing
  const turn = el("rect", { x: 0, y: 30, width: 620, height: H - 40, fill: "transparent", class: "fb-orbit" }, svg);
  let grab = null;
  const orbit = {
    area: turn,
    onStart: () => { grab = { ...view3 }; },
    onMove: (dx, dy) => {
      if (!grab) return;
      const k = 0.4 * (W / (svg.getBoundingClientRect().width || W));
      view3 = { yaw: grab.yaw + dx * k, pitch: Math.max(-80, Math.min(80, grab.pitch + dy * k)) };
      draw();
    },
    onEnd: () => { grab = null; },
  };
  makeZoomable(svg, { stage: layout.stage, labels: ui, orbit, hint: false });
  const touchDevice = typeof matchMedia === "function" && matchMedia("(hover: none) and (pointer: coarse)").matches;

  /* ---------- display choices ---------- */
  const viewCtl = segmented({ label: Lb.view, options: [{ value: "2d", text: Lb.view2d }, { value: "3d", text: Lb.view3d }], value: "3d",
    onChange: (v) => { state.view = v; update(); } });
  const endCtl = segmented({ label: Lb.end, options: [{ value: "right", text: Lb.endRight }, { value: "left", text: Lb.endLeft }], value: "right",
    onChange: (v) => { state.end = v; view3 = { yaw: v === "left" ? -20 : 20, pitch: 20 }; update(); } });
  // the arrows on the face: the stress itself (σ, τ: what changes with N and with the size of the section) or the small
  // force of each square (σ · ΔA: what is added up); both on fixed scales
  const arrowsCtl = segmented({ label: Lb.arrows, options: [{ value: "stress", text: Lb.arrowsStress }, { value: "force", text: Lb.arrowsForce }], value: "stress",
    onChange: (v) => { state.arrows = v; update(); } });
  const tauCtl = segmented({ label: Lb.tau, options: [{ value: "mean", text: Lb.tauMean }, { value: "real", text: Lb.tauReal }], value: "mean",
    onChange: (v) => { state.tau = v; update(); } });
  // labels of N, V, M on the drawing: names, values or both (rule 19, like every applet)
  let labelMode = params?.get("labels") || "names", tag = makeTag(labelMode);
  const labelsCtl = labelsChoice(ui, { value: labelMode, onChange: (v) => { labelMode = v; tag = makeTag(v); update(); } });
  // a label beside its arrow grows away from it (anchored at its start or end, rule 30)
  const side = (lbl, dir) => anchor(lbl, dir >= 0 ? "start" : "end");
  const nvm = (k) => tag(`vec(${k})`, `${U.n(state[k], "none", 2)} [ø]`);
  layout.presentation.append(viewCtl.el, endCtl.el, arrowsCtl.el, tauCtl.el, labelsCtl.el);
  layout.onDisplay(() => update());   // the common display settings (text, formulas, lines, width) redraw the scene

  /* ---------- controls ---------- */
  const shapeCtl = selectRow({ id: "ig-shape", label: Lb.shape, options: SHAPE_IDS.map((id) => ({ value: id, text: Lb.shapes[id] })), value: state.shape,
    onChange: (v) => { state.shape = v; update(); } });
  const box = document.createElement("div");
  // data-default: what a double click (double tap) puts back (rule 27): no load, normal size, 8 rows, no square added
  const DEF = { N: 0, V: 0, M: 0, size: 1, n: PIECES.indexOf(8), k: 0 };
  const slider = (id, text, min, max, step) => sliderHTML({ id: `ig-${id}`, text: names(text), min, max, step, def: DEF[id] });
  box.innerHTML = slider("size", Lb.size, 0.6, 1.5, 0.05) + ["N", "V", "M"].map((k) => slider(k, Lb.sliders[k], -1, 1, 0.05)).join("")
    + slider("n", Lb.pieces, 0, PIECES.length - 1, 1) + slider("k", Lb.added, 0, 2000, 1)
    + `<div class="ig-play"><button type="button" class="btn" id="ig-play">${Lb.play}</button><button type="button" class="btn" id="ig-all">${Lb.all}</button></div>`;
  layout.controls.append(shapeCtl.el, box);
  const q$ = (s) => layout.controls.querySelector(s);
  // typing a value (rule 31): n is one of the allowed grids (the nearest), the size is typed as the area A it gives
  const nIn = q$("#ig-n"), sizeIn = q$("#ig-size");
  nIn.toDisplay = (i) => PIECES[Math.round(i)];
  nIn.fromDisplay = (n) => PIECES.reduce((best, p, i) => (Math.abs(p - n) < Math.abs(PIECES[best] - n) ? i : best), 0);
  const area1 = () => scaledSection(sectionInfo(state.shape), 1).A;     // A grows like size²
  sizeIn.toDisplay = (s) => area1() * s * s;
  sizeIn.fromDisplay = (A) => Math.sqrt(Math.max(0, A) / area1());
  for (const k of ["N", "V", "M", "size"]) q$(`#ig-${k}`).addEventListener("input", (e) => { state[k] = +e.target.value; update(); });
  q$("#ig-n").addEventListener("input", (e) => { const all = state.k >= total(); state.n = PIECES[Math.round(+e.target.value)]; build(); state.k = all ? total() : Math.min(state.k, total()); update(); });
  q$("#ig-k").addEventListener("input", (e) => { stop(); state.k = Math.round(+e.target.value); update(); });
  // whole numbers (pieces, squares added): a typed value goes to the nearest one (rule 31)
  nIn.dataset.typed = "nearest"; q$("#ig-k").dataset.typed = "nearest";
  q$("#ig-all").addEventListener("click", () => { stop(); state.k = total(); update(); });
  // ▶ / ⏸ (lib/anim.js): the squares are added one after the other, about 6 s whatever the grid (1/160 of them every 40 ms)
  let shown = 0;                                                 // squares added so far, with its fraction
  const anim = animation((dt) => {
    shown = Math.min(total(), shown + (Math.max(1, Math.round(total() / 160)) * dt) / 0.04);
    state.k = Math.floor(shown);
    if (state.k >= total()) anim.halt();
    update();
  });
  q$("#ig-play").addEventListener("click", () => {
    if (anim.playing) { stop(); return; }
    state.k = shown = 0; update();
    anim.start();
  });
  function stop() { anim.halt(); }

  // the sum shown (first control), then in the formulas box the definitions and the sums
  const sumCtl = segmented({ label: Lb.sumOf, options: ["N", "V", "M"].map((k) => ({ value: k, text: k })), value: "N",
    onChange: (v) => { state.sum = v; update(); } });
  const defs = definitionsBox(ui, Object.values(Lb.defs), rich);
  const outBox = document.createElement("div");
  outBox.className = "formula-block";
  const obs = document.createElement("div");
  obs.className = "observations";
  layout.formulas.append(defs, outBox, obs);
  // what is added up: the first control, right under the drawing (the whole drawing follows it)
  layout.controls.prepend(sumCtl.el);

  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (step, i) => {
      onStep?.(i); stop();
      const setup = { ...(step.setup || {}) };
      Object.assign(state, { N: 0, V: 0, M: 0, size: 1 }, setup);
      build();
      if (setup.k === "all") state.k = total();
      if (setup.end) view3 = { yaw: setup.end === "left" ? -20 : 20, pitch: 20 };
      update();
    },
  });

  /* ---------- the section cut into pieces ---------- */
  let sec, polys, cells = [], rows = [], sigma, tau, b;
  const circle = (r, n = 72) => [...Array(n)].map((_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)]);
  // Sutherland–Hodgman: keep the part of a polygon with y ≥ ya (sign 1) or y ≤ yb (sign −1)
  function clipY(pts, y0, s) {
    const res = [], inside = (p) => s * (p[1] - y0) >= -1e-12;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (inside(p)) res.push(p);
      if (inside(p) !== inside(q)) { const t = (y0 - p[1]) / (q[1] - p[1]); res.push([p[0] + t * (q[0] - p[0]), y0]); }
    }
    return res;
  }
  const band = (pts, ya, yb) => clipY(clipY(pts, ya, 1), yb, -1);
  const shoelace = (pts) => {
    let a = 0, cz = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const [z1, y1] = pts[i], [z2, y2] = pts[(i + 1) % pts.length], c = z1 * y2 - z2 * y1;
      a += c; cz += (z1 + z2) * c; cy += (y1 + y2) * c;
    }
    return a ? { a: Math.abs(a) / 2, z: cz / (3 * a), y: cy / (3 * a) } : { a: 0, z: 0, y: 0 };
  };
  // area and centroid of the section between ya and yb (holes subtracted)
  function bandArea(ya, yb) {
    let A = 0, Z = 0, Y = 0;
    for (const p of polys) {
      const r = shoelace(band(p.pts, ya, yb)), s = p.hole ? -1 : 1;
      A += s * r.a; Z += s * r.a * r.z; Y += s * r.a * r.y;
    }
    return A > 1e-12 ? { A, z: Z / A, y: Y / A } : { A: 0, z: sec.zG, y: (ya + yb) / 2 };
  }
  function build() {
    sec = scaledSection(sectionInfo(state.shape), state.size);
    polys = sec.parts.flatMap((p) => p.type === "rect"
      ? [{ pts: [[p.z0, p.y0], [p.z1, p.y0], [p.z1, p.y1], [p.z0, p.y1]], hole: false }]
      : [{ pts: circle(p.r1), hole: false }, ...(p.r0 > 0 ? [{ pts: circle(p.r0), hole: true }] : [])]);
    b = (y) => sec.parts.reduce((s, p) => {
      if (p.type === "rect") return s + (y > p.y0 && y < p.y1 ? p.z1 - p.z0 : 0);
      const c = (r) => (Math.abs(y) < r ? 2 * Math.sqrt(r * r - y * y) : 0);
      return s + c(p.r1) - c(p.r0);
    }, 0);
    const Sabove = (y) => { const r = bandArea(y, sec.ymax + 1); return r.A * (r.y - sec.yG); };
    sigma = (y) => state.N / sec.A - (state.M * (y - sec.yG)) / sec.I;
    tau = (y) => {
      if (state.tau === "mean") return state.V / sec.A;          // spread evenly over the whole section (the default)
      const w = b(y); return w > 1e-9 ? (state.V * Sabove(y)) / (sec.I * w) : 0;   // real: V · S(y) / (I · b(y))
    };
    // a grid of small squares over the section (n rows), each cut to the section: the pieces ΔA_i, added
    // row by row from the top, left to right; the rows are also kept (the side view and the sums use them)
    const hgt = (sec.ymax - sec.ymin) / state.n, m = Math.max(1, Math.round((sec.zmax - sec.zmin) / hgt)), wid = (sec.zmax - sec.zmin) / m;
    cells = []; rows = [];
    for (let r = 0; r < state.n; r++) {
      const yb = sec.ymax - r * hgt, ya = yb - hgt, row = { r, ya, yb, cells: [] };
      for (let c = 0; c < m; c++) {
        const z0 = sec.zmin + c * wid, z1 = z0 + wid, q = cellArea(z0, z1, ya, yb);
        if (q.A < 1e-7) continue;
        const sg = sigma(q.y), t = tau(q.y);
        const cell = { idx: cells.length, r, z0, z1, ya, yb, A: q.A, z: q.z, y: q.y, polys: q.polys, sigma: sg, tau: t, dN: sg * q.A, dV: t * q.A, dM: -(q.y - sec.yG) * sg * q.A };
        cells.push(cell); row.cells.push(cell);
      }
      rows.push(row);
    }
  }
  const total = () => cells.length;
  // a square of the grid cut to the section (holes subtracted): its area, its centroid, its polygons
  function cellArea(z0, z1, ya, yb) {
    let A = 0, Z = 0, Y = 0;
    const out = [];
    for (const p of polys) {
      const c = clipZ(clipZ(band(p.pts, ya, yb), z0, 1), z1, -1), r = shoelace(c), sg = p.hole ? -1 : 1;
      if (c.length > 2) out.push(c);
      A += sg * r.a; Z += sg * r.a * r.z; Y += sg * r.a * r.y;
    }
    return A > 1e-12 ? { A, z: Z / A, y: Y / A, polys: out } : { A: 0, z: 0, y: 0, polys: [] };
  }
  function clipZ(pts, z0, s) {
    const res = [], inside = (p) => s * (p[0] - z0) >= -1e-12;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (inside(p)) res.push(p);
      if (inside(p) !== inside(q)) { const t = (z0 - p[0]) / (q[0] - p[0]); res.push([z0, p[1] + t * (q[1] - p[1])]); }
    }
    return res;
  }

  /* ---------- update ---------- */
  function update() {
    build();
    state.k = Math.max(0, Math.min(state.k, total()));
    viewCtl.set(state.view); endCtl.set(state.end); sumCtl.set(state.sum); shapeCtl.set(state.shape); arrowsCtl.set(state.arrows); tauCtl.set(state.tau);
    // the names of the arrows follow the sum: σ for N and M, τ for V
    const sym = state.sum === "V" ? "τ" : "σ";
    for (const [v, t] of [["stress", Lb.arrowsStress], ["force", Lb.arrowsForce]]) {
      const btn = arrowsCtl.el.querySelector(`button[data-value="${v}"]`), txt = t.replace(/σ/g, sym);
      if (btn.textContent !== txt) { btn.textContent = txt; btn.dataset.text = txt; }
    }
    q$("#ig-size").value = state.size; q$("#ig-size-out").innerHTML = names(`A = ${U.n(sec.A, "none", 3)}`);
    for (const k of ["N", "V", "M"]) { q$(`#ig-${k}`).value = state[k]; q$(`#ig-${k}-out`).innerHTML = names(`${k} = ${U.n(state[k], "none", 2)}`); }
    q$("#ig-n").value = PIECES.indexOf(state.n); q$("#ig-n-out").textContent = `n = ${state.n}`;
    const kk = q$("#ig-k"); kk.max = total(); kk.value = state.k; q$("#ig-k-out").textContent = `k = ${state.k} / ${total()}`;
    q$("#ig-play").textContent = anim.playing ? Lb.pause : Lb.play;
    layout.setSummary(`${Lb.view} : ${state.view === "3d" ? Lb.view3d : Lb.view2d} ; ${Lb.end} : ${state.end === "left" ? Lb.endLeft : Lb.endRight} ; ${ui.labels} : ${labelsName(ui, labelMode)}`);
    turn.style.display = state.view === "3d" ? "" : "none";
    draw();
    formulas();
    lesson.update({ ...state, allAdded: state.k >= total() });
  }

  /* ---------- drawing ---------- */
  const right = () => state.end === "right";
  const out = () => (right() ? 1 : -1);                         // outward normal of the face, along x
  const vDir = () => (right() ? 1 : -1);                        // V > 0: down on the right end (screen +y), up on the left
  const fmt = (v) => U.n(v, "none", 3);
  const SCALE = () => SC0;
  // what a piece gives for the sum shown; the force of a piece drawn on the face (σ ΔA for N and M, τ ΔA for V)
  const part = (p) => (state.sum === "N" ? p.dN : state.sum === "V" ? p.dV : p.dM);
  const force = (p) => (state.sum === "V" ? p.dV : p.dN);
  const added = (c) => c.idx < state.k, current = (c) => c.idx === state.k - 1;
  const rowAdded = (row) => row.cells.filter(added);
  const sumOf = (list, f) => list.reduce((t, c) => t + f(c), 0);

  function draw() {
    for (const g of [gD, gS, gH]) g.replaceChildren();
    if (state.view === "3d") draw3d(); else draw2d();
    drawSum();
    hint();
    legend();
  }
  // the colours of the small arrows, at the bottom left of the drawing (fixed: nothing moves)
  function legend() {
    const items = [["c-tension", Lb.legend.tension, [1, 0]], ["c-compression", Lb.legend.compression, [1, 0]], [COL.V, Lb.legend.shear, [0, 1]]];
    items.forEach(([cls, text, [dx, dy]], i) => {
      const x = 24, y = H - 92 + i * 28;
      arrow(gH, `fb-stress ${cls}`, { head: 9, width: 9 }).update(x + (dy ? 14 : 0), y - (dy ? 10 : 0), x + (dx ? 34 : 14), y + (dy ? 10 : 0));
      el("text", { x: x + 46, y: y + 5, class: `ig-legend ${cls}` }, gH).append(text);
    });
  }
  function hint() {
    const text = touchDevice ? (state.view === "3d" ? ui.gestureTouch3d : ui.gestureTouch) : (state.view === "3d" ? ui.gestureMouse3d : ui.gestureMouse);
    const t = el("text", { x: 16, y: 46, class: "fb-hint no-export" }, gH);
    (text || "").split(" ; ").filter(Boolean).forEach((line, i) => el("tspan", { x: 16, dy: i ? "1.3em" : 0 }, t).append(line[0].toUpperCase() + line.slice(1)));
  }
  // length (px, signed) of the arrow of a square: its stress, or its small force, on a fixed scale (at most 150 px)
  const stressOf = (c) => (state.sum === "V" ? c.tau : c.sigma);
  const kArrow = () => KSTRESS[state.sum] / (state.arrows === "force" ? CELL_REF : 1);
  const lenOf = (c) => { const v = state.arrows === "force" ? force(c) : stressOf(c), L = kArrow() * v; return Math.sign(L) * Math.min(150, Math.abs(L)); };
  // τ is drawn in the plane of the face: no arrow longer than 0.9 square; when the real τ peaks (web of an I) all the τ
  // arrows are scaled down together, so their proportions stay true
  const tauFit = (px) => (state.sum !== "V" ? 1 : Math.min(1, (0.9 * px) / Math.max(1e-9, ...cells.map((c) => Math.abs(lenOf(c))))));
  const cellMax = () => Math.max(1e-9, ...cells.map((c) => Math.abs(force(c))));
  const clsOf = (f) => (state.sum === "V" ? COL.V : f >= 0 ? "c-tension" : "c-compression");
  // arrow heads that fit the grid: smaller when the squares are small
  const headFor = (px) => { const h = Math.max(4, Math.min(10, px * 0.55)); return { head: h, width: h }; };

  function draw2d() {
    const SC = SCALE(), SC2 = SC * 0.8, o = out();
    const xf = right() ? 520 : 160, x0 = xf - o * 220, SX = right() ? 130 : 500;
    const Y = (y) => CY - SC * (y - sec.yG);
    label(gD, "small c-muted").update((xf + x0) / 2, 118, Lb.sideView);
    label(gD, "small c-muted").update(SX, 118, Lb.faceView);
    // side view: every square of a row is behind the others, so a row is drawn as one band with the sum of its squares
    const top = Y(sec.ymax), bot = Y(sec.ymin);
    el("rect", { x: Math.min(x0, xf), y: top, width: 220, height: bot - top, class: "fb-profile-body" }, gD);
    for (const row of rows) {
      const y1 = Y(row.yb), y2 = Y(row.ya), a = rowAdded(row);
      if (a.length) el("rect", { x: Math.min(x0, xf), y: y1, width: 220, height: y2 - y1, class: a.some(current) ? "ig-current" : "ig-added" }, gD);
      el("line", { x1: Math.min(x0, xf), x2: Math.max(x0, xf), y1, y2: y1, class: "line-thin c-guide", opacity: 0.35 }, gD);
    }
    el("line", { x1: xf, x2: xf, y1: top - 14, y2: bot + 14, class: "line c-text" }, gD);
    const hd = headFor((bot - top) / state.n), mRef = 5;
    // a row: its stress (the same in all its squares), or the sum of the small forces of its squares added so far
    const rowLen = (list) => {
      if (!list.length) return 0;
      const v = state.arrows === "force" ? sumOf(list, force) / mRef : sumOf(list, (c) => stressOf(c) * c.A) / sumOf(list, (c) => c.A);
      const L = kArrow() * v; return Math.sign(L) * Math.min(95, Math.abs(L));   // never into the sum beside
    };
    for (const row of rows) {
      if (!row.cells.length) continue;
      const y = (Y(row.ya) + Y(row.yb)) / 2;
      for (const [list, op] of [[row.cells, 0.22], [rowAdded(row), 1]]) {
        const Ls = rowLen(list), f = Ls, L = Math.abs(Ls);
        if (L < 0.5) continue;
        const g = el("g", { opacity: op }, gD);
        if (state.sum === "V") arrow(g, `fb-stress ${COL.V}`, hd).update(xf + o * 14, y - (vDir() * Math.sign(f) * L) / 2, xf + o * 14, y + (vDir() * Math.sign(f) * L) / 2);
        else arrow(g, `fb-stress ${clsOf(f)}`, hd).update(xf, y, xf + o * Math.sign(f) * L, y);
      }
    }
    const cur = cells[state.k - 1];                    // undefined while no square is added (k = 0)
    el("circle", { cx: xf, cy: Y(sec.yG), r: 4, class: "solid c-pivot" }, gD);
    label(gD, "small c-pivot").update(xf - o * 14, Y(sec.yG) + 14, "G");
    axes2d(gD, [right() ? 360 : 260, Math.max(500, bot + 70)], [["x", [1, 0]], ["y", [0, -1]], ["z", [0, 0], "⊙"]]);
    if (state.sum === "M" && cur) leverArm(gD, xf - o * 30, Y(sec.yG), Y(cur.y));
    resultant2d(gD, [xf, Y(sec.yG)], o);
    // the face seen from outside (from +x for the right end: z to the left; from −x for the left end): the grid of
    // small squares, each with its small force: ⊙ pulls (towards the viewer, outward), ⊗ pushes; τ: small arrows
    const zs = right() ? -1 : 1, S2 = (z, y) => [SX + zs * SC2 * (z - sec.zG), CY - SC2 * (y - sec.yG)];
    const P = (pts) => pts.map(([z, y], i) => `${i ? "L" : "M"} ${S2(z, y).map((c) => c.toFixed(1)).join(" ")}`).join(" ") + " Z";
    el("path", { d: polys.map((p) => P(p.pts)).join(" "), class: "fb-section", "fill-rule": "evenodd" }, gD);
    for (const c of cells) el("path", { d: c.polys.map(P).join(" "), class: `ig-cell ${current(c) ? "ig-current" : added(c) ? "ig-added" : ""}`, "fill-rule": "evenodd" }, gD);
    el("path", { d: outlineEdges(sec).map(([a, c]) => `M ${S2(...a).join(" ")} L ${S2(...c).join(" ")}`).join(" "), class: "fb-section-edge", fill: "none" }, gD);
    const px = (SC2 * (sec.ymax - sec.ymin)) / state.n;
    for (const c of cells) {
      const [x, y] = S2(c.z, c.y), f = force(c), Lc = lenOf(c), g = el("g", { opacity: added(c) ? 1 : 0.22 }, gD);
      if (state.sum === "V") { const L = Math.abs(Lc) * tauFit(px); if (L > 1) arrow(g, `fb-stress ${COL.V}`, headFor(px * 0.6)).update(x, y - (vDir() * Math.sign(f) * L) / 2, x, y + (vDir() * Math.sign(f) * L) / 2); continue; }
      const r = Math.min(0.46 * px, Math.max(0.8, (0.46 * px * Math.abs(Lc)) / 60)), cl = clsOf(f);
      if (Math.abs(Lc) < 1) continue;
      el("circle", { cx: x, cy: y, r, class: `fb-sigma-ring ${cl}` }, g);
      if (f > 0) el("circle", { cx: x, cy: y, r: Math.max(0.8, r * 0.32), class: `solid ${cl}` }, g);
      else el("path", { d: `M ${x - r * 0.62} ${y - r * 0.62} L ${x + r * 0.62} ${y + r * 0.62} M ${x - r * 0.62} ${y + r * 0.62} L ${x + r * 0.62} ${y - r * 0.62}`, class: `fb-sigma-cross ${cl}` }, g);
    }
    const [gx, gy] = S2(sec.zG, sec.yG);
    {
      const f = resNow() / resScale();
      if (state.sum === "N" && Math.abs(f) > 0.01) {
        const r = 6 + 10 * Math.min(1, Math.abs(f));
        el("circle", { cx: gx, cy: gy, r, class: `ig-res ${COL.N}` }, gD);
        if (f > 0) el("circle", { cx: gx, cy: gy, r: r * 0.3, class: `solid ${COL.N}` }, gD);
        else el("path", { d: `M ${gx - r * 0.6} ${gy - r * 0.6} L ${gx + r * 0.6} ${gy + r * 0.6} M ${gx - r * 0.6} ${gy + r * 0.6} L ${gx + r * 0.6} ${gy - r * 0.6}`, class: `line ${COL.N}` }, gD);
        side(label(gD, `small ${COL.N}`), -zs).update(gx - zs * (r + 8), gy - r - 6, nvm("N"));
      } else if (state.sum === "V" && Math.abs(f) > 0.01) {
        const L = 0.6 * 120 * Math.abs(f), x = gx - zs * 30;
        hollow(gD, COL.V, [x, gy], [x, gy + vDir() * Math.sign(f) * L]);
        side(label(gD, `small ${COL.V}`), -zs).update(x - zs * 8, gy + vDir() * Math.sign(f) * L, nvm("V"));
      }
    }
    // its axes from G, long enough to come out of the section (their names outside it)
    const hy = SC2 * (sec.ymax - sec.yG) + 26, hz = SC2 * Math.max(sec.zmax - sec.zG, sec.zG - sec.zmin) + 26;
    arrow(gD, "c-guide", { head: 8, width: 6 }).update(gx, gy, gx, gy - hy);
    label(gD, "small c-guide").update(gx, gy - hy - 12, "y");
    arrow(gD, "c-guide", { head: 8, width: 6 }).update(gx, gy, gx + zs * hz, gy);
    label(gD, "small c-guide").update(gx + zs * (hz + 12), gy, "z");
    axes2d(gD, [gx, gy], [["x", [0, 0], right() ? "⊙" : "⊗"]]);
    el("circle", { cx: gx, cy: gy, r: 3.5, class: "solid c-pivot" }, gD);
  }
  // the sum of the squares added so far, as one force (or couple) at G: grows with k up to N, V or M
  const added_ = () => cells.slice(0, state.k);
  const resNow = () => sumOf(added_(), part);
  const resScale = () => 1;                 // fixed: N = 1 gives the longest arrow (doubling N doubles it)
  function hollow(g, cls, [x1, y1], [x2, y2], hw = 4.5, hh = 11) {
    const L = Math.hypot(x2 - x1, y2 - y1);
    if (L < 3) return;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, head = Math.min(18, L * 0.6), nx = x2 - ux * head, ny = y2 - uy * head, px = -uy, py = ux;
    const pts = [[x1 + px * hw, y1 + py * hw], [nx + px * hw, ny + py * hw], [nx + px * hh, ny + py * hh], [x2, y2],
      [nx - px * hh, ny - py * hh], [nx - px * hw, ny - py * hw], [x1 - px * hw, y1 - py * hw]];
    el("polygon", { class: `ig-res ${cls}`, points: pts.map((p) => p.map((c) => c.toFixed(1)).join(",")).join(" ") }, g);
  }
  function resultant2d(g, G, o) {
    const s = state.sum, f = resNow() / resScale(), L = Math.min(160, 120 * Math.abs(f));
    if (L < 3 && s !== "M") return;                     // nothing added yet: no resultant
    if (s === "N") {
      const end = [G[0] + o * Math.sign(f) * L, G[1]];
      hollow(g, COL.N, G, end);
      side(label(g, `small ${COL.N}`), o * Math.sign(f)).update(end[0] + o * Math.sign(f) * 8, G[1] - 14, nvm("N"));
    } else if (s === "V") {
      const x = G[0] + o * 46, end = [x, G[1] + vDir() * Math.sign(f) * L];
      hollow(g, COL.V, [x, G[1]], end);
      side(label(g, `small ${COL.V}`), o).update(x + o * 10, end[1], nvm("V"));
    } else if (Math.abs(f) > 0.01) {
      const sweep = (right() ? 1 : -1) * Math.sign(f) * (40 + 260 * Math.min(1, Math.abs(f)));
      arcArrow(g, `${COL.M} ig-res-arc`).update(G[0], G[1], 34, right() ? -sweep / 2 : 180 - sweep / 2, sweep);
      side(label(g, `small ${COL.M}`), o).update(G[0] + o * 40, G[1] - 30, nvm("M"));
    }
  }
  function leverArm(g, x, yG, yc) {
    el("line", { x1: x - 8, x2: x + 8, y1: yG, y2: yG, class: "line-thin c-distance" }, g);
    el("line", { x1: x - 8, x2: x + 8, y1: yc, y2: yc, class: "line-thin c-distance" }, g);
    el("line", { x1: x, x2: x, y1: yG, y2: yc, class: "line-thin c-distance" }, g);
    label(g, "small c-distance").update(x - out() * 18, (yG + yc) / 2, "y_i");
  }
  function axes2d(g, o, dirs, len = 40) {
    for (const [name, [dx, dy], seen] of dirs) {
      if (!dx && !dy) {
        el("circle", { cx: o[0], cy: o[1], r: 7, class: "line-thin c-guide", fill: "none" }, g);
        if (seen === "⊙") el("circle", { cx: o[0], cy: o[1], r: 1.8, class: "solid c-guide" }, g);
        else el("path", { d: `M ${o[0] - 4.5} ${o[1] - 4.5} L ${o[0] + 4.5} ${o[1] + 4.5} M ${o[0] - 4.5} ${o[1] + 4.5} L ${o[0] + 4.5} ${o[1] - 4.5}`, class: "line-thin c-guide" }, g);
        label(g, "small c-guide").update(o[0] + 14, o[1] + 16, name);
        continue;
      }
      arrow(g, "c-guide", { head: 8, width: 6 }).update(o[0], o[1], o[0] + len * dx, o[1] + len * dy);
      label(g, "small c-guide").update(o[0] + (len + 12) * dx, o[1] + (len + 12) * dy, name);
    }
  }

  /* ---------- 3D ---------- */
  function project(p) {
    const [x1, sy] = turn3d(p, view3.yaw, view3.pitch), s = SCALE() * 0.95;
    return [310 + (right() ? 70 : -70) + s * x1, CY + 10 - s * sy];
  }
  const world = (x, z, y) => [x, y - sec.yG, z - sec.zG];
  const path3 = (pts) => pts.map((p, i) => `${i ? "L" : "M"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  function draw3d() {
    const o = out(), Lp = 1.3, back = -o * Lp;
    label(gD, "small c-muted").update(310, 64, Lb.view3dTitle);
    const edges = outlineEdges(sec);
    const seg = (x, a, c) => path3([project(world(x, ...a)), project(world(x, ...c))]);
    el("path", { d: edges.map(([a, c]) => seg(back, a, c)).join(" "), class: "fb-slice", fill: "none", opacity: 0.6 }, gD);
    // a few lines along the piece, from the corners of its outline
    const corners = [], seen = new Set();
    for (const a of edges.flat()) { const key = a.map((v) => v.toFixed(3)).join(); if (!seen.has(key)) { seen.add(key); corners.push(a); } }   // both ends of every edge: no corner forgotten
    const step = Math.max(1, Math.ceil(corners.length / 16));
    el("path", { d: corners.filter((_, i) => i % step === 0).map((c) => path3([project(world(0, ...c)), project(world(back, ...c))])).join(" "), class: "fb-slice", fill: "none", opacity: 0.6 }, gD);
    // the face and its grid of small squares
    const F = (pts) => path3(pts.map(([z, y]) => project(world(0, z, y)))) + " Z";
    el("path", { d: polys.map((p) => F(p.pts)).join(" "), class: "fb-face", "fill-rule": "evenodd" }, gD);
    for (const c of cells) el("path", { d: c.polys.map(F).join(" "), class: `ig-cell ${current(c) ? "ig-current" : added(c) ? "ig-added" : ""}`, "fill-rule": "evenodd" }, gD);
    el("path", { d: edges.map(([a, c]) => seg(0, a, c)).join(" "), class: "fb-section-edge", fill: "none" }, gD);
    // the small force of every square, from the face: σ ΔA along the normal (pull: outward), τ ΔA in its plane
    const px = (SCALE() * (sec.ymax - sec.ymin)) / state.n, hd = headFor(px * 0.8), w = 1 / (SCALE() * 0.95);
    for (const c of cells) {
      const f = force(c), L = lenOf(c) * w * tauFit(px);
      if (Math.abs(L) < 1 * w) continue;
      const p0 = world(0, c.z, c.y), a = project(p0);
      const tip = state.sum === "V" ? [p0[0], p0[1] - vDir() * L, p0[2]] : [p0[0] + o * L, p0[1], p0[2]];
      const t = project(tip), g = el("g", { opacity: added(c) ? 1 : 0.22 }, gD);
      arrow(g, `fb-stress ${clsOf(f)}`, hd).update(a[0], a[1], t[0], t[1]);
    }
    const cur = cells[state.k - 1];
    // axes at G and, for M, the lever arm y_i in the face
    const G = project([0, 0, 0]);
    for (const [name, v] of [["x", [0.45, 0, 0]], ["y", [0, 0.45, 0]], ["z", [0, 0, 0.45]]]) {
      const t = project(v);
      arrow(gD, "c-guide", { head: 8, width: 6 }).update(G[0], G[1], t[0], t[1]);
      const d = [t[0] - G[0], t[1] - G[1]], n = Math.hypot(...d) || 1;
      label(gD, "small c-guide").update(t[0] + (12 * d[0]) / n, t[1] + (12 * d[1]) / n, name);
    }
    {
      const s = state.sum, f = resNow() / resScale(), U3 = Math.min(0.9, 0.7 * Math.abs(f));
      if (s === "N" && U3 > 0.01) {
        const e = project([o * Math.sign(f) * U3, 0, 0]);
        hollow(gD, COL.N, G, e);
        side(label(gD, `small ${COL.N}`), 1).update(e[0] + 8, e[1] - 14, nvm("N"));
      } else if (s === "V" && U3 > 0.01) {
        const a = project([o * 0.08, 0, 0]), e = project([o * 0.08, -vDir() * Math.sign(f) * U3, 0]);
        hollow(gD, COL.V, a, e);
        side(label(gD, `small ${COL.V}`), 1).update(e[0] + 10, e[1], nvm("V"));
      } else if (s === "M" && Math.abs(f) > 0.01) {
        // a turning arrow in the plane of the face, about z (↺ +: from y towards… the right-hand rule about z)
        const sweep = Math.sign(f) * (0.5 + 1.4 * Math.min(1, Math.abs(f))) * Math.PI * (right() ? 1 : -1), r = 0.22, n = 28;
        const pts = [...Array(n + 1)].map((_, i) => { const t = -sweep / 2 + (sweep * i) / n; return project([r * Math.cos(t) * o, r * Math.sin(t), 0]); });
        el("path", { d: path3(pts), class: `line fb-turn ${COL.M}`, fill: "none" }, gD);
        const [ex, ey] = pts[n], [px, py] = pts[n - 2];
        arrow(gD, COL.M, { head: 14, width: 14 }).update(px, py, ex, ey);
        side(label(gD, `small ${COL.M}`), -1).update(Math.min(...pts.map((q) => q[0])) - 8, G[1], nvm("M"));   // left of the arc: clear of the σ arrows
      }
    }
    el("circle", { cx: G[0], cy: G[1], r: 3.5, class: "solid c-pivot" }, gD);
    label(gD, "small c-pivot").update(G[0] - 12, G[1] + 14, "G");
    if (state.sum === "M" && cur) {
      const a = project(world(0, sec.zmin - 0.12, sec.yG)), c = project(world(0, sec.zmin - 0.12, cur.y));
      el("line", { x1: a[0], y1: a[1], x2: c[0], y2: c[1], class: "line-thin c-distance" }, gD);
      for (const q of [a, c]) el("circle", { cx: q[0], cy: q[1], r: 2.5, class: "solid c-distance" }, gD);
      label(gD, "small c-distance").update(a[0] - 18, (a[1] + c[1]) / 2, "y_i");
    }
  }

  /* ---------- the sum: the rows of squares end to end, then their sum and the integral ---------- */
  // the integral, big, at the top of the sum (as in a textbook), and the sum it is approximated by
  function bigFormula(s) {
    // under the sum (clear of the zoom buttons, which cover the top right on a phone)
    const t = el("text", { x: 850, y: 648, class: `ig-big ${COL[s]}`, "text-anchor": "middle" }, gS);
    const sub = (txt) => el("tspan", { "baseline-shift": "sub", "font-size": "55%" }, t).append(txt);
    const part_ = (txt, cls) => el("tspan", cls ? { class: cls } : {}, t).append(txt);
    // the colour of the small force being added (the last square added; before any, the first one)
    const c0 = cells[Math.max(0, state.k - 1)], stressCls = s === "V" ? COL.V : !c0 || force(c0) >= 0 ? "c-tension" : "c-compression";
    if (s === "M") t.append("M = −∫"); else t.append(`${s} = ∫`);
    sub("A");
    t.append(" ");
    if (s === "M") { part_("y", "ig-y"); t.append(" · "); }
    part_(s === "V" ? "τ" : "σ", `ig-stress ${stressCls}`);
    t.append(" ");
    part_("dA", "ig-dA");
  }
  function drawSum() {
    const s = state.sum;
    bigFormula(s);
    // one bit per row of squares: what its squares added so far give, starting where the row above ended
    const bits = rows.map((r) => sumOf(rowAdded(r), part)), partial = [];
    bits.reduce((acc, v, i) => (partial[i] = acc + v), 0);
    const tot = partial[partial.length - 1] || 0, target = state[s];
    const curRow = state.k ? cells[state.k - 1].r : -1;
    // the scale is set once for all k (with every square added), so the bits never shrink while squares are added
    const full = []; rows.reduce((acc, r, i) => (full[i] = acc + sumOf(r.cells, part)), 0);
    const lo = Math.min(0, target, ...full), hi = Math.max(0, target, ...full), span = hi - lo || 1;
    if (s === "V") {
      // V: the small vertical forces end to end (down on the right end, up on the left), column after column
      const len = 280 / Math.max(1, span), y0 = vDir() > 0 ? 170 + -lo * len : 450 - -lo * len, w = Math.min(28, 300 / state.n);
      const Yv = (v) => y0 + vDir() * v * len;
      rows.forEach((r, i) => {
        if (!rowAdded(r).length) return;
        const x = 660 + (i + 0.5) * w, a = i ? partial[i - 1] : 0;
        drawBit(x, Yv(a), x, Yv(partial[i]), COL.V, w, i === curRow);
      });
      el("line", { x1: 650, x2: 660 + w * state.n + 10, y1: y0, y2: y0, class: "line-thin c-guide" }, gS);
      const xr = 660 + w * state.n + 40;
      el("line", { x1: xr - 22, x2: xr + 22, y1: Yv(target), y2: Yv(target), class: "line-thin dashed c-text" }, gS);
      label(gS, `small ${COL[s]}`).update(xr + 54, Yv(target), `∫ = ${s}`);
      hollow(gS, COL.V, [xr, y0], [xr, Yv(tot)], 5, 12);          // the resultant: a hollow arrow, like at G
      if (Math.abs(Yv(tot) - y0) > 3) label(gS, `small ${COL.V}`).update(xr + 26, (y0 + Yv(tot)) / 2, "vec(V)");
    } else {
      // N, M: one row per row of squares (at its height in 2D), each bit starting where the one above ended
      const len = 330 / Math.max(1, span), x0 = 670 + -lo * len, dir = s === "N" ? out() : 1;
      const X = (v) => (dir > 0 ? x0 + v * len : 670 + (hi - v) * len);
      const ZERO = X(0);
      const rowY = (i) => (state.view === "2d" ? CY - SCALE() * ((rows[i].ya + rows[i].yb) / 2 - sec.yG) : 160 + ((i + 0.5) * 300) / state.n);
      const hgt = Math.min(14, (0.7 * 260) / state.n);
      rows.forEach((r, i) => {
        if (!rowAdded(r).length) return;
        const a = i ? partial[i - 1] : 0, c = s === "M" ? COL.M : bits[i] >= 0 ? "c-tension" : "c-compression";
        drawBit(X(a), rowY(i), X(partial[i]), rowY(i), c, hgt, i === curRow);
      });
      el("line", { x1: ZERO, x2: ZERO, y1: 140, y2: 500, class: "line-thin c-guide" }, gS);
      el("line", { x1: X(target), x2: X(target), y1: 140, y2: 500, class: "line-thin dashed c-text" }, gS);
      label(gS, `small ${COL[s]}`).update(X(target), 504, `∫ = ${s}`);
      if (s === "N") {
        hollow(gS, COL.N, [ZERO, 530], [X(tot), 530], 5, 12);       // the resultant: a hollow arrow, like at G
        if (Math.abs(X(tot) - ZERO) > 3) label(gS, `small ${COL.N}`).update((ZERO + X(tot)) / 2, 552, "vec(N)");
      } else if (state.k) {
        el("rect", { x: Math.min(ZERO, X(tot)), y: 522, width: Math.abs(X(tot) - ZERO), height: 16, class: `ig-res ${COL.M}` }, gS);   // hollow, like the resultants
        arcArrow(gS, COL.M).update(X(tot) + (tot >= 0 ? 34 : -34), 530, 14, right() ? -120 : 120, right() ? 300 : -300);
        label(gS, `small ${COL.M}`).update((ZERO + X(tot)) / 2, 556, `vec(M) ${right() ? "↺" : "↻"} ${tot >= 0 ? "+" : "−"}`);
        label(gS, "small c-muted").update(ZERO + 4, 504, right() ? "+ : ↺" : "+ : ↻");
      }
    }
  }
  // one row's share, end to end: an arrow when there is room for its head, else a bar
  function drawBit(x1, y1, x2, y2, c, thick, cur) {
    const g = el("g", {}, gS), L = Math.hypot(x2 - x1, y2 - y1);
    if (cur) el("rect", { x: Math.min(x1, x2) - thick / 2 - 2, y: Math.min(y1, y2) - thick / 2 - 2, width: Math.abs(x2 - x1) + thick + 4, height: Math.abs(y2 - y1) + thick + 4, class: "ig-current" }, g);
    if (L > 14 && thick >= 6) arrow(g, `fb-stress ${c}`, { head: Math.min(10, L * 0.5), width: Math.min(10, thick) }).update(x1, y1, x2, y2);
    else el("line", { x1, y1, x2, y2: y2 === y1 && x2 === x1 ? y2 + 0.01 : y2, class: `line ${c}`, "stroke-width": Math.max(2, thick * 0.5) }, g);
  }

  /* ---------- formulas and observations ---------- */
  function formulas() {
    const s = state.sum, sum = (f) => cells.slice(0, state.k).reduce((t, c) => t + f(c), 0);
    const terms = (f) => (state.k ? cells.slice(0, Math.min(3, state.k)).map((c) => fmt(f(c))).join(" + ").replace(/\+ −/g, "− ") + (state.k > 3 ? " + …" : "") : "0");
    const span = (c, t) => `<span class="${c}">${names(t)}</span>`;
    const rowsF = [];
    if (s === "N") {
      rowsF.push(`${span(COL.N, "N")} = ∫<sub>A</sub> σ dA ≈ Σ σ<sub>i</sub> · ΔA<sub>i</sub>`);
      rowsF.push(state.k ? `= ${terms((c) => c.dN)} = ${fmt(sum((c) => c.dN))}` : "= 0");
      rowsF.push(`${span(COL.N, "N")} = ${fmt(state.N)}`);
    } else if (s === "V") {
      rowsF.push(`${span(COL.V, "V")} = ∫<sub>A</sub> τ dA ≈ Σ τ<sub>i</sub> · ΔA<sub>i</sub>`);
      rowsF.push(state.k ? `= ${terms((c) => c.dV)} = ${fmt(sum((c) => c.dV))}` : "= 0");
      rowsF.push(`${span(COL.V, "V")} = ${fmt(state.V)}`);
    } else {
      rowsF.push(`${span(COL.M, "M")} = −∫<sub>A</sub> y · σ dA ≈ −Σ y<sub>i</sub> · σ<sub>i</sub> · ΔA<sub>i</sub>`);
      rowsF.push(state.k ? `= ${terms((c) => c.dM)} = ${fmt(sum((c) => c.dM))}` : "= 0");
      rowsF.push(`${span(COL.M, "M")} = ${fmt(state.M)}`);
      rowsF.push(`Σ σ<sub>i</sub> · ΔA<sub>i</sub> = ${fmt(sum((c) => c.dN))} (→ ${span(COL.N, "N")} = ${fmt(state.N)})`);
    }
    const cy = Math.max(sec.ymax - sec.yG, sec.yG - sec.ymin);
    rowsF.push(`A = ${fmt(sec.A)} ; I = ${fmt(sec.I)}`);
    if (s === "N") rowsF.push(`σ = ${span(COL.N, "N")} / A = ${fmt(state.N)} / ${fmt(sec.A)} = ${fmt(state.N / sec.A)}`);
    else if (s === "V") rowsF.push(`τ<sub>mean</sub> = ${span(COL.V, "V")} / A = ${fmt(state.V)} / ${fmt(sec.A)} = ${fmt(state.V / sec.A)}`);
    else rowsF.push(`σ<sub>max</sub> = ${span(COL.M, "M")} · y<sub>max</sub> / I = ${fmt(Math.abs(state.M) * cy / sec.I)}`);
    outBox.innerHTML = rowsF.map((r) => `<div class="formula-row">${r}</div>`).join("");
    const o = Lb.obs, list = [o[s], o.scale];
    if (state.k < total()) list.unshift(o.partial);
    else if (state.n < 32 && s !== "N") list.push(o.finer);
    if (s === "M" && Math.abs(state.N) > 1e-9) list.push(o.combined);
    if (!right()) list.push(s === "M" ? o.leftM : o.left);
    obs.innerHTML = `<ul>${list.map((t) => `<li>${rich(t)}</li>`).join("")}</ul>`;
  }

  lesson.go(lesson.index);
  return { svg };
}
