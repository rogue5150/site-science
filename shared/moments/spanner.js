// The moment of a force about a point, four ways to calculate it. One engine, two scenes:
//
//   spanner — a spanner on a nut. Pivot O, hand at A. Parameters: F, r = OA,
//             θ = angle between the handle and the force, α = tilt of the handle.
//   point   — the theoretical situation: a force F applied at any point A, and any
//             point C. Parameters: F, its angle φ from the x axis, and the
//             coordinates of A and C, on a grid with x and y axes.
//
// Everything is computed in metres (x right, y up) relative to the pivot (O or C),
// and drawn in screen coordinates; only the spanner's body has its own rotated frame.

import { el, setAttrs, arrow, arcArrow, rightAngle, label, autoScaleLabels } from "../../lib/svg.js";
import { draggable } from "../../lib/drag.js";
import { createLesson } from "../../lib/lesson.js";
import { segmented, selectRow, sliderHTML, gridScale, labelsChoice, labelsName, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { drawAxes, signed, paren } from "../../lib/signs.js";
import { angleBetween, norm180, typedDirection } from "../../lib/angles.js";
import { makeTag } from "../../lib/labels.js";
import { spanner, snap, clamp } from "./physics.js";

const W = 800, H = 500;
const VIEW = { x: 70, y: -10, w: 760, h: 500 }; // visible part: room for any θ with α up to 45°
const PX_PER_N = 1.25;             // 100 N arrow = 125 px
const ALPHA_MAX = 45;              // handle tilt 0…45°: enough for a non-trivial Cartesian method, and it fits
const HANDLE_M = 0.52;
const R_MIN = 0.05, R_MAX = 0.5, R_STEP = 0.05;
const F_STEP = 5, ANGLE_STEP = 5;
const TIP_GAP = 13;                // the drag ring sits just past the arrowhead
const METHODS = ["direct", "cartesian", "polar", "vector"];

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

const SPANNER = {
  id: "sp", pivotName: "O", free: false,
  pivot: { x: 240, y: 330 },       // the nut, on screen
  pxPerM: 640,                     // 0.5 m handle = 320 px
  params: ["F", "r", "angle", "alpha"],
  state: { r: 0.45, F: 40, angle: 90, alpha: 0, maxF: 100 },
  mFull: 50,                       // moment drawn as a 300° arc at this value [N·m]
  view: VIEW,
  glyph: [VIEW.x + 26, VIEW.y + VIEW.h - 24],   // where the signs icon (x, y, ↺+) goes
};
const COORD = { min: 0, maxX: 6, maxY: 4, step: 0.5 };
const POINT = {
  id: "pt", pivotName: "C", free: true,
  origin: { x: 130, y: 440 },      // where x = 0, y = 0 is on screen
  pxPerM: 100,                     // 1 m = 100 px
  params: ["F", "phi", "xA", "yA", "xC", "yC"],
  state: { F: 50, phi: 120, xA: 3, yA: 1.5, xC: 1, yC: 1, maxF: 100 },
  mFull: 300,
  view: { x: 0, y: -10, w: 840, h: 535 },        // margins left of and under the axes for the coordinate labels
  glyph: [700, 100],                             // top right, clear of the real axes
};

export const createSpannerScene = (args) => createMomentScene(args, SPANNER);
export const createPointScene = (args) => createMomentScene(args, POINT);

function createMomentScene({ layout, scene, rich, names, num, units: U, ui, params, startStep, onStep }, cfg) {
  const L = scene.labels;
  const P = cfg.pivotName;                 // "O" or "C"
  const ID = cfg.id;                       // prefix of element ids
  const PX_PER_M = cfg.pxPerM;
  const O = cfg.free ? { x: 0, y: 0 } : { ...cfg.pivot };   // the pivot on screen (moves with C in the point scene)
  const worldPx = (x, y) => [cfg.origin.x + x * PX_PER_M, cfg.origin.y - y * PX_PER_M];
  /** metres relative to the pivot → screen */
  const px = (x, y) => [O.x + x * PX_PER_M, O.y - y * PX_PER_M];
  const state = { ...cfg.state };
  let show = {};
  // display choices: defaults below; a step may impose one, otherwise the student's choice stays
  let method = "direct";
  let signMode = "magnitude"; // lib/signs.js
  let direction = "assumed";  // for the unknown M in "axes" mode
  let angleMode = "acute";    // lib/angles.js
  let labelMode = params?.get("labels") || "names";  // lib/labels.js: names, values or both
  let tag = makeTag(labelMode);
  // which parameters are annotated on the drawing (checkbox next to each slider); kept across steps
  const visible = Object.fromEntries([...cfg.params, "M"].map((k) => [k, true]));
  let angleUnit = "deg";      // "deg" | "rad" (display only)

  /** point scene: r, α and θ follow from the coordinates of A and C and the angle φ of F */
  function derive() {
    if (!cfg.free) return;
    const dx = state.xA - state.xC, dy = state.yA - state.yC;
    state.r = Math.hypot(dx, dy);
    state.alpha = state.r > 1e-9 ? deg(Math.atan2(dy, dx)) : 0;
    state.angle = state.phi - state.alpha;
    [O.x, O.y] = worldPx(state.xC, state.yC);
  }
  derive();

  /* ---------- SVG layers ----------
     spin (turns briefly when the rusty nut comes loose)
       under : constructions (lines of action, lever arms, components)
       body  : the spanner, rotated by α
       top   : force, handles, arcs, labels */
  const V = cfg.view;
  const svg = el("svg", { viewBox: `${V.x} ${V.y} ${V.w} ${V.h}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  // the background grid: squares of 40 px · the common Grid setting (display box, rule 33)
  const grid = el("g", {}, svg);
  const drawGrid = () => {
    grid.replaceChildren();
    const d = 40 * gridScale.get();
    for (let x = 0; x <= W + 80; x += d) el("line", { class: "grid", x1: x, y1: 0, x2: x, y2: H }, grid);
    for (let y = 0; y <= H; y += d) el("line", { class: "grid", x1: 0, y1: y, x2: W + 80, y2: y }, grid);
  };
  drawGrid();
  layout.showGrid();
  const axes = drawAxes(svg, ...cfg.glyph);

  const spin = el("g", {}, svg);
  spin.style.transformBox = "view-box";
  spin.style.transition = "transform 700ms var(--ease)";
  const under = el("g", {}, spin);
  const body = el("g", {}, spin);
  const top = el("g", {}, spin);
  if (!cfg.free) {
    spin.style.transformOrigin = `${O.x}px ${O.y}px`;
  }

  // point scene: x and y axes with metre ticks (drawn under everything else)
  if (cfg.free) {
    const ax = el("g", { class: "c-guide" }, under);
    const [x0, y0] = worldPx(0, 0), [x1] = worldPx(COORD.maxX + 0.4, 0), [, y1] = worldPx(0, COORD.maxY + 0.25);
    arrow(ax, "thin", { head: 9, width: 8 }).update(x0 - 20, y0, x1, y0);
    arrow(ax, "thin", { head: 9, width: 8 }).update(x0, y0 + 20, x0, y1);
    for (let i = 1; i <= COORD.maxX; i++) {
      const [x] = worldPx(i, 0);
      el("line", { class: "line-thin", x1: x, y1: y0 - 4, x2: x, y2: y0 + 4 }, ax);
      label(ax, "small c-muted").update(x, y0 + 16, U.n(i, "length", 0));
    }
    for (let j = 1; j <= COORD.maxY; j++) {
      const [, y] = worldPx(0, j);
      el("line", { class: "line-thin", x1: x0 - 4, y1: y, x2: x0 + 4, y2: y }, ax);
      label(ax, "small c-muted").update(x0 - 16, y, U.n(j, "length", 0));
    }
    label(ax, "small c-muted").update(x1 + 4, y0 + 18, `x ${U.u("length")}`);
    label(ax, "small c-muted").update(x0 + 28, y1 + 4, `y ${U.u("length")}`);
  }

  // the spanner (in its own frame: handle along +x from O)
  if (!cfg.free) {
  const hx = O.x + HANDLE_M * PX_PER_M;
  el("rect", { class: "body", x: O.x, y: O.y - 15, width: hx - O.x, height: 30, rx: 15 }, body);
  el("circle", { class: "body", cx: O.x, cy: O.y, r: 44 }, body);
  const hex = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${O.x + 26 * Math.cos(a)},${O.y + 26 * Math.sin(a)}`;
  }).join(" ");
  el("polygon", { class: "c-object solid", points: hex, opacity: 0.55 }, body);
  el("circle", { class: "c-pivot solid", cx: O.x, cy: O.y, r: 6 }, body);
  for (let i = 1; i <= 5; i++) {
    const x = O.x + i * 0.1 * PX_PER_M;
    el("line", { class: "line-thin c-muted", x1: x, y1: O.y - 15, x2: x, y2: O.y - 6 }, body);
  }
  }
  const hx = O.x + HANDLE_M * PX_PER_M;

  // --- constructions (under) ---
  const line = (cls) => el("line", { class: cls }, under);
  const refX = line("line-thin dashed c-guide");                 // reference for α (and φ)
  const alphaArc = el("path", { class: "line-thin c-angle", fill: "none" }, under);
  // the reference side of θ and φ, dotted: what each angle is measured from
  const thetaRef = line("line-thin dotted c-angle"), phiRef = line("line-thin dotted c-angle");
  const actF = line("line-thin dashed c-force");                 // line of action of F (direct)
  const armD = line("line c-distance");                          // lever arm d
  const markD = rightAngle(under, "line-thin c-distance");
  const actFx = line("line-thin dashed c-force"), actFy = line("line-thin dashed c-force");
  const armDx = line("line c-distance"), armDy = line("line c-distance");
  const markDx = rightAngle(under, "line-thin c-distance"), markDy = rightAngle(under, "line-thin c-distance");
  const actFr = line("line-thin dashed c-force"), actFt = line("line-thin dashed c-force");
  const armR = line("line c-distance");
  const markR = rightAngle(under, "line-thin c-distance");
  const para = el("polygon", { class: "c-moment solid", opacity: 0.14 }, under);   // vector product: parallelogram
  const proj = { xA: line("line-thin dotted c-distance"), yA: line("line-thin dotted c-distance"),
    xC: line("line-thin dotted c-pivot"), yC: line("line-thin dotted c-pivot") };
  const rSeg = el("line", { class: "line c-distance" }, top);   // r, drawn on the very segment it measures (pivot → A)

  // --- top layer ---
  const compA = arrow(top, "c-force dashed", { head: 12, width: 10 });  // F_x or F_r
  const compB = arrow(top, "c-force dashed", { head: 12, width: 10 });  // F_y or F_θ
  const vecOA = arrow(top, "c-distance", { head: 13, width: 10 });
  const copyF = arrow(top, "c-force dashed thin", { head: 11, width: 9 });
  const force = arrow(top, "c-force");
  const thetaArc = el("path", { class: "line-thin c-angle", fill: "none" }, top);
  const phiArc = el("path", { class: "line-thin c-angle", fill: "none" }, top);
  const moment = arcArrow(top, "c-ccw", { head: 16 });
  const mVec = el("g", {}, top);                                   // ⊙ / ⊗ : the moment vector, out of / into the page
  const mVecCircle = el("circle", { class: "handle ring c-moment", r: 12 }, mVec);
  const mVecDot = el("circle", { class: "c-moment solid", r: 3.5 }, mVec);
  const mVecCross = el("path", { class: "line-thin c-moment" }, mVec);

  const hand = el("g", { class: "c-distance" }, top);
  el("circle", { class: "hit", r: 24 }, hand);
  el("circle", { class: "handle", r: 6 }, hand);
  const pivotHandle = el("g", { class: "c-pivot" }, top);
  el("circle", { class: "hit", r: 24 }, pivotHandle);
  el("circle", { class: "handle", r: 6 }, pivotHandle);
  if (!cfg.free) pivotHandle.style.display = "none";
  const tip = el("g", { class: "c-force" }, top);
  el("circle", { class: "hit", r: 26 }, tip);
  // no visible dot at the tip: the single dot of an arrow is where it applies (A)

  const lbl = (cls) => label(top, cls);
  const rulerLabels = [1, 2, 3, 4, 5].map(() => lbl("small c-muted"));
  const rulerUnit = lbl("small c-muted");
  const L_ = {
    O: lbl("small c-pivot"), A: lbl("small c-distance"), F: lbl("c-force"), r: lbl("c-distance"),
    d: lbl("c-distance"), theta: lbl("small c-angle"), phi: lbl("small c-angle"), alpha: lbl("small c-angle"),
    M: lbl(""), compA: lbl("small c-force"), compB: lbl("small c-force"),
    armA: lbl("small c-distance"), armB: lbl("small c-distance"), OA: lbl("small c-distance"), mVec: lbl("small c-moment"),
    xA: lbl("small c-distance"), yA: lbl("small c-distance"), xC: lbl("small c-pivot"), yC: lbl("small c-pivot"),
  };

  /* ---------- dragging (in screen coordinates of the top layer) ---------- */
  const toWorldM = (p) => [(p.x - cfg.origin.x) / PX_PER_M, (cfg.origin.y - p.y) / PX_PER_M];
  const coord = (v, max) => clamp(snap(v, COORD.step), COORD.min, max);
  draggable(hand, {
    frame: top,
    onMove: (p) => {
      if (cfg.free) {                                   // A anywhere on the grid
        const [x, y] = toWorldM(p);
        return set({ xA: coord(x, COORD.maxX), yA: coord(y, COORD.maxY) });
      }
      const a = rad(state.alpha);                       // the hand slides along the handle
      const along = ((p.x - O.x) * Math.cos(a) - (p.y - O.y) * Math.sin(a)) / PX_PER_M;
      set({ r: clamp(snap(along, R_STEP), R_MIN, R_MAX) });
    },
  });
  draggable(pivotHandle, {
    frame: top,
    onMove: (p) => {
      const [x, y] = toWorldM(p);
      set({ xC: coord(x, COORD.maxX), yC: coord(y, COORD.maxY) });
    },
  });
  draggable(tip, {
    frame: top,
    onMove: (p) => {
      const res = spanner(state);
      const [Ax, Ay] = px(res.xA, res.yA);
      const dx = p.x - Ax, dy = -(p.y - Ay);
      const F = clamp(snap((Math.hypot(dx, dy) - TIP_GAP) / PX_PER_N, F_STEP), 0, state.maxF);
      if (cfg.free) {
        const phi = ((snap(deg(Math.atan2(dy, dx)), ANGLE_STEP) % 360) + 360) % 360;
        return set({ F, phi: F === 0 ? state.phi : phi });
      }
      let angle = snap(deg(Math.atan2(dy, dx)) - state.alpha, ANGLE_STEP);
      angle = ((angle % 360) + 360) % 360;
      set({ F, angle: F === 0 ? state.angle : angle });
    },
  });

  /* ---------- controls ---------- */
  const SLIDERS = {
    F: [L.force, 0, 100, F_STEP], r: [L.handDistance, R_MIN, R_MAX, R_STEP],
    angle: [L.angle, 0, 355, ANGLE_STEP], alpha: [L.alpha, 0, ALPHA_MAX, ANGLE_STEP],
    phi: [L.phi, 0, 355, ANGLE_STEP],
    xA: [L.xA, COORD.min, COORD.maxX, COORD.step], yA: [L.yA, COORD.min, COORD.maxY, COORD.step],
    xC: [L.xC, COORD.min, COORD.maxX, COORD.step], yC: [L.yC, COORD.min, COORD.maxY, COORD.step],
  };
  layout.controls.innerHTML = cfg.params.map((k) => slider(ID, k, ...SLIDERS[k], ui.showOnDrawing)).join("");
  const $ = (s) => layout.controls.querySelector(s);
  for (const key of cfg.params) {
    $(`#${ID}-${key}`).addEventListener("input", (e) => set({ [key]: Number(e.target.value) }));
  }
  // θ and φ are typed as they are shown: in the chosen convention (signed or acute) and unit (rule 31)
  for (const key of ["angle", "phi"].filter((k) => cfg.params.includes(k))) {
    const r = $(`#${ID}-${key}`);
    r.toDisplay = (v) => U.v(angleBetween(v, 0, angleMode).value, "angle");
    r.fromDisplay = (n) => typedDirection(n / U.v(1, "angle"), +r.value, angleMode, +r.min, +r.max);
  }
  const signsCtl = segmented({
    label: ui.signs,
    options: [{ value: "magnitude", text: ui.signsMagnitude }, { value: "axes", text: ui.signsAxes }],
    value: signMode,
    onChange: (v) => { signMode = v; direction = "assumed"; draw(); },
  });
  const directionCtl = segmented({
    label: ui.direction,
    options: [{ value: "assumed", text: ui.directionAssumed }, { value: "real", text: ui.directionReal }],
    value: direction,
    onChange: (v) => { direction = v; draw(); },
    note: `<label class="unknown-check"><input type="checkbox" id="${ID}-M-show" checked aria-label="${ui.showOnDrawing}"><span class="c-moment">${names(L.unknownsList)}</span></label>`,
  });
  // display choices, all together above the drawing: method, signs, unknowns, angles
  const methodCtl = selectRow({
    id: `${ID}-method`,
    label: ui.method,
    options: METHODS.map((m) => ({ value: m, text: L.methods[m] })),
    value: method,
    onChange: (v) => { method = v; draw(); },
  });
  const anglesCtl = segmented({
    label: ui.angles,
    options: [{ value: "absolute", text: ui.anglesAbsolute }, { value: "acute", text: ui.anglesAcute }],
    value: angleMode,
    onChange: (v) => { angleMode = v; draw(); },
  });
  const labelsCtl = labelsChoice(ui, {
    value: labelMode,
    onChange: (v) => { labelMode = v; tag = makeTag(v); draw(); },
  });
  const angleUnitCtl = segmented({
    label: ui.angleUnit,
    options: [{ value: "deg", text: "°" }, { value: "rad", text: "rad" }],
    value: angleUnit,
    onChange: (v) => { angleUnit = v; U = U.withAngle(v); draw(); },
  });
  layout.presentation.append(signsCtl.el, directionCtl.el, anglesCtl.el, angleUnitCtl.el, labelsCtl.el);
  layout.onDisplay(() => { drawGrid(); draw(); });   // the common display settings (text, formulas, lines, width) redraw the scene
  // the method goes with the calculation: at the top of the formulas box
  layout.formulas.parentElement.insertBefore(methodCtl.el, layout.formulas);
  const defsBox = definitionsBox(ui, [], rich);
  layout.formulas.parentElement.insertBefore(defsBox, layout.formulas);
  let defsFor = null;
  /** every symbol the current method uses is defined before the formulas */
  function renderDefs() {
    const keys = ["P", "A", "F", ...(cfg.free ? ["xyA"] : ["alpha"]),
      ...{ direct: ["r", "theta", "d"], cartesian: ["phi", "Fxy", "dxy", ...(cfg.free ? [] : ["xyA"])],
        polar: ["r", "theta", "Frt"], vector: ["phi", "vecPA", ...(cfg.free ? [] : ["xyA"])] }[method], "M", "equiv"];
    const id = keys.join();
    if (id === defsFor) return;
    defsFor = id;
    defsBox.querySelector("dl").innerHTML = keys.map((k) => {
      const [name, text] = L.defs[k];
      return `<div><dt>${names(name)}</dt><dd>${rich(text)}</dd></div>`;
    }).join("");
  }
  layout.presentation.querySelector(`#${ID}-M-show`).addEventListener("change", (e) => { visible.M = e.target.checked; draw(); });
  for (const key of cfg.params) {
    $(`#${ID}-${key}-show`).addEventListener("change", (e) => { visible[key] = e.target.checked; draw(); });
  }
  makeZoomable(svg, { stage: layout.stage, labels: ui });

  // Cartesian and vector methods are signed by nature: they need axes.
  const methodNeedsAxes = () => method === "cartesian" || method === "vector";

  const lesson = createLesson({
    note: layout.note,
    container: layout.instructions,
    steps: scene.steps,
    rich, ui,
    start: startStep,
    onEnter: (step, i) => { onStep?.(i); enter(step); },
    onSuccess: (step) => { if (step.successAnimation === "turn") turnNut(); },
  });

  function enter(step) {
    spin.style.transform = "";
    show = step.show || {};
    const s = step.setup || {};
    state.maxF = s.maxF ?? 100;
    if (!cfg.free) state.alpha = clamp(s.alpha ?? 0, 0, ALPHA_MAX);
    Object.assign(state, pick(s, cfg.free ? ["F", "phi", "xA", "yA", "xC", "yC"] : ["r", "F", "angle"]));
    state.F = Math.min(state.F, state.maxF);
    $(`#${ID}-F`).max = state.maxF;
    if (step.method) method = step.method;
    if (step.signs) signMode = step.signs;
    if (step.angles) angleMode = step.angles;
    direction = "assumed";
    draw();
  }

  function turnNut() {
    spin.style.transform = "rotate(-35deg)";
    setTimeout(() => { spin.style.transform = ""; }, 1400);
  }

  function set(patch) {
    Object.assign(state, patch);
    draw();
  }

  /* ---------- drawing ---------- */
  function draw() {
    derive();
    const res = spanner(state);
    const signs = methodNeedsAxes() ? "axes" : signMode;
    methodCtl.set(method);
    signsCtl.set(signs);
    signsCtl.setDisabled(methodNeedsAxes());
    directionCtl.set(direction);
    directionCtl.setDisabled(signs !== "axes");
    anglesCtl.set(angleMode);
    angleUnitCtl.set(angleUnit);
    layout.setSummary([
      signs === "axes" ? ui.signsAxes : ui.signsMagnitude,
      signs === "axes" ? `M : ${direction === "assumed" ? ui.directionAssumed : ui.directionReal}` : null,
      `${ui.angles} : ${angleMode === "acute" ? ui.anglesAcute : ui.anglesAbsolute} (${angleUnit === "rad" ? "rad" : "°"})`,
      `${ui.labels} : ${labelsName(ui, labelMode)}`,
    ].filter(Boolean).join(" ; "));   // ";" separates (rule 8: "·" is multiplication)
    setAttrs(body, { transform: `rotate(${-state.alpha} ${O.x} ${O.y})` });
    setAttrs(pivotHandle, { transform: `translate(${O.x} ${O.y})` });

    const phi = state.alpha + state.angle;                       // direction of F from the x axis
    const u = [Math.cos(rad(phi)), Math.sin(rad(phi))];          // unit vector of F (metres frame)
    const h = [Math.cos(rad(state.alpha)), Math.sin(rad(state.alpha))]; // unit vector of the handle
    const [Ox, Oy] = [O.x, O.y];
    const [Ax, Ay] = px(res.xA, res.yA);
    const len = state.F * PX_PER_N;
    const Tx = Ax + u[0] * len, Ty = Ay - u[1] * len;
    const show_ = show.construction !== false;
    const g = { res, u, h, Ax, Ay, Tx, Ty, len, signs };

    force.update(Ax, Ay, Tx, Ty);
    setAttrs(hand, { transform: `translate(${Ax} ${Ay})` });
    setAttrs(tip, { transform: `translate(${Tx + u[0] * TIP_GAP} ${Ty - u[1] * TIP_GAP})` });
    L_.F.update(Tx + u[0] * 40, Ty - u[1] * 40, tag("vec(F)", U.q(state.F, "force", 0)));
    if (cfg.free) L_.O.update(Ox - 16, Oy + 18, P);
    else L_.O.update(Ox - 34, Oy + 52, P);
    L_.A.update(Ax + h[1] * 22 - h[0] * 12, Ay + h[0] * 22 + h[1] * 12, "A");

    // ruler numbers only when the handle is horizontal (tilted, r is dimensioned anyway)
    toggle([...rulerLabels, rulerUnit], !cfg.free && state.alpha === 0);
    rulerLabels.forEach((lab, i) => lab.update(Ox + (i + 1) * 0.1 * PX_PER_M, Oy + 4, U.n((i + 1) * 0.1, "length", 1)));
    rulerUnit.update(hx + 34, Oy + 4, `r ${U.u("length")}`);

    // r = OA (or CA): drawn ON the segment it measures, label just beside it
    const n = [h[1], h[0]];                                      // screen normal to the segment, pointing "below" it
    setAttrs(rSeg, { x1: Ox, y1: Oy, x2: Ax, y2: Ay });
    const lo = cfg.free ? 16 : 30;                               // spanner: just outside the handle
    L_.r.update((Ox + Ax) / 2 + n[0] * lo, (Oy + Ay) / 2 + n[1] * lo, tag("r", U.q(state.r, "length", 2)));

    // α at O from the x axis (spanner: always drawn, it has a slider)
    setAttrs(refX, { x1: Ox, y1: Oy, x2: Ox + 170, y2: Oy });
    setAttrs(alphaArc, { d: arcPath(Ox, Oy, 62, 0, state.alpha) });
    L_.alpha.update(Ox + 116, Oy + 16, tag("α", U.q(state.alpha, "angle", 0)));

    // point scene: coordinates of A and C (dotted projections to the axes, named on the axes)
    if (cfg.free) {
      const [x0, y0] = worldPx(0, 0);
      const pts = { A: [Ax, Ay], C: [Ox, Oy] };
      for (const pt of ["A", "C"]) {
        const [X, Y] = pts[pt];
        setAttrs(proj[`x${pt}`], { x1: X, y1: Y, x2: X, y2: y0 + (pt === "A" ? 22 : 42) });
        setAttrs(proj[`y${pt}`], { x1: X, y1: Y, x2: x0 - 22, y2: Y });
        // outside the plot: x labels under the x axis (two rows), y labels left of the y axis
        L_[`x${pt}`].update(X, y0 + (pt === "A" ? 34 : 54), tag(`x_${pt}`, U.q(state[`x${pt}`], "length", 1)));
        L_[`y${pt}`].querySelector("text").setAttribute("text-anchor", "end");
        L_[`y${pt}`].update(x0 - 26, Y, tag(`y_${pt}`, U.q(state[`y${pt}`], "length", 1)));
      }
    }

    // θ at A, between the handle and the force, in the chosen angle convention (always drawn)
    const th = angleBetween(phi, state.alpha, angleMode);
    toggle([thetaArc, L_.theta, thetaRef], state.F > 0);
    if (state.F > 0) {
      setAttrs(thetaArc, { d: arcPath(Ax, Ay, 30, th.from, th.to) });
      // the reference side of θ: the line OA / CA itself (r, solid) continued beyond A (dotted)
      setAttrs(thetaRef, { x1: Ax, y1: Ay, x2: Ax + h[0] * 70, y2: Ay - h[1] * 70 });
      const m = rad((th.from + th.to) / 2);           // on the bisector of the angle
      L_.theta.update(Ax + 56 * Math.cos(m), Ay - 56 * Math.sin(m), tag("θ", U.q(th.value, "angle", 0)));
    }

    // annotations of parameters the user chose to hide (checkbox next to each slider)
    toggle([force, tip, L_.F], visible.F);
    if (cfg.free) {
      // r and θ are not parameters here: shown only by the methods that use them (direct, polar)
      const usesRTheta = method === "direct" || method === "polar";
      toggle([rSeg, L_.r], usesRTheta);
      if (!usesRTheta) toggle([thetaArc, L_.theta, thetaRef], false);
      toggle([alphaArc, L_.alpha, refX], false);
      for (const k of ["xA", "yA", "xC", "yC"]) toggle([proj[k], L_[k]], visible[k]);
    } else {
      // r is a distance; with the vector product it becomes the vector OA (drawn by that method)
      toggle([rSeg, L_.r], visible.r && method !== "vector");
      if (!visible.angle) toggle([thetaArc, L_.theta, thetaRef], false);
      toggle([alphaArc, L_.alpha, refX], visible.alpha);
      for (const k of ["xA", "yA", "xC", "yC"]) toggle([proj[k], L_[k]], false);
    }

    // hide every method construction, then draw the chosen one
    toggle([actF, armD, markD, L_.d, actFx, actFy, armDx, armDy, markDx, markDy, compA, compB, L_.compA, L_.compB,
      L_.armA, L_.armB, phiArc, L_.phi, phiRef, actFr, actFt, armR, markR, vecOA, copyF, para, L_.OA, mVec, L_.mVec], false);
    if (show_ && state.F > 0) ({ direct: drawDirect, cartesian: drawCartesian, polar: drawPolar, vector: drawVector })[method](g);
    // point scene: φ, the direction of F from the x axis, is a parameter: always drawn (unless hidden)
    if (cfg.free) {
      const on = visible.phi && state.F > 0;
      toggle([phiArc, L_.phi, phiRef], on);
      if (on) drawPhi(Ax, Ay);
    }

    // the unknown M: assumed (dashed, ↺ +) or real direction
    toggle([axes], signs === "axes");
    const assumed = signs === "axes" && direction === "assumed";
    if (assumed) {
      moment.setAttribute("class", "arrow c-moment dashed");
      moment.update(Ox, Oy, 74, 30, 120);
      toggle([L_.M], true);
      L_.M.setAttribute("class", "label c-moment");
      placeM(150, tag("vec(M)", `${signed(res.M, U.n(res.M, "torque", 1))} ${U.u("torque")}`));
    } else {
      const sweep = Math.sign(res.M) * Math.min(300, (res.absM / cfg.mFull) * 300);
      moment.setAttribute("class", `arrow ${senseClass(res.sense)}`);
      moment.update(Ox, Oy, 74, 90 - sweep / 2, sweep);
      toggle([L_.M], res.absM > 0);
      L_.M.setAttribute("class", `label ${senseClass(res.sense)}`);
      placeM(90 + Math.abs(sweep) / 2, `${tag("vec(M)", U.q(res.absM, "torque", 1))} ${senseArrow(res.sense)} ${senseSign(res.sense)}`);
    }

    if (!visible.M) toggle([moment, L_.M, mVec, L_.mVec], false);   // the unknown hidden by its checkbox
    renderFormulas(res, signs, th);

    /** The moment's label sits next to its arc: just outside the arc's left end (angle a, degrees). */
    function placeM(a, text) {
      const k = Math.min(Math.max(a, 120), 160);         // upper left of the nut, clear of the handle
      const x = Ox + 92 * Math.cos(rad(k)), y = Oy - 92 * Math.sin(rad(k)) - 30;
      L_.M.update(Math.max(x, V.x + 110), y, text);       // centred above the arc's end, never cut off
    }
    lesson.update({ ...state, ...res });
  }

  // 1 · Direct: line of action of F (dashed) and the lever arm d, perpendicular to it
  function drawDirect({ res, u, Ax, Ay }) {
    const k = 900;
    toggle([actF, armD, L_.d], true);
    setAttrs(actF, { x1: Ax - u[0] * k, y1: Ay + u[1] * k, x2: Ax + u[0] * k, y2: Ay - u[1] * k });
    const along = res.xA * u[0] + res.yA * u[1];
    const [Qx, Qy] = px(res.xA - along * u[0], res.yA - along * u[1]);   // foot of the perpendicular from O
    setAttrs(armD, { x1: O.x, y1: O.y, x2: Qx, y2: Qy });
    const dl = Math.hypot(Qx - O.x, Qy - O.y);
    if (dl > 18) {
      toggle([markD], true);
      const s = Math.sign(along) || 1;
      markD.update(Qx, Qy, u[0] * s, -u[1] * s, (O.x - Qx) / dl, (O.y - Qy) / dl);
    }
    // label beside the middle of d (offset along the line of action), on the upper side
    let ox = u[0], oy = -u[1];
    if (oy > 0 || (oy === 0 && ox < 0)) { ox = -ox; oy = -oy; }
    L_.d.update((O.x + Qx) / 2 + ox * 30, (O.y + Qy) / 2 + oy * 30, tag("d", U.q(res.d, "length", 2)));
  }

  // 2 · Cartesian: F_x and F_y, their lines of action, and their lever arms d_x = |y_A|, d_y = |x_A|
  function drawCartesian({ res, Ax, Ay }) {
    toggle([actFx, actFy, armDx, armDy, compA, compB, L_.compA, L_.compB, L_.armA, L_.armB, phiArc, L_.phi, phiRef], true);
    setAttrs(actFx, { x1: O.x - 60, y1: Ay, x2: Ax + 160, y2: Ay });   // F_x acts along a horizontal line through A
    setAttrs(actFy, { x1: Ax, y1: O.y + 60, x2: Ax, y2: Ay - 160 });   // F_y acts along a vertical line through A
    setAttrs(armDx, { x1: O.x, y1: O.y, x2: O.x, y2: Ay });            // lever arm of F_x: from O, perpendicular
    setAttrs(armDy, { x1: O.x, y1: O.y, x2: Ax, y2: O.y });            // lever arm of F_y
    toggle([markDx], Math.abs(Ay - O.y) > 18);
    toggle([markDy], Math.abs(Ax - O.x) > 18);
    markDx.update(O.x, Ay, 1, 0, 0, Ay < O.y ? 1 : -1);
    markDy.update(Ax, O.y, 0, Ay < O.y ? -1 : 1, -1, 0);
    compA.update(Ax, Ay, Ax + res.Fx * PX_PER_N, Ay);
    compB.update(Ax, Ay, Ax, Ay - res.Fy * PX_PER_N);
    const signs = "axes";
    L_.compA.update(Ax + res.Fx * PX_PER_N + (res.Fx >= 0 ? 46 : -46), Ay + (res.Fy > 0 ? 14 : -14), tag("vec(F_x)", comp(res.Fx, signs)));
    L_.compB.update(Ax + (res.Fx > 0 ? -48 : 48), Ay - res.Fy * PX_PER_N - (res.Fy >= 0 ? 12 : -12), tag("vec(F_y)", comp(res.Fy, signs)));
    L_.armA.update(O.x + 50, (O.y + Ay) / 2, tag("d_x", U.q(Math.abs(res.yA), "length", 2)));   // right of its arm, clear of M
    L_.armB.update(Ax - 44, O.y + 18, tag("d_y", U.q(Math.abs(res.xA), "length", 2)));
    drawPhi(Ax, Ay);
  }

  // φ: angle of F from the x axis, in the chosen convention (arc at A)
  function drawPhi(Ax, Ay) {
    const p = angleBetween(state.alpha + state.angle, 0, angleMode);
    setAttrs(phiArc, { d: arcPath(Ax, Ay, 44, p.from, p.to) });
    ray(phiRef, Ax, Ay, p.from, 80);
    // on the bisector of the angle, further out than θ's label
    const m = rad((p.from + p.to) / 2);
    L_.phi.update(Ax + 92 * Math.cos(m), Ay - 92 * Math.sin(m), tag("φ", U.q(p.value, "angle", 0)));
  }

  // 3 · Polar: F_r (along OA, through O: lever arm 0) and F_θ (perpendicular to OA: lever arm r)
  function drawPolar({ res, h, Ax, Ay, signs }) {
    toggle([actFr, actFt, armR, compA, compB, L_.compA, L_.compB, L_.armA, L_.armB], true);
    const k = 700;
    setAttrs(actFr, { x1: O.x - h[0] * 120, y1: O.y + h[1] * 120, x2: Ax + h[0] * 160, y2: Ay - h[1] * 160 });
    setAttrs(actFt, { x1: Ax + h[1] * k, y1: Ay + h[0] * k, x2: Ax - h[1] * k, y2: Ay - h[0] * k });
    setAttrs(armR, { x1: O.x, y1: O.y, x2: Ax, y2: Ay });
    toggle([markR], true);
    markR.update(Ax, Ay, -h[0], h[1], -h[1], -h[0]);
    const Fr = [h[0] * res.Fr, h[1] * res.Fr], Ft = [-h[1] * res.Ftheta, h[0] * res.Ftheta];
    compA.update(Ax, Ay, Ax + Fr[0] * PX_PER_N, Ay - Fr[1] * PX_PER_N);
    compB.update(Ax, Ay, Ax + Ft[0] * PX_PER_N, Ay - Ft[1] * PX_PER_N);
    L_.compA.update(Ax + Fr[0] * PX_PER_N + h[0] * 40 * Math.sign(res.Fr || 1), Ay - Fr[1] * PX_PER_N + 16, tag("vec(F_r)", comp(res.Fr, signs)));
    L_.compB.update(Ax + Ft[0] * PX_PER_N + 52, Ay - Ft[1] * PX_PER_N - 8, tag("vec(F_θ)", comp(res.Ftheta, signs)));
    L_.armA.update(O.x - 58, O.y - 24, tag("d_r", "0"));
    L_.armB.update((O.x + Ax) / 2 - h[1] * 40, (O.y + Ay) / 2 - h[0] * 40, tag("d_θ", U.q(state.r, "length", 2)));
  }

  // 4 · Vector product: the vectors OA and F (F also drawn from O), the parallelogram they span
  //     (its area is |M|), and the moment vector, perpendicular to the page (⊙ out, ⊗ in)
  function drawVector({ res, Ax, Ay, Tx, Ty, signs }) {
    toggle([vecOA, copyF, para, L_.OA, mVec, L_.mVec], true);
    const oaLen = Math.hypot(Ax - O.x, Ay - O.y), gap = 9 / (oaLen || 1);
    vecOA.update(O.x, O.y, Ax - (Ax - O.x) * gap, Ay - (Ay - O.y) * gap);
    const fx = Tx - Ax, fy = Ty - Ay;
    copyF.update(O.x, O.y, O.x + fx, O.y + fy);
    setAttrs(para, { points: `${O.x},${O.y} ${Ax},${Ay} ${Tx},${Ty} ${O.x + fx},${O.y + fy}` });
    L_.OA.update((O.x + Ax) / 2 + 18, (O.y + Ay) / 2 - 18, `vec(${P}A)`);
    const out = signs === "axes" && direction === "assumed" ? true : res.M >= 0;   // assumed: +z (out of the page)
    const [mx, my] = cfg.free ? [O.x - 44, O.y + 44] : [O.x - 76, O.y - 10];   // clear of the nut / of y_C's label
    setAttrs(mVec, { transform: `translate(${mx} ${my})` });
    toggle([mVecDot], out);
    toggle([mVecCross], !out);
    setAttrs(mVecCross, { d: "M -6 -6 L 6 6 M -6 6 L 6 -6" });
    L_.mVec.update(mx, my + 26, `vec(M_${P})`);
  }

  /** A component's value: signed with absolute angles in axes mode; otherwise a magnitude (the arrow shows the direction). */
  function comp(x, signs) {
    return signs === "axes" && angleMode === "absolute" ? `${signed(x, U.n(x, "force", 0))} ${U.u("force")}` : U.q(Math.abs(x), "force", 0);
  }

  /* ---------- formulas ---------- */
  function renderFormulas(res, signs, th) {
    renderDefs();
    const s = (cls, text) => `<span class="${cls}">${names(text)}</span>`;
    const v = (cls, text) => s(`num ${cls}`, text);
    const nn = (x, dim, dec) => U.n(x, dim, dec);
    const sg = (x, dim, dec) => signed(x, nn(x, dim, dec));                 // +3 / −3
    const pr = (x, dim, dec) => paren(x, nn(x, dim, dec));                  // (−3)
    const trig = (x) => v("", paren(x, num(x, 3)));
    const result = (cls, text, dim) => `<span class="result">= ${v(cls, text)} <span class="unit">${U.u(dim)}</span></span>`;
    const row = (html) => `<span class="formula-row">${html}</span>`;
    const F = s("c-force", "F"), r = s("c-distance", "r"), M = s("c-moment", "M");
    const axesMode = signs === "axes";
    const acute = angleMode === "acute";
    const Mres = axesMode ? sg(res.M, "torque", 1) : nn(res.absM, "torque", 1);
    const plusMinus = (x) => (x < -1e-9 ? "−" : "+");
    const thv = th.value;                                                  // θ in the chosen convention
    const sinTh = Math.sin(rad(thv)), cosTh = Math.cos(rad(thv));
    const phiAbs = norm180(state.alpha + state.angle);
    const phiAc = angleBetween(state.alpha + state.angle, 0, "acute").value;
    const phiV = acute ? phiAc : phiAbs;
    const cosP = Math.cos(rad(phiV)), sinP = Math.sin(rad(phiV));
    const cosA = Math.cos(rad(state.alpha)), sinA = Math.sin(rad(state.alpha));
    // relative coordinates of A: spanner x_A (O is the origin), point scene x_A − x_C
    const X = cfg.free ? "(x_A − x_C)" : "x_A", Y = cfg.free ? "(y_A − y_C)" : "y_A";
    const xRow = cfg.free
      ? row(`${s("c-distance", "x_A − x_C")} = ${v("c-distance", nn(state.xA, "length", 1))} − ${v("c-distance", nn(state.xC, "length", 1))} ${result("c-distance", signed(res.xA, nn(res.xA, "length", 2)), "length")} ; ${s("c-distance", "y_A − y_C")} = ${v("c-distance", nn(state.yA, "length", 1))} − ${v("c-distance", nn(state.yC, "length", 1))} ${result("c-distance", signed(res.yA, nn(res.yA, "length", 2)), "length")}`)
      : null;
    const angleRow = (name, value) => row(`${s("c-angle", name)} = ${v("c-angle", U.n(value, "angle", 0))} <span class="unit">${U.u("angle")}</span>`);
    const notes = [];
    let rows = [];

    if (method === "direct") {
      const sign = axesMode ? plusMinus(res.M) : "";
      rows = [
        acute
          ? row(`${s("c-distance", "d")} = ${r} · sin θ = ${v("c-distance", nn(state.r, "length", 2))} · ${trig(sinTh)} ${result("c-distance", nn(res.d, "length", 3), "length")}`)
          : row(`${s("c-distance", "d")} = ${r} · |sin θ| = ${v("c-distance", nn(state.r, "length", 2))} · |${trig(sinTh)}| ${result("c-distance", nn(res.d, "length", 3), "length")}`),
        row(`${M} = ${sign}${F} · ${s("c-distance", "d")} = ${sign}${v("c-force", nn(state.F, "force", 0))} · ${v("c-distance", nn(res.d, "length", 3))} ${result("c-moment", Mres, "torque")}`),
      ];
      if (axesMode) notes.push(ui.inspectionNote);
    } else if (method === "cartesian") {
      if (acute) {
        // magnitudes, lever arms, signs read on the drawing
        const sx = plusMinus(-res.yA * res.Fx), sy = plusMinus(res.xA * res.Fy);
        rows = [
          angleRow("φ", phiAc),
          row(`${s("c-force", "F_x")} = ${F} · cos φ = ${v("c-force", nn(state.F, "force", 0))} · ${trig(cosP)} ${result("c-force", nn(Math.abs(res.Fx), "force", 1), "force")}`),
          row(`${s("c-force", "F_y")} = ${F} · sin φ = ${v("c-force", nn(state.F, "force", 0))} · ${trig(sinP)} ${result("c-force", nn(Math.abs(res.Fy), "force", 1), "force")}`),
          cfg.free
            ? row(`${s("c-distance", "d_x")} = |${s("c-distance", "y_A − y_C")}| ${result("c-distance", nn(Math.abs(res.yA), "length", 2), "length")} ; ${s("c-distance", "d_y")} = |${s("c-distance", "x_A − x_C")}| ${result("c-distance", nn(Math.abs(res.xA), "length", 2), "length")}`)
            : row(`${s("c-distance", "d_x")} = ${r} · sin α ${result("c-distance", nn(Math.abs(res.yA), "length", 3), "length")} ; ${s("c-distance", "d_y")} = ${r} · cos α ${result("c-distance", nn(Math.abs(res.xA), "length", 3), "length")}`),
          row(`${M} = ${sx}${s("c-force", "F_x")} · ${s("c-distance", "d_x")} ${sy} ${s("c-force", "F_y")} · ${s("c-distance", "d_y")} = ${sx}${v("c-force", nn(Math.abs(res.Fx), "force", 1))} · ${v("c-distance", nn(Math.abs(res.yA), "length", 3))} ${sy} ${v("c-force", nn(Math.abs(res.Fy), "force", 1))} · ${v("c-distance", nn(Math.abs(res.xA), "length", 3))} ${result("c-moment", Mres, "torque")}`),
        ];
        notes.push(ui.inspectionNote);
      } else {
        // signed components and coordinates: the signs come out of the trigonometry
        rows = [
          cfg.free
            ? angleRow("φ", phiAbs)
            : row(`${s("c-angle", "φ")} = α + θ = ${v("c-angle", U.n(state.alpha, "angle", 0))} + ${v("c-angle", paren(th.value, U.n(th.value, "angle", 0)))} ${result("c-angle", U.n(phiAbs, "angle", 0), "angle")}`),
          row(`${s("c-force", "F_x")} = ${F} · cos φ = ${v("c-force", nn(state.F, "force", 0))} · ${trig(cosP)} ${result("c-force", sg(res.Fx, "force", 1), "force")}`),
          row(`${s("c-force", "F_y")} = ${F} · sin φ = ${v("c-force", nn(state.F, "force", 0))} · ${trig(sinP)} ${result("c-force", sg(res.Fy, "force", 1), "force")}`),
          xRow || row(`${s("c-distance", "x_A")} = ${r} · cos α ${result("c-distance", sg(res.xA, "length", 3), "length")} ; ${s("c-distance", "y_A")} = ${r} · sin α ${result("c-distance", sg(res.yA, "length", 3), "length")}`),
          row(`${M} = ${s("c-distance", X)} · ${s("c-force", "F_y")} − ${s("c-distance", Y)} · ${s("c-force", "F_x")} = ${v("c-distance", pr(res.xA, "length", 3))} · ${v("c-force", pr(res.Fy, "force", 1))} − ${v("c-distance", pr(res.yA, "length", 3))} · ${v("c-force", pr(res.Fx, "force", 1))} ${result("c-moment", Mres, "torque")}`),
        ];
      }
    } else if (method === "polar") {
      const FrV = !acute && axesMode ? sg(res.Fr, "force", 1) : nn(Math.abs(res.Fr), "force", 1);
      const FtV = !acute && axesMode ? sg(res.Ftheta, "force", 1) : nn(Math.abs(res.Ftheta), "force", 1);
      const sinExpr = !acute && !axesMode ? `|sin θ|` : "sin θ";
      const cosExpr = !acute && !axesMode ? `|cos θ|` : "cos θ";
      const tri = (x) => (!acute && !axesMode ? `|${trig(x)}|` : trig(x));
      const sign = axesMode && acute ? plusMinus(res.M) : "";
      rows = [
        row(`${s("c-force", "F_r")} = ${F} · ${cosExpr} = ${v("c-force", nn(state.F, "force", 0))} · ${tri(cosTh)} ${result("c-force", FrV, "force")}`),
        row(`${s("c-force", "F_θ")} = ${F} · ${sinExpr} = ${v("c-force", nn(state.F, "force", 0))} · ${tri(sinTh)} ${result("c-force", FtV, "force")}`),
        row(`${M} = ${sign}${s("c-force", "F_θ")} · ${r} = ${sign}${v("c-force", !acute && axesMode ? pr(res.Ftheta, "force", 1) : nn(Math.abs(res.Ftheta), "force", 1))} · ${v("c-distance", nn(state.r, "length", 2))} ${result("c-moment", Mres, "torque")}`),
      ];
      notes.push(names(L.polarNote));
      if (axesMode && acute) notes.push(ui.inspectionNote);
    } else {
      const comps = acute
        ? `(${plusMinus(res.Fx)}${F} · cos φ ; ${plusMinus(res.Fy)}${F} · sin φ)`
        : `(${F} · cos φ ; ${F} · sin φ)`;
      rows = [
        acute ? angleRow("φ", phiAc) : cfg.free ? angleRow("φ", phiAbs) : row(`${s("c-angle", "φ")} = α + θ ${result("c-angle", U.n(phiAbs, "angle", 0), "angle")}`),
        cfg.free
          ? row(`${s("c-distance", `vec(${P}A)`)} = (${s("c-distance", "x_A − x_C")} ; ${s("c-distance", "y_A − y_C")}) = (${v("c-distance", nn(res.xA, "length", 2))} ; ${v("c-distance", nn(res.yA, "length", 2))}) <span class="unit">${U.u("length")}</span>`)
          : row(`${s("c-distance", "vec(OA)")} = (${r} · cos α ; ${r} · sin α) = (${v("c-distance", nn(res.xA, "length", 3))} ; ${v("c-distance", nn(res.yA, "length", 3))}) <span class="unit">${U.u("length")}</span>`),
        row(`${s("c-force", "vec(F)")} = ${comps} = (${v("c-force", nn(res.Fx, "force", 1))} ; ${v("c-force", nn(res.Fy, "force", 1))}) <span class="unit">${U.u("force")}</span>`),
        row(`${s("c-moment", `vec(M_${P})`)} = ${s("c-distance", `vec(${P}A)`)} ${ui.crossSymbol} ${s("c-force", "vec(F)")}`),
        row(`${s("c-moment", `M_{${P},z}`)} = ${s("c-distance", X)} · ${s("c-force", "F_y")} − ${s("c-distance", Y)} · ${s("c-force", "F_x")}`),
        row(`= ${v("c-distance", pr(res.xA, "length", 3))} · ${v("c-force", pr(res.Fy, "force", 1))} − ${v("c-distance", pr(res.yA, "length", 3))} · ${v("c-force", pr(res.Fx, "force", 1))} ${result("c-moment", Mres, "torque")}`),
      ];
      notes.push(names(L.vectorNote));
    }

    const senseWord = res.sense === "none" ? L.noTurn : res.sense === "cw" ? ui.clockwise : ui.anticlockwise;
    if (axesMode && direction === "assumed") notes.push(`${ui.assumedNote} <span class="c-moment">↺ (+)</span>`);
    if (axesMode && direction === "real") {
      rows.push(row(`${ui.directionReal} : ${M} = ${v("c-moment", nn(res.absM, "torque", 1))} <span class="unit">${U.u("torque")}</span> <span class="${senseClass(res.sense)}">${senseArrow(res.sense)} ${senseWord}</span>`));
    }
    if (!axesMode) notes.push(`<span class="${senseClass(res.sense)}">${senseArrow(res.sense)} ${senseWord}</span>`);
    layout.formulas.innerHTML = `
      <div class="formula">${rows.join("")}</div>
      <div class="formula-note">${notes.join("<br>")}</div>`;

    const phiShown = angleBetween(state.alpha + state.angle, 0, angleMode).value;
    const out = {
      F: () => `F = ${U.q(state.F, "force", 0)}`,
      r: () => `r = ${U.q(state.r, "length", 2)}`,
      angle: () => `θ = ${U.q(th.value, "angle", 0)}`,
      alpha: () => `α = ${U.q(state.alpha, "angle", 0)}`,
      phi: () => `φ = ${U.q(phiShown, "angle", 0)}`,
      xA: () => `x_A = ${U.q(state.xA, "length", 1)}`, yA: () => `y_A = ${U.q(state.yA, "length", 1)}`,
      xC: () => `x_C = ${U.q(state.xC, "length", 1)}`, yC: () => `y_C = ${U.q(state.yC, "length", 1)}`,
    };
    for (const key of cfg.params) {
      $(`#${ID}-${key}`).value = state[key];
      $(`#${ID}-${key}-out`).innerHTML = names(out[key]());
    }
  }

  lesson.go(lesson.index);
  return { svg };
}

