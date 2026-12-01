// Scene 2 — a seesaw: it balances when clockwise moments = anticlockwise moments.

import { el, setAttrs, arrow, arcArrow, label, autoScaleLabels } from "../../lib/svg.js";
import { segmented, labelsChoice, labelsName } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { makeTag } from "../../lib/labels.js";
import { drawAxes, signed, paren } from "../../lib/signs.js";
import { draggable, toLocal } from "../../lib/drag.js";
import { createLesson } from "../../lib/lesson.js";
import { makeColorizer, sub } from "../../lib/colors.js";
import { seesaw, snap, clamp } from "../../shared/moments/physics.js";

const W = 800, H = 520;
const O = { x: 400, y: 250 };          // pivot (top of the triangle)
const PX_PER_M = 140;
const HALF_M = 2.5;                    // beam goes from −2.5 m to +2.5 m
const STEP_M = 0.5;
const BEAM_T = 24;                     // beam thickness
const GROUND_Y = 330;
const TRAY_Y = 480;                    // baseline of the block tray
const DIST_ROWS = [352, 372];          // two rows of distance labels, so neighbours never overlap
const PX_PER_N = 0.1;                  // weight arrows: 600 N = 60 px
// The beam rests on the ground at this tilt (end of beam touches the ground).
const MAX_TILT = Math.asin((GROUND_Y - O.y - BEAM_T / 2) / (HALF_M * PX_PER_M)) * 180 / Math.PI;

const blockH = (w) => 36 + w / 15;     // tall enough for two lines: name and value
const BLOCK_W = 66;