const senseClass = (sense) => (sense === "cw" ? "c-cw" : sense === "ccw" ? "c-ccw" : "c-muted");
const senseArrow = (sense) => (sense === "cw" ? "↻" : sense === "ccw" ? "↺" : "");
const senseSign = (sense) => (sense === "cw" ? "(−)" : sense === "ccw" ? "(+)" : "");

/** A ray from (x, y) in direction a (degrees, maths convention), length len. */
function ray(line, x, y, a, len) {
  setAttrs(line, { x1: x, y1: y, x2: x + len * Math.cos(rad(a)), y2: y - len * Math.sin(rad(a)) });
}

/** SVG arc around (cx, cy) from a0 to a1 (degrees, maths convention: anticlockwise if a1 > a0). */
function arcPath(cx, cy, r, a0, a1) {
  const p = (d) => [cx + r * Math.cos(rad(d)), cy - r * Math.sin(rad(d))];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  const sweep = a1 - a0;
  const large = Math.abs(sweep) > 180 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} ${sweep >= 0 ? 0 : 1} ${x1} ${y1}`;
}

// A slider with a checkbox to show or hide the parameter's annotation on the drawing.
const slider = (id, key, text, min, max, step, show) => sliderHTML({ id: `${id}-${key}`, text, min, max, step, show });

function toggle(nodes, on) {
  for (const n of nodes) n.style.display = on ? "" : "none";
}

function pick(obj, keys) {
  return Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));
}