export function createSeesawScene({ layout, scene, rich, names, num, units: U, ui, params, startStep, onStep }) {
  const stageEl = layout.stage;
  const L = scene.labels;
  let blocks = [];        // { id, n (name index: W₁, W₂…), w, x (m) | null if in tray, fixed }
  let colorMode = "role"; // "role" (by type) | "group" (by pair), see lib/colors.js
  let colorOf = makeColorizer(colorMode);
  let signMode = "magnitude"; // see lib/signs.js
  let direction = "assumed";  // for the unknown ΣM in "axes" mode
  let labelMode = params?.get("labels") || "names";  // lib/labels.js (default: names only)
  let tag = makeTag(labelMode);
  let tilt = 0;           // current visual tilt, degrees, anticlockwise positive
  let holding = false;    // true while dragging: someone holds the seesaw still
  let nextId = 0;

  /* ---------- SVG ---------- */
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, stageEl);
  autoScaleLabels(svg, { max: 1.25 }); // block labels must still fit inside blocks
  el("line", { class: "ground", x1: 20, y1: GROUND_Y, x2: W - 20, y2: GROUND_Y }, svg);
  el("polygon", { class: "body", points: `${O.x},${O.y} ${O.x - 42},${GROUND_Y} ${O.x + 42},${GROUND_Y}` }, svg);
  el("line", { class: "line-thin dashed c-guide", x1: 30, y1: TRAY_Y - 92, x2: W - 30, y2: TRAY_Y - 92, opacity: 0.5 }, svg);
  label(svg, "small c-pivot").update(O.x + 54, GROUND_Y - 14, "O");
  const trayHint = label(svg, "small c-muted");
  trayHint.update(W / 2, TRAY_Y + 22, L.trayHint);

  const forces = el("g", {}, svg);       // weight arrows (always vertical)
  const beam = el("g", {}, svg);         // rotates with the tilt
  el("rect", { class: "body", x: O.x - HALF_M * PX_PER_M - 10, y: O.y - BEAM_T, width: 2 * HALF_M * PX_PER_M + 20, height: BEAM_T, rx: 6 }, beam);
  for (let m = -HALF_M; m <= HALF_M + 1e-9; m += STEP_M) {
    const x = O.x + m * PX_PER_M;
    el("line", { class: "line-thin c-muted", x1: x, y1: O.y - BEAM_T, x2: x, y2: O.y - BEAM_T + 6 }, beam);
    if (m !== 0) label(beam, "small c-muted").update(x, O.y - BEAM_T / 2 + 2, U.n(Math.abs(m), "length", 1));
  }
  el("circle", { class: "c-pivot solid", cx: O.x, cy: O.y - BEAM_T / 2, r: 5 }, beam);
  label(beam, "small c-muted").update(O.x + HALF_M * PX_PER_M - 8, O.y + 14, `d ${U.u("length")}`);
  const onBeam = el("g", {}, beam);
  // total moment ΣM about O: the unknown (assumed ↺ in "axes" mode, real sense otherwise)
  const netArc = arcArrow(svg, "c-moment", { head: 13 });
  const netLabel = label(svg);
  const axes = drawAxes(svg, 36, 150);
  const tray = el("g", {}, svg);
  const status = label(svg);

  /* ---------- controls ---------- */
  const colorCtl = segmented({
    label: ui.colors,
    options: [{ value: "role", text: ui.colorsRole }, { value: "group", text: ui.colorsGroup }],
    value: colorMode,
    onChange: (v) => { setColorMode(v); render(); },
  });
  const signsCtl = segmented({
    label: ui.signs,
    options: [{ value: "magnitude", text: ui.signsMagnitude }, { value: "axes", text: ui.signsAxes }],
    value: signMode,
    onChange: (v) => { setSigns(v, "assumed"); render(); },
  });
  const directionCtl = segmented({
    label: ui.direction,
    options: [{ value: "assumed", text: ui.directionAssumed }, { value: "real", text: ui.directionReal }],
    value: direction,
    onChange: (v) => { direction = v; render(); },
    note: `<label class="unknown-check"><input type="checkbox" id="ss-M-show" checked aria-label="${ui.showOnDrawing}"><span class="c-moment">${names(L.unknownsList)}</span></label>`,
  });
  const hint = document.createElement("div");
  hint.innerHTML = `<p class="formula-note">${L.controlsHint}</p>
    <button class="btn" type="button" id="ss-reset">${L.reset}</button>`;
  const labelsCtl = labelsChoice(ui, {
    value: labelMode,
    onChange: (v) => { labelMode = v; tag = makeTag(v); render(); },
  });
  layout.presentation.append(colorCtl.el, signsCtl.el, directionCtl.el, labelsCtl.el);
  layout.onDisplay(() => update());   // the common display settings (text, formulas, lines, width) redraw the scene
  let showNet = true;   // the unknown ΣM can be hidden
  layout.presentation.querySelector("#ss-M-show").addEventListener("change", (e) => { showNet = e.target.checked; });
  layout.controls.append(hint);
  makeZoomable(svg, { stage: layout.stage, labels: ui });
  const summary = () => layout.setSummary([
    colorMode === "group" ? ui.colorsGroup : ui.colorsRole,
    signMode === "axes" ? ui.signsAxes : ui.signsMagnitude,
    signMode === "axes" ? `ΣM : ${direction === "assumed" ? ui.directionAssumed : ui.directionReal}` : null,
    `${ui.labels} : ${labelsName(ui, labelMode)}`,
  ].filter(Boolean).join(" ; "));   // ";" separates (rule 8: "·" is multiplication)
  hint.querySelector("#ss-reset").addEventListener("click", () => enter(lesson.step));

  function setColorMode(mode) {
    colorMode = mode;
    colorOf = makeColorizer(mode);
    colorCtl.set(mode);
  }
  function setSigns(mode, dir) {
    signMode = mode;
    direction = dir;
    signsCtl.set(mode);
    directionCtl.set(dir);
    directionCtl.setDisabled(mode !== "axes");
  }
  const assumedView = () => signMode === "axes" && direction === "assumed";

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
    blocks = [
      ...(s.fixed || []).map((b) => ({ id: nextId++, w: b.w, x: b.x, fixed: true })),
      ...(s.tray || []).map((w) => ({ id: nextId++, w, x: null, fixed: false })),
    ].map((b, i) => ({ ...b, n: i + 1 }));
    setColorMode(step.colors || scene.colors || "role");
    setSigns(step.signs || scene.signs || "magnitude", "assumed");
    tilt = targetTilt();
    render();
  }

  /* ---------- blocks ---------- */
  function render() {
    summary();
    onBeam.replaceChildren();
    tray.replaceChildren();
    const placed = blocks.filter((b) => b.x !== null);
    const stackY = new Map(); // stack blocks that share a position
    for (const b of placed) {
      const base = stackY.get(b.x) || 0;
      stackY.set(b.x, base + blockH(b.w));
      drawBlock(b, onBeam, O.x + b.x * PX_PER_M, O.y - BEAM_T - base);
    }
    const inTray = blocks.filter((b) => b.x === null);
    const gap = 24, total = inTray.length * BLOCK_W + (inTray.length - 1) * gap;
    inTray.forEach((b, i) => drawBlock(b, tray, W / 2 - total / 2 + BLOCK_W / 2 + i * (BLOCK_W + gap), TRAY_Y));
    trayHint.style.display = inTray.length ? "" : "none";
    update();
  }

  function drawBlock(b, parent, cx, bottom) {
    const h = blockH(b.w);
    const g = el("g", { class: `block ${b.fixed ? "is-fixed" : ""}`, transform: `translate(${cx} ${bottom})` }, parent);
    el("rect", { class: "body block-body", x: -BLOCK_W / 2, y: -h, width: BLOCK_W, height: h, rx: 5 }, g);
    const cls = `small ${colorOf("force", b.n)}`;
    // name above value inside the block (one line only if the label mode shows just one)
    if (labelMode === "both") {
      label(g, cls).update(0, -h / 2 - 9, `vec(W${sub(b.n)})`);
      label(g, cls).update(0, -h / 2 + 9, U.q(b.w, "force", 0));
    } else {
      label(g, cls).update(0, -h / 2, labelMode === "names" ? `vec(W${sub(b.n)})` : U.q(b.w, "force", 0));
    }
    if (b.fixed) {
      label(g, "small c-muted").update(0, -h - 12, "🔒");
      return;
    }
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute("aria-label", `W${sub(b.n)} = ${U.q(b.w, "force", 0)}`);
    g.addEventListener("keydown", (e) => onKey(e, b));

    g.dataset.id = b.id;

    // Drag inside the block's own layer (beam or tray). The beam is held
    // still while dragging, so its frame doesn't move under the pointer.
    let start = null;
    draggable(g, {
      frame: parent,
      onStart: (p) => { holding = true; start = p; },
      onMove: (p) => setAttrs(g, { transform: `translate(${cx + p.x - start.x} ${bottom + p.y - start.y})` }),
      onEnd: (_p, e) => {
        holding = false;
        const local = toLocal(onBeam, e); // drop point in the (possibly tilted) beam frame
        const xm = (local.x - O.x) / PX_PER_M;
        const nearBeam = local.y > O.y - BEAM_T - 160 && local.y < O.y + 30 && Math.abs(xm) <= HALF_M + 0.3;
        b.x = nearBeam ? clamp(snap(xm, STEP_M), -HALF_M, HALF_M) : null;
        render();
        focusBlock(b);
      },
    });
  }

  // Keyboard: ←/→ move by 0.5 m (a tray block lands on the beam), Delete sends back to the tray.
  function onKey(e, b) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const d = e.key === "ArrowLeft" ? -STEP_M : STEP_M;
      b.x = b.x === null ? d : clamp(b.x + d, -HALF_M, HALF_M);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      b.x = null;
    } else return;
    e.preventDefault();
    render();
    focusBlock(b);
  }

  function focusBlock(b) {
    svg.querySelector(`.block[data-id="${b.id}"]`)?.focus({ preventScroll: true });
  }

  /* ---------- physics & animation ---------- */
  function physics() {
    return seesaw(blocks.filter((b) => b.x !== null));
  }

  function targetTilt() {
    const { net } = physics();
    return Math.abs(net) < 1e-6 ? 0 : Math.sign(net) * MAX_TILT;
  }

  function update() {
    const res = physics();
    renderPanel(res);
    lesson.update({
      ...res,
      placed: blocks.filter((b) => !b.fixed && b.x !== null).length,
      trayLeft: blocks.filter((b) => b.x === null).length,
    });
  }

  function frame() {
    if (!holding) tilt += (targetTilt() - tilt) * 0.12;
    if (Math.abs(targetTilt() - tilt) < 0.01 && !holding) tilt = targetTilt();
    setAttrs(beam, { transform: `rotate(${-tilt} ${O.x} ${O.y - BEAM_T / 2})` });
    drawForces();
    requestAnimationFrame(frame);
  }

  function drawForces() {
    forces.replaceChildren();
    const t = (tilt * Math.PI) / 180;
    const cy = O.y - BEAM_T / 2;
    for (const b of blocks) {
      if (b.x === null) continue;
      // contact point under the block, rotated with the beam; weight acts straight down
      const lx = b.x * PX_PER_M;
      const px = O.x + lx * Math.cos(t);
      const py = cy - lx * Math.sin(t) + BEAM_T / 2;
      arrow(forces, colorOf("force", b.n), { head: 11, width: 9 }).update(px, py + 4, px, py + 4 + b.w * PX_PER_N);
      // the single dot of an arrow: where it applies (contact point under the block)
      el("circle", { class: `solid ${colorOf("force", b.n)}`, cx: px, cy: py + 4, r: 2.5 }, forces);
    }
    // Name each distance: d₁ = 1.5 [m]. Blocks stacked at one spot share a label (d₁ = d₂ = 1 [m]).
    const byPos = new Map();
    for (const b of blocks) if (b.x !== null) byPos.set(b.x, [...(byPos.get(b.x) || []), b]);
    for (const [x, group] of byPos) {
      const px = O.x + x * PX_PER_M * Math.cos(t);
      const row = DIST_ROWS[Math.abs(Math.round(x / STEP_M)) % 2];
      const names = group.map((b) => `d${sub(b.n)}`).join(" = ");
      label(forces, `small ${colorOf("distance", group[0].n)}`).update(px, row, tag(names, U.q(Math.abs(x), "length", 1)));
    }
    const res = physics();
    toggle(axes, signMode === "axes");
    const top = O.y - BEAM_T - 4;
    if (assumedView()) {
      netArc.setAttribute("class", "arrow c-moment dashed");
      netArc.update(O.x, top, 46, 40, 100);
      netLabel.setAttribute("class", "label small c-moment");
      netLabel.update(O.x, top - 64, tag("Σvec(M)", `${signed(res.net, U.n(res.net, "torque", 0))} ${U.u("torque")}`));
    } else {
      const cls = res.sense === "ccw" ? "c-ccw" : res.sense === "cw" ? "c-cw" : "c-success";
      netArc.setAttribute("class", `arrow ${cls}`);
      netArc.update(O.x, top, 46, res.sense === "cw" ? 140 : 40, res.sense === "none" ? 0 : res.sense === "cw" ? -100 : 100);
      netLabel.setAttribute("class", `label small ${cls}`);
      netLabel.update(O.x, top - 64, `${tag("Σvec(M)", U.q(res.absNet, "torque", 0))} ${res.sense === "ccw" ? "↺ (+)" : res.sense === "cw" ? "↻ (−)" : ""}`);
    }
    if (!showNet) { toggle(netArc, false); toggle(netLabel, false); } else toggle(netLabel, true);
    const msg = res.sense === "none" ? `${L.balanced} ✓` : res.sense === "ccw" ? `${ui.anticlockwise} ↺` : `${ui.clockwise} ↻`;
    status.setAttribute("class", `label ${res.sense === "none" ? "c-success" : res.sense === "ccw" ? "c-ccw" : "c-cw"}`);
    status.update(O.x, 40, msg);
  }

  // Fixed rows first (totals, verdict), then one row per block: the only
  // part whose height varies is at the very end.
  function renderPanel(res) {
    const named = res.moments.map((m) => ({ ...m, n: blocks.find((b) => b.id === m.id).n })).sort((a, b) => a.n - b.n);
    const span = (cls, text) => `<span class="${cls}">${text}</span>`;
    const total = (sense) => {
      const mine = named.filter((m) => m.sense === sense);
      const value = U.n(sense === "ccw" ? res.ccw : res.cw, "torque", 0);
      if (mine.length < 2) return `<span class="result">${value}`;
      const names = mine.map((m) => span(colorOf("moment", m.n), `M${sub(m.n)}`)).join(" + ");
      const values = mine.map((m) => span(`num ${colorOf("moment", m.n)}`, U.n(Math.abs(m.M), "torque", 0))).join(" + ");
      return `${names} = ${values} <span class="result">= ${value}`;
    };
    const verdict = res.sense === "none"
      ? `<span class="c-success">${L.balanced} ✓</span>`
      : `<span class="${res.sense === "ccw" ? "c-ccw" : "c-cw"}">${L.tips} ${res.sense === "ccw" ? ui.anticlockwise.toLowerCase() + " ↺" : ui.clockwise.toLowerCase() + " ↻"}</span>`;
    const max = Math.max(res.ccw, res.cw, 1);
    const blockRow = (m) => {
      const i = sub(m.n);
      const cW = colorOf("force", m.n), cD = colorOf("distance", m.n);
      // by type: a moment takes the colour of its direction; by pair: the colour of its block
      const cM = colorMode === "group" ? colorOf("moment", m.n) : m.sense === "ccw" ? "c-ccw" : m.sense === "cw" ? "c-cw" : "c-muted";
      const sym = m.sense === "ccw" ? "↺" : m.sense === "cw" ? "↻" : "";
      return `<span class="formula-row">
        ${span(cM, `M${i}`)} = ${span(cW, `W${i}`)} · ${span(cD, `d${i}`)}
        = ${span(`num ${cW}`, U.n(m.w, "force", 0))} · ${span(`num ${cD}`, U.n(Math.abs(m.x), "length", 1))}
        <span class="result">= ${span(`num ${cM}`, U.n(Math.abs(m.M), "torque", 0))} <span class="unit">${U.u("torque")}</span> ${span(cM, sym)}</span>
      </span>`;
    };
    if (assumedView()) return renderSigned(res, named, span, verdict);
    layout.formulas.innerHTML = `
      <div class="formula">
        <span class="formula-row"><span class="c-ccw">M↺</span> = ${total("ccw")} <span class="unit">${U.u("torque")}</span></span></span>
        ${meter(res.ccw, max, "c-ccw")}
        <span class="formula-row"><span class="c-cw">M↻</span> = ${total("cw")} <span class="unit">${U.u("torque")}</span></span></span>
        ${meter(res.cw, max, "c-cw")}
      </div>
      <p class="formula-note verdict">${verdict}</p>
      <div class="formula formula-small">
        ${named.length ? named.map(blockRow).join("") : `<span class="formula-note">${L.empty}</span>`}
      </div>`;
  }

  // "axes" mode, assumed direction ↺ +: each moment gets its sign from its real sense
  // (+ if it turns ↺), and the unknown total ΣM comes out positive or negative.
  function renderSigned(res, named, span, verdict) {
    const sgn = (m) => (m.sense === "cw" ? "−" : "+");
    const row = (m) => {
      const i = sub(m.n);
      const cW = colorOf("force", m.n), cD = colorOf("distance", m.n), cM = colorOf("moment", m.n);
      return `<span class="formula-row">
        ${span(cM, `M${i}`)} = ${sgn(m)}${span(cW, `W${i}`)} · ${span(cD, `d${i}`)}
        = ${sgn(m)}${span(`num ${cW}`, U.n(m.w, "force", 0))} · ${span(`num ${cD}`, U.n(Math.abs(m.x), "length", 1))}
        <span class="result">= ${span(`num ${cM}`, signed(m.M, U.n(m.M, "torque", 0)))} <span class="unit">${U.u("torque")}</span></span>
      </span>`;
    };
    const names = named.map((m) => span(colorOf("moment", m.n), `M${sub(m.n)}`)).join(" + ");
    const values = named.map((m) => span(`num ${colorOf("moment", m.n)}`, paren(m.M, U.n(m.M, "torque", 0)))).join(" + ");
    const total = signed(res.net, U.n(res.net, "torque", 0));
    layout.formulas.innerHTML = `
      <div class="formula">
        <span class="formula-row"><span class="c-moment">ΣM</span> = ${named.length ? `${names} = ${values} ` : ""}<span class="result">${named.length ? "= " : ""}${span("num c-moment", total)} <span class="unit">${U.u("torque")}</span></span></span>
      </div>
      <p class="formula-note">${ui.assumedNote} <span class="c-moment">↺ +</span></p>
      <p class="formula-note verdict">${verdict}</p>
      <div class="formula formula-small">
        ${named.length ? named.map(row).join("") : `<span class="formula-note">${L.empty}</span>`}
      </div>`;
  }

  function meter(v, max, cls) {
    return `<div class="meter-track ${cls}"><div class="meter-fill" style="width:${(v / max) * 100}%"></div></div>`;
  }

  function toggle(node, on) { node.style.display = on ? "" : "none"; }

  lesson.go(lesson.index);
  requestAnimationFrame(frame);
  return { svg };
}
