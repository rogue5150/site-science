// Scene 1 — internal forces in an isostatic beam: cut the beam at x, keep one part,
// and replace the removed part by its action on the cut face: N, V, M.
// Loads: up to 4 point forces, 4 point couples and 2 uniform loads; supports can be moved.

import { el, arrow, arcArrow, label, autoScaleLabels } from "../../lib/svg.js";
import { segmented, sliderHTML, labelsChoice, labelsName, definitionsBox, listValue, listEntry } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { makeTag } from "../../lib/labels.js";
import { signed } from "../../lib/signs.js";
import { createLesson } from "../../lib/lesson.js";
import { beamState, partLoads, unknownSigns, internalForces, defaultItems, ITEM_IDS } from "../../shared/efforts/physics.js";

const W = 900, H = 660;
let L = 8;                             // beam length [m] (adjustable; set from the state in update())
const X0 = 120, X1 = 780;
let PX = (X1 - X0) / L;
const BY = 200, T = 24;                // beam axis (y) and thickness
const AXIS_Y = BY + 110;               // the x axis under the beam (point names above it, numbers below)
const GAP = 10;                        // visual gap at the cut
const ROW = (i) => BY + T / 2 + 66 + 22 * i;   // label rows of the dimensions, under the beam
const PLOT = { top: 405, gap: 30 };
const PLOT_KINDS = { N: { cls: "c-normal", dim: "force" }, V: { cls: "c-shear", dim: "force" }, M: { cls: "c-bending", dim: "torque" } };
const X = (m) => X0 + m * PX;
const rad = (d) => (d * Math.PI) / 180;

// Sliders of the supports and of the cut
const SLIDERS = {
  L:  { min: 2, max: 12, step: 0.5 },
  xA: { min: 0, max: 4, step: 0.25 },
  xB: { min: 0, max: 4, step: 0.25 },
  x:  { min: 0.05, max: 3.95, step: 0.05 },
};
// The three parameter rows of the selected load, per kind (null = row unused, kept for a fixed height)
const PARAMS = {
  F: [
    { k: "F", min: 0, max: 10000, step: 100, dim: "force", dec: 0 },        // magnitude; direction chosen by icon
    { k: "a", min: 0, max: 4, step: 0.25, dim: "length", dec: 2 },
    { k: "phi", min: 0, max: 180, step: 5, dim: "angle", dec: 0 },
  ],
  C: [
    { k: "C", min: 0, max: 10000, step: 100, dim: "torque", dec: 0 },
    { k: "b", min: 0, max: 4, step: 0.25, dim: "length", dec: 2 },
    null,
  ],
  q: [
    { k: "q", min: 0, max: 5000, step: 50, dim: "lineload", dec: 0 },
    { k: "c", min: 0, max: 3.75, step: 0.25, dim: "length", dec: 2 },
    { k: "d", min: 0.25, max: 4, step: 0.25, dim: "length", dec: 2 },
  ],
};
const SYM = { F: "F", a: "a", phi: "φ", C: "C", b: "b", q: "q", c: "c", d: "d" };
// positions of the default loads are given for a 4 [m] beam: scaled to the default 8 [m]
const POS = ["a", "b", "c", "d"];
const scaleItems = (items, k) => {
  for (const it of Object.values(items)) for (const p of POS) if (it[p] !== undefined) it[p] = Math.round((it[p] * k) / 0.25) * 0.25;
  return items;
};
const DEFAULTS = () => ({ L: 8, support: "simple", xA: 0, xB: 8, xF: 0, x: 2, side: "left", sel: "F1", items: scaleItems(defaultItems(), 2) });

export function createBeamScene({ layout, scene, rich, names, num, units: U, ui, params, startStep, onStep }) {
  const Lb = scene.labels;
  const state = DEFAULTS();
  let direction = "assumed";             // the unknowns N, V, M: assumed (positive convention) or real direction
  // labels: names, values or both, chosen separately for the loads (with the geometry), the reactions
  // and the internal forces at the cut
  const LABEL_GROUPS = ["loads", "reactions", "cut"];
  const labelMode = Object.fromEntries(LABEL_GROUPS.map((g) => [g, params?.get("labels") || "names"]));
  const tags = Object.fromEntries(LABEL_GROUPS.map((g) => [g, makeTag(labelMode[g])]));
  const tag = (n, v) => tags.loads(n, v), tagR = (n, v) => tags.reactions(n, v), tagC = (n, v) => tags.cut(n, v);
  // the diagrams, in their display order: shown or not, and the height of each [px of the drawing]
  const plots = [{ key: "N", on: true, h: 66 }, { key: "V", on: true, h: 66 }, { key: "M", on: true, h: 66 }];
  let showUnknowns = true;
  let sizeMode = "fixed";                 // arrows of N, V, M: fixed length or proportional to their value
  const visible = { L: false, xA: true, xB: true, x: true };   // L not drawn unless its box is ticked
  const vis = Object.fromEntries(Object.values(ITEM_IDS).flat().map((id) => [id, { F: true, a: true, phi: false, C: true, b: true, q: true, c: true, d: true, Q: false }]));
  const kindOf = (id) => id[0];
  const numOf = (id) => id.slice(1);

  /* ---------- SVG ---------- */
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg);
  const gridG = el("g", { class: "bm-grid" }, svg);          // the scale grid, behind everything
  const removedG = el("g", { class: "ghost" }, svg);
  const studiedG = el("g", {}, svg);
  const dimsG = el("g", {}, svg);
  const sectionG = el("g", {}, svg);
  const plotsG = el("g", {}, svg);
  const actionLabel = label(svg, "small c-muted");

  /* ---------- controls ---------- */
  const supportCtl = segmented({
    label: Lb.support,
    options: [{ value: "simple", text: Lb.supportSimple }, { value: "cantilever", text: Lb.supportCantilever }],
    value: state.support,
    onChange: (v) => { state.support = v; update(); },
  });
  const sideCtl = segmented({
    label: Lb.side,
    options: [{ value: "left", text: Lb.sideLeft }, { value: "right", text: Lb.sideRight }],
    value: state.side,
    onChange: (v) => { state.side = v; update(); },
  });
  const sliderBox = (keys) => {
    const d = document.createElement("div");
    d.innerHTML = keys.map((k) => slider(k, Lb.sliders[k], SLIDERS[k], ui.showOnDrawing)).join("");
    return d;
  };
  const supportSliders = sliderBox(["L", "xA", "xB"]), cutSlider = sliderBox(["x"]);
  // the load editor (opened under its line in the list of loads): direction, then its three parameters
  // direction of the load being edited: two buttons showing the real orientation
  const dirRow = document.createElement("div");
  dirRow.className = "control-row";
  dirRow.innerHTML = `<div class="control-label"><span>${Lb.orientation}</span></div>
    <div class="segmented bm-dir" role="group" aria-label="${Lb.orientation}">
      <button type="button" data-dir="pos"></button><button type="button" data-dir="neg"></button>
    </div>`;
  dirRow.querySelectorAll("[data-dir]").forEach((b) => b.addEventListener("click", () => {
    const it = state.items[state.sel], k = { F: "F", C: "C", q: "q" }[kindOf(state.sel)];
    it.neg = b.dataset.dir === "neg";
    it[k] = (it.neg ? -1 : 1) * Math.abs(it[k]);
    update();
  }));
  // icons: an arrow at the force's real angle, ↺ / ↻ for a couple, a row of arrows for a distributed load
  const arrowIcon = (dx, dy) => {
    const c = 11, a = [c - dx * 8, c - dy * 8], t = [c + dx * 8, c + dy * 8], n = [-dy, dx];
    const h = [t[0] - dx * 6 + n[0] * 4, t[1] - dy * 6 + n[1] * 4], h2 = [t[0] - dx * 6 - n[0] * 4, t[1] - dy * 6 - n[1] * 4];
    return `<svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true"><line x1="${a[0]}" y1="${a[1]}" x2="${t[0] - dx * 3}" y2="${t[1] - dy * 3}" stroke="currentColor" stroke-width="2"/><polygon points="${t} ${h} ${h2}" fill="currentColor"/></svg>`;
  };
  const rowIcon = (up) => `<svg viewBox="0 0 30 22" width="30" height="22" aria-hidden="true">${[5, 15, 25].map((x) => `<line x1="${x}" y1="${up ? 19 : 3}" x2="${x}" y2="${up ? 8 : 14}" stroke="currentColor" stroke-width="1.6"/><polygon points="${x},${up ? 3 : 19} ${x - 3.5},${up ? 9 : 13} ${x + 3.5},${up ? 9 : 13}" fill="currentColor"/>`).join("")}<line x1="2" y1="${up ? 19 : 3}" x2="28" y2="${up ? 19 : 3}" stroke="currentColor" stroke-width="1.6"/></svg>`;
  function syncDirection() {
    const kind = kindOf(state.sel), it = state.items[state.sel], neg = isNeg(it, kind === "q" ? "q" : kind);
    const [pos, negB] = dirRow.querySelectorAll("[data-dir]");
    if (kind === "F") {
      const ux = Math.cos(rad(it.phi)), uy = Math.sin(rad(it.phi));
      pos.innerHTML = arrowIcon(ux, uy); negB.innerHTML = arrowIcon(-ux, -uy);
    } else if (kind === "C") { pos.textContent = "↺"; negB.textContent = "↻"; }
    else { pos.innerHTML = rowIcon(false); negB.innerHTML = rowIcon(true); }
    pos.setAttribute("aria-label", Lb.dirNames[kind][0]); negB.setAttribute("aria-label", Lb.dirNames[kind][1]);
    pos.setAttribute("aria-pressed", !neg); negB.setAttribute("aria-pressed", neg);
  }
  const paramBox = document.createElement("div");
  paramBox.innerHTML = [0, 1, 2].map((i) => slider(`p${i}`, "", { min: 0, max: 1, step: 1 }, ui.showOnDrawing)).join("")
    // a distributed load only: its resultant Q_C = q_BD · |BD| at its middle C, shown on demand (row kept for other loads: no layout shift)
    + `<div class="control bm-Q"><label class="control-name"><input type="checkbox" id="bm-Q-show" aria-label="${ui.showOnDrawing}"><span>${Lb.resultant}</span></label><output id="bm-Q-out"></output></div>`;
  // the cut can be turned off: only "the question" is left (beam, supports, loads, reactions)
  let cutOn = true;
  const cutCtl = segmented({
    label: Lb.cutShow,
    options: [{ value: "on", text: Lb.cutOn }, { value: "off", text: Lb.cutOff }],
    value: "on",
    onChange: (v) => { cutOn = v === "on"; update(); },
  });
  // the loads as a list: one line per load acting on the beam (name, direction, value, position);
  // tapping a line opens its editor under it, × removes the load, "+ Force / + Couple / + Distributed" adds one
  let editorOpen = true;
  const editor = document.createElement("div");
  editor.className = "bm-editor";
  editor.append(dirRow, paramBox);
  const loadBox = document.createElement("div");
  loadBox.className = "bm-loads";
  const listEl = document.createElement("div"), addRow = document.createElement("div");
  listEl.className = "bm-list";
  addRow.className = "bm-add";
  addRow.innerHTML = ["F", "C", "q"].map((k) => `<button type="button" data-add="${k}">+ ${Lb.addLoad[k]}</button>`).join("");
  loadBox.append(listEl, addRow);
  const active = () => Object.values(ITEM_IDS).flat().filter((id) => state.items[id].on);
  listEl.addEventListener("click", (e) => {
    const del = e.target.closest("[data-del]"), pick = e.target.closest("[data-pick]");
    if (del) {
      const id = del.dataset.del;
      state.items[id].on = false;
      if (state.sel === id) state.sel = active()[0] || id;
    } else if (pick) {
      const id = pick.dataset.pick;
      if (state.sel === id) editorOpen = !editorOpen;
      else { state.sel = id; editorOpen = true; }
    } else return;
    update();
  });
  addRow.addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (!b) return;
    const id = ITEM_IDS[b.dataset.add].find((i) => !state.items[i].on);
    if (!id) return;
    state.items[id].on = true;
    state.sel = id;
    editorOpen = true;
    update();
  });
  // one line: name, direction icon, value, position (names of the points)
  const lineText = (id) => {
    const it = state.items[id], kind = kindOf(id), n = ln(id);
    const pos = (x) => `x_${nm.at(x)} = ${U.q(x, "length", 2)}`;
    if (kind === "F") {
      const sg = it.F < 0 ? -1 : 1;
      return { icon: arrowIcon(sg * Math.cos(rad(it.phi)), sg * Math.sin(rad(it.phi))), name: `F_${n}`, cls: "c-force", val: `${U.q(Math.abs(it.F), "force", 0)} ; ${pos(it.a)}` };
    }
    if (kind === "C") return { icon: `<span class="bm-turn">${it.C >= 0 ? "↺" : "↻"}</span>`, name: `C_${n}`, cls: "c-force", val: `${U.q(Math.abs(it.C), "torque", 0)} ; ${pos(it.b)}` };
    return { icon: rowIcon(it.q < 0), name: `q_${n}`, cls: "c-force", val: `${U.q(Math.abs(it.q), "lineload", 0)} ; |${n}| = ${U.q(it.d - it.c, "length", 2)}` };
  };
  let listKey = "";
  function syncList() {
    const ids = active(), key = `${ids.join()}|${state.sel}|${editorOpen}`;
    if (key !== listKey) {
      // rebuilt only when a load is added, removed or picked (never while a slider is dragged)
      listKey = key;
      listEl.replaceChildren();
      for (const id of ids) {
        const line = document.createElement("div");
        line.className = "bm-item";
        line.dataset.id = id;
        line.innerHTML = `<button type="button" class="bm-pick" data-pick="${id}"><span class="bm-name"></span><span class="bm-icon"></span><span class="bm-val"></span></button><button type="button" class="bm-del" data-del="${id}" aria-label="${Lb.removeLoad}">×</button>`;
        listEl.append(line);
        if (id === state.sel && editorOpen) { line.classList.add("is-open"); listEl.append(editor); }
      }
      if (!ids.length) listEl.innerHTML = `<p class="bm-empty">${Lb.noLoads}</p>`;
    }
    for (const line of listEl.querySelectorAll(".bm-item")) {
      const t = lineText(line.dataset.id);
      const nameEl = line.querySelector(".bm-name");
      nameEl.className = `bm-name ${t.cls}`;
      nameEl.innerHTML = names(t.name);
      line.querySelector(".bm-icon").innerHTML = t.icon;
      line.querySelector(".bm-val").innerHTML = names(t.val);
    }
    for (const b of addRow.querySelectorAll("[data-add]")) b.disabled = ITEM_IDS[b.dataset.add].every((i) => state.items[i].on);
  }
  // three groups that fold (open at first), to save room on a phone
  const group = (title, ...els) => {
    const d = document.createElement("details");
    d.className = "bm-group";
    d.open = true;
    d.innerHTML = `<summary>${title}</summary>`;
    d.append(...els);
    return d;
  };
  layout.controls.append(
    group(Lb.groups.supports, supportCtl.el, supportSliders),
    group(Lb.groups.cut, cutCtl.el, sideCtl.el, cutSlider),
    group(Lb.groups.loads, loadBox),
  );

  // the editor may be out of the page (no load open): look in it too
  const q$ = (sel) => layout.controls.querySelector(sel) || editor.querySelector(sel);
  q$("#bm-L-show").checked = visible.L;
  for (const k of Object.keys(SLIDERS)) {
    q$(`#bm-${k}`).addEventListener("input", (e) => { setSupportOrCut(k, +e.target.value); update(); });
    q$(`#bm-${k}-show`).addEventListener("change", (e) => { visible[k] = e.target.checked; update(); });
  }
  for (const i of [0, 1, 2]) {
    q$(`#bm-p${i}`).addEventListener("input", (e) => { setParam(PARAMS[kindOf(state.sel)][i].k, +e.target.value); update(); });
    q$(`#bm-p${i}-show`).addEventListener("change", (e) => { vis[state.sel][PARAMS[kindOf(state.sel)][i].k] = e.target.checked; update(); });
  }
  q$("#bm-Q-show").addEventListener("change", (e) => { vis[state.sel].Q = e.target.checked; update(); });

  // supports at least 0.5 [m] apart (otherwise the beam is not held); the fixed end is at one end only
  function setSupportOrCut(k, v) {
    if (k === "L") {
      // a new length: every position keeps its place relative to the beam (scaled, on a 0.25 [m] grid)
      const f = v / state.L, snap = (x, st = 0.25) => Math.round((x * f) / st) * st;
      state.L = v;
      state.xA = Math.min(v, snap(state.xA)); state.xB = Math.min(v, snap(state.xB)); state.xF = state.xF > 0 ? v : 0;
      if (Math.abs(state.xB - state.xA) < 0.5) state.xB = state.xA + 0.5 <= v ? state.xA + 0.5 : state.xA - 0.5;
      state.x = Math.min(v - 0.05, Math.max(0.05, snap(state.x, 0.05)));
      scaleItems(state.items, f);
      for (const it of Object.values(state.items)) if (it.c !== undefined) { it.d = Math.min(it.d, v); it.c = Math.min(it.c, it.d - 0.25); }
      return;
    }
    if (k === "xA" && state.support === "cantilever") { state.xF = v < L / 2 ? 0 : L; return; }
    state[k] = v;
    if (k === "x") return;
    const other = k === "xA" ? "xB" : "xA";
    if (Math.abs(state[other] - v) < 0.5) state[other] = v + 0.5 <= L ? v + 0.5 : v - 0.5;
  }
  // a uniform load keeps c < d: moving one end pushes the other
  // the loads are stored signed (F < 0: opposite direction, C < 0: ↻, q < 0: upward); the slider gives
  // the magnitude, the direction icons the sign (kept in it.neg, so it survives a zero magnitude)
  const isNeg = (it, k) => (it.neg !== undefined ? it.neg : it[k] < 0);
  function setParam(k, v) {
    const it = state.items[state.sel];
    it[k] = (k === "F" || k === "C" || k === "q") && isNeg(it, k) ? -v : v;
    if (k === "c" && it.d < v + 0.25) it.d = v + 0.25;
    if (k === "d" && it.c > v - 0.25) it.c = v - 0.25;
  }

  const directionCtl = segmented({
    label: ui.direction,
    options: [{ value: "assumed", text: ui.directionAssumed }, { value: "real", text: ui.directionReal }],
    value: direction,
    onChange: (v) => { direction = v; update(); },
    note: `<label class="unknown-check"><input type="checkbox" id="bm-NVM-show" checked aria-label="${ui.showOnDrawing}"><span>${names(Lb.unknownsList)}</span></label>`,
  });
  const sizeCtl = segmented({
    label: Lb.size,
    options: [{ value: "fixed", text: Lb.sizeFixed }, { value: "value", text: Lb.sizeValue }],
    value: sizeMode,
    onChange: (v) => { sizeMode = v; update(); },
  });
  const labelsBox = document.createElement("div");
  labelsBox.className = "bm-labels";
  labelsBox.innerHTML = `<div class="bm-plots-title">${ui.labels}</div>`;
  for (const g of LABEL_GROUPS) {
    labelsBox.append(labelsChoice(ui, {
      label: Lb.labelGroups[g],
      value: labelMode[g],
      onChange: (v) => { labelMode[g] = v; tags[g] = makeTag(v); update(); },
    }).el);
  }
  // diagrams: one row each (shown or not, move up / down, height)
  const plotsBox = document.createElement("div");
  plotsBox.className = "bm-plots";
  // scale grid: vertical lines through the beam and all diagrams (step Δx), horizontal lines in each
  // diagram (its own step); each kind shown or not. Steps are chosen among round values.
  const STEPS = {
    x: [0.1, 0.25, 0.5, 1, 2],
    force: [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000],
    torque: [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000],
  };
  const grid = { v: true, x: 3, N: 5, V: 5, M: 5 };                 // steps: indices in STEPS
  // horizontal lines (with a graduated vertical axis) of each diagram: independent of its curve, so a blank
  // graduated frame can be printed for students to fill in
  const gridH = { N: true, V: true, M: true };
  const gridDim = { x: "length", N: "force", V: "force", M: "torque" };
  const gridList = (k) => STEPS[k === "x" ? "x" : gridDim[k]];
  const gridStep = (k) => listValue(gridList(k), grid[k]);   // a typed step may lie between two round ones (rule 31)
  // a fixed maximum scale per diagram (unticked = automatic, as before): to compare the effect of a
  // parameter, the scale must not change while it moves
  const SCALES = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  const scaleFix = { N: true, V: true, M: true }, scaleIdx = { N: 4, V: 4, M: 4 };
  const scaleMax = (k) => listValue(SCALES, scaleIdx[k]);
  const gridBox = document.createElement("div");
  gridBox.className = "bm-plots bm-grid-box";
  // the graduation and max-scale sliders of each diagram: the shared slider (lib/controls.js), found by their row's data-g / data-s
  const gridRow = (k, check) => sliderHTML({ text: Lb.gridLabels[k], min: 0, max: gridList(k).length - 1, step: 1, value: grid[k], data: { g: k },
    show: check ? ui.showOnDrawing : null, checkData: { gcheck: check }, checked: check === "v" ? grid.v : gridH[check] });
  const scaleRow = (k) => sliderHTML({ text: Lb.scaleLabel, label: `${Lb.scaleLabel} ${k}`, min: 0, max: SCALES.length - 1, step: 1, value: scaleIdx[k],
    data: { s: k }, show: Lb.scaleFixed, checkData: { scheck: k }, checked: scaleFix[k] });
  gridBox.innerHTML = `<div class="bm-plots-title">${Lb.grid}</div><div class="bm-grid-v"><div class="bm-grid-sub">${Lb.gridV}</div>${gridRow("x", "v")}</div><div class="bm-grid-h"><div class="bm-grid-sub">${Lb.gridH}</div>${["N", "V", "M"].map((k) => gridRow(k, k)).join("")}${["N", "V", "M"].map(scaleRow).join("")}</div>`;
  gridBox.querySelectorAll("[data-gcheck]").forEach((c) => c.addEventListener("change", (e) => {
    const k = c.dataset.gcheck;
    if (k === "v") grid.v = e.target.checked; else { gridH[k] = e.target.checked; resizePlots(); }
    update();
  }));
  gridBox.querySelectorAll("[data-scheck]").forEach((c) => c.addEventListener("change", (e) => { scaleFix[c.dataset.scheck] = e.target.checked; update(); }));
  // typed values (rule 31): any graduation or scale, in the displayed unit, not only the round values of the slider
  const shownIn = (dim) => ({ shown: (v) => U.v(v, dim), unshown: (n) => n / U.v(1, dim) });
  gridBox.querySelectorAll("[data-g]").forEach((row) => listEntry(row.querySelector("input[type=range]"), gridList(row.dataset.g), shownIn(gridDim[row.dataset.g])));
  gridBox.querySelectorAll("[data-s]").forEach((row) => listEntry(row.querySelector("input[type=range]"), SCALES, shownIn(gridDim[row.dataset.s])));
  gridBox.querySelectorAll("[data-s]").forEach((row) => row.querySelector("input[type=range]").addEventListener("input", (e) => { scaleIdx[row.dataset.s] = +e.target.value; update(); }));
  gridBox.querySelectorAll("[data-g]").forEach((row) => row.querySelector("input[type=range]").addEventListener("input", (e) => { grid[row.dataset.g] = +e.target.value; update(); }));
  layout.presentation.append(directionCtl.el, sizeCtl.el, labelsBox, plotsBox);
  layout.onDisplay(() => update());   // the common display settings (text, formulas, lines, width) redraw the scene
  // the rows of the scale grid (with their listeners), moved into the columns of the Diagrams block
  const gridEl = (sel) => gridBox.querySelector(sel);
  const gridRows = { x: gridEl('[data-g="x"]') };
  for (const k of ["N", "V", "M"]) gridRows[k] = [gridEl(`[data-g="${k}"]`), gridEl(`[data-s="${k}"]`)];
  // a diagram row is drawn when its box is ticked OR its horizontal lines are on: a diagram unticked with
  // its lines on is a blank graduated frame to print (students draw it in); both off = no room taken.
  // "curves" off empties every frame at once
  const rowShown = (p) => p.on || gridH[p.key];
  let curvesOn = true;
  // values at the key points of the diagrams; jumps drawn as the force or couple that makes them
  let valuesOn = false, jumpsOn = false;
  function buildPlotRows() {
    // one column per diagram (in the diagrams' order): show + order, height, graduation, max scale;
    // a first column for the x axis (graduation Δx)
    plotsBox.innerHTML = `<div class="bm-plots-title">${Lb.diagrams}</div><div class="bm-plot-opts"><label class="bm-curves"><input type="checkbox" id="bm-curves" ${curvesOn ? "checked" : ""}> <span>${Lb.curves}</span></label><label class="bm-curves"><input type="checkbox" id="bm-values" ${valuesOn ? "checked" : ""}> <span>${Lb.plotValues}</span></label><label class="bm-curves"><input type="checkbox" id="bm-jumps" ${jumpsOn ? "checked" : ""}> <span>${Lb.plotJumps}</span></label></div>
      <div class="bm-cols"><div class="bm-col" data-col="x"><div class="bm-col-head">${Lb.axisX}</div></div>` + plots.map((p, i) => `<div class="bm-col" data-col="${p.key}">
        <div class="bm-col-head" data-k="${p.key}">
          <label class="control-name"><input type="checkbox" ${p.on ? "checked" : ""} aria-label="${ui.showOnDrawing}"><span>${p.key}(x)</span></label>
          <span class="bm-order">
            <button type="button" class="btn" data-move="-1" ${i === 0 ? "disabled" : ""} aria-label="${Lb.moveUp}">↑</button>
            <button type="button" class="btn" data-move="1" ${i === plots.length - 1 ? "disabled" : ""} aria-label="${Lb.moveDown}">↓</button>
          </span>
        </div>
        ${sliderHTML({ text: Lb.plotHeightShort, label: `${Lb.plotHeight} ${p.key}(x)`, min: 30, max: 240, step: 10, factor: 1, value: p.h, data: { h: p.key } })}
      </div>`).join("") + `</div>`;
    plotsBox.querySelector('[data-col="x"]').append(gridRows.x);
    for (const p of plots) plotsBox.querySelector(`[data-col="${p.key}"]`).append(...gridRows[p.key]);
    plotsBox.querySelector("#bm-curves").addEventListener("change", (e) => { curvesOn = e.target.checked; update(); });
    plotsBox.querySelector("#bm-values").addEventListener("change", (e) => { valuesOn = e.target.checked; update(); });
    plotsBox.querySelector("#bm-jumps").addEventListener("change", (e) => { jumpsOn = e.target.checked; update(); });
    plotsBox.querySelectorAll(".bm-col-head[data-k]").forEach((row) => {
      const p = plots.find((q) => q.key === row.dataset.k);
      row.querySelector("input[type=checkbox]").addEventListener("change", (e) => { p.on = e.target.checked; resizePlots(); update(); });
      plotsBox.querySelector(`[data-h="${p.key}"] input[type=range]`).addEventListener("input", (e) => { p.h = +e.target.value; resizePlots(); update(); });
      row.querySelectorAll("[data-move]").forEach((b) => b.addEventListener("click", () => {
        const i = plots.indexOf(p), j = i + +b.dataset.move;
        [plots[i], plots[j]] = [plots[j], plots[i]];
        buildPlotRows(); update();
      }));
    });
  }
  buildPlotRows();
  layout.presentation.querySelector("#bm-NVM-show").addEventListener("change", (e) => { showUnknowns = e.target.checked; update(); });
  const zoom = makeZoomable(svg, { stage: layout.stage, labels: ui, extra: [{ text: Lb.autoFit, title: Lb.autoFitTitle, onClick: () => autoFit() }] });
  // "Auto": every diagram fully visible without opening the display box (above all on a phone):
  // diagrams as tall as the screen allows, the max scales fitted to the curve, a graduation of about 2 to 4 lines each side
  // the largest |N|, |V|, |M| along the beam
  function peaks() {
    const s = beamState({ ...state, L: state.L });
    const peak = { N: 1, V: 1, M: 1 };
    for (let i = 0; i <= 400; i++) {
      const f = internalForces(s.loads, (state.L * i) / 400, "left");
      for (const k of ["N", "V", "M"]) peak[k] = Math.max(peak[k], Math.abs(f[k]));
    }
    return peak;
  }
  // the fixed scales (ticked by default) start at the smallest round value that holds the whole curve of the
  // exercise: nothing is cut at first, and the scale then stays put while the student moves a parameter
  function fitScales(peak = peaks()) {
    for (const k of ["N", "V", "M"]) {
      const i = SCALES.findIndex((v) => v >= peak[k] - 1e-9);
      scaleIdx[k] = i < 0 ? SCALES.length - 1 : i;
      const r = gridBox.querySelector(`[data-s="${k}"] input[type=range]`);
      if (r) { r.value = scaleIdx[k]; r.dataset.default = scaleIdx[k]; }   // double click: back to this fit
    }
  }
  function autoFit() {
    const peak = peaks();
    // a diagram that is zero everywhere stays small; the others share the height of the screen
    const shown = plots.filter(rowShown), flat = (p) => peak[p.key] <= 1, SMALL = 60;
    const tall = shown.filter((p) => !flat(p));
    if (shown.length) {
      const dispW = svg.getBoundingClientRect().width || W;
      const avail = Math.max(300, window.innerHeight * 0.85) * (W / dispW);   // screen height, in drawing units
      const h = (avail - PLOT.top - shown.length * PLOT.gap - 24 - (shown.length - tall.length) * SMALL) / Math.max(1, tall.length);
      for (const p of shown) p.h = flat(p) ? SMALL : Math.min(240, Math.max(SMALL, Math.round(h / 10) * 10));
    }
    for (const k of ["N", "V", "M"]) {
      const list = gridList(k);
      const i = list.findIndex((d) => Math.ceil(peak[k] / d - 1e-9) <= 4);
      grid[k] = i < 0 ? list.length - 1 : i;
    }
    const ix = STEPS.x.findIndex((d) => state.L / d <= 12);
    grid.x = ix < 0 ? STEPS.x.length - 1 : ix;
    // the controls show the new settings
    for (const p of plots) { const r = plotsBox.querySelector(`[data-h="${p.key}"] input[type=range]`); if (r) r.value = p.h; }
    for (const k of ["x", "N", "V", "M"]) { const r = plotsBox.querySelector(`[data-g="${k}"] input[type=range]`); if (r) r.value = grid[k]; }
    fitScales(peak);   // the ticks stay as the student set them; the fixed scales fit the curve again
    resizePlots();
    update();
  }
  // taller diagrams make the drawing taller (and the view goes back to "fit")
  function resizePlots() {
    const shown = plots.filter(rowShown);
    const h = PLOT.top + shown.reduce((t, p) => t + p.h + PLOT.gap, 0) + 24;
    svg.setAttribute("viewBox", `0 0 ${W} ${h}`);
    zoom.resize(W, h);
  }

  // Definitions (every symbol defined before it is used), then the calculation
  const defs = definitionsBox(ui, Object.values(Lb.defs), rich);
  const calc = document.createElement("div");
  layout.formulas.append(defs, calc);

  const lesson = createLesson({
    note: layout.note,
    container: layout.instructions,
    steps: scene.steps,
    rich, ui,
    start: startStep,
    onEnter: (step, i) => { onStep?.(i); enter(step); },
  });

  function enter(step) {
    const { items = {}, ...rest } = step.setup || {};
    Object.assign(state, DEFAULTS(), rest);
    for (const [id, v] of Object.entries(items)) Object.assign(state.items[id], v);
    fitScales();
    update();
  }

  /* ---------- state → controls ---------- */
  function syncControls() {
    supportCtl.set(state.support);
    sideCtl.set(state.side);
    const cant = state.support === "cantilever";
    const xa = q$("#bm-xA");
    q$("#bm-L").value = state.L;
    // double click / double tap on a slider: back to these defaults (see lib/applet.js)
    Object.assign(q$("#bm-L").dataset, { default: 8 });
    Object.assign(q$("#bm-xA").dataset, { default: 0 });
    Object.assign(q$("#bm-xB").dataset, { default: L });
    Object.assign(q$("#bm-x").dataset, { default: Math.round((L / 4) / 0.05) * 0.05 });
    q$("#bm-L-out").innerHTML = names(`L = ${U.q(state.L, "length", 2)}`);
    q$("#bm-xB").max = L;
    q$("#bm-x").max = L - 0.05;
    xa.max = L;
    xa.step = cant ? L : SLIDERS.xA.step;
    xa.value = cant ? state.xF : state.xA;
    q$("#bm-xA-out").innerHTML = names(`x_${nm.P} = ${U.q(cant ? state.xF : state.xA, "length", 2)}`);
    q$("#bm-xA").closest(".control").querySelector(".control-name span").textContent = cant ? Lb.sliders.xF : Lb.sliders.xA;
    q$("#bm-xB").value = state.xB;
    q$("#bm-xB-out").innerHTML = names(`x_${nm.R} = ${U.q(state.xB, "length", 2)}`);
    q$("#bm-xB").closest(".control").style.visibility = cant ? "hidden" : "";
    q$("#bm-x").value = state.x;
    q$("#bm-x-out").innerHTML = names(`x = ${U.q(state.x, "length", 2)}`);
    // load editor
    const kind = kindOf(state.sel), it = state.items[state.sel];
    syncList();
    syncDirection();
    PARAMS[kind].forEach((spec, i) => {
      const row = q$(`#bm-p${i}`).closest(".control");
      row.style.display = spec ? "" : "none";   // the list grows anyway: no empty row
      if (!spec) return;
      const input = q$(`#bm-p${i}`);
      // positions follow the length of the beam
      const max = { a: L, b: L, c: L - 0.25, d: L }[spec.k] ?? spec.max;
      Object.assign(input, { min: spec.min, max, step: spec.step });
      input.value = Math.abs(it[spec.k]);
      // its default: the same load's default value (positions follow the length of the beam)
      const d0 = defaultItems()[state.sel][spec.k], pos = "abcd".includes(spec.k);
      input.dataset.default = pos ? Math.min(max, Math.round((d0 * L) / 4 / spec.step) * spec.step) : Math.abs(d0);
      input.setAttribute("aria-label", Lb.params[kind][i]);
      row.querySelector(".control-name span").textContent = Lb.params[kind][i];
      q$(`#bm-p${i}-show`).checked = vis[state.sel][spec.k];
      // signed values are shown as a magnitude with their direction
      const signedK = spec.k === "C" || spec.k === "F" || spec.k === "q";
      const v = signedK ? Math.abs(it[spec.k]) : it[spec.k];
      const turn = spec.k === "C" ? (it.C >= 0 ? " ↺" : " ↻") : "";
      q$(`#bm-p${i}-out`).innerHTML = names(`${paramName(state.sel, spec.k)} = ${U.q(v, spec.dim, spec.dec)}${turn}`);
    });
    const qRow = q$(".bm-Q");
    qRow.style.display = kind === "q" ? "" : "none";
    if (kind === "q") {
      q$("#bm-Q-show").checked = vis[state.sel].Q;
      q$("#bm-Q-show").disabled = !it.on;
      const n = ln(state.sel), len = it.d - it.c;
      q$("#bm-Q-out").innerHTML = it.on
        ? names(`Q_${mid(state.sel)} = q_${n} · |${n}| = ${U.q(Math.abs(it.q) * len, "force", 0)}`)
        : names(`Q = q · (d − c)`);
    }
  }

  /* ---------- names of the remarkable points ----------
     A, B, C… from left to right: start of the beam, supports, forces, couples, start / middle / end of the
     distributed loads, end of the beam (points at the same place share a letter; S, the cut, is skipped) */
  let points = [], nm = { P: "A", R: "B" };
  const LETTERS = "ABCDEFGHIJKMNOPQRTUVWXYZ".split("");               // no L (length) nor S (cut)
  function namePoints() {
    const xs = [0, L];
    if (state.support === "cantilever") xs.push(state.xF); else xs.push(state.xA, state.xB);
    for (const [id, it] of Object.entries(state.items)) {
      if (!it.on) continue;
      if (id[0] === "F") xs.push(it.a);
      else if (id[0] === "C") xs.push(it.b);
      else xs.push(it.c, (it.c + it.d) / 2, it.d);
    }
    const uniq = [...new Set(xs.map((x) => Math.round(x * 1000) / 1000))].sort((a, b) => a - b);
    points = uniq.map((x, i) => ({ x, name: LETTERS[i] || `P${i + 1}` }));
    const at = (x) => points.find((p) => Math.abs(p.x - x) < 1e-3)?.name || "?";
    nm = { at, P: at(state.support === "cantilever" ? state.xF : state.xA), R: at(state.xB) };
  }
  // a load is named after its point (F_D, C_C), a distributed load after its two ends (q_BD);
  // a load that does not act has no point and keeps its number (F_2)
  const ln = (id) => {
    const it = state.items[id];
    if (!it.on) return numOf(id);
    if (id[0] === "q") return `${nm.at(it.c)}${nm.at(it.d)}`;
    return nm.at(id[0] === "F" ? it.a : it.b);
  };
  // reactions are forces named after their point too: the pin (or fixed end) at A gives F_Ax and F_Ay,
  // the roller at E gives F_E (vertical only); the fixed end's moment stays M_A
  const rName = (id) => ({ HA: `F_${nm.P}x`, VA: `F_${nm.P}y`, VB: `F_${nm.R}` })[id];
  // the middle point of a distributed load, where its resultant Q acts (Q_C)
  const mid = (id) => nm.at((state.items[id].c + state.items[id].d) / 2);
  // the resultant of the portion of a distributed load on the part studied: Q_C for the whole load,
  // Q_BS for the piece from B to the cut S; with the length of that piece (|BD|, |BS|)
  const qPart = (l) => {
    const it = state.items[l.id];
    if (Math.abs(l.from - it.c) < 1e-9 && Math.abs(l.to - it.d) < 1e-9) return { Q: mid(l.id), seg: ln(l.id) };
    const seg = `${Math.abs(l.from - it.c) < 1e-9 ? nm.at(it.c) : "S"}${Math.abs(l.to - it.d) < 1e-9 ? nm.at(it.d) : "S"}`;
    return { Q: seg, seg };
  };
  // names of the parameters of a load: magnitude F_D, angle φ_D, positions x of their points
  const paramName = (id, k) => {
    const it = state.items[id], n = ln(id);
    if (k === "a" || k === "b" || k === "c" || k === "d") return it.on ? `x_${nm.at(it[k])}` : `${k}_${n}`;
    return `${SYM[k]}_${n}`;
  };

  /* ---------- drawing ---------- */
  function update() {
    namePoints();
    L = state.L;
    PX = (X1 - X0) / L;
    const s = beamState({ ...state, L });
    syncControls();
    plotsBox.querySelectorAll("[data-g]").forEach((row) => {
      const k = row.dataset.g;
      row.querySelector("output").innerHTML = names(`Δ${k === "x" ? "x" : k} = ${U.q(gridStep(k), gridDim[k], k === "x" ? 2 : 0)}`);
    });
    plotsBox.querySelectorAll("[data-s]").forEach((row) => {
      const k = row.dataset.s;
      // the fixed scale: |N| ≤ 2 000 [N]; greyed when automatic
      row.querySelector("output").innerHTML = names(`|${k}| ≤ ${U.q(scaleMax(k), gridDim[k], 0)}`);
      row.classList.toggle("bm-auto", !scaleFix[k]);
    });
    // the height of each diagram, in drawing units (≈ [px] at full width); typed values too (rule 31)
    plotsBox.querySelectorAll("[data-h]").forEach((row) => {
      const p = plots.find((q) => q.key === row.dataset.h);
      if (p) row.querySelector("output").textContent = `h = ${num(p.h, 0)} [px]`;
    });
    // the coloured sliders are drawn by CSS: the filled part of the track follows the value (--p)
    for (const r of layout.presentation.querySelectorAll(".bm-plots input[type=range]")) {
      r.style.setProperty("--p", `${(100 * (r.value - r.min)) / (r.max - r.min || 1)}%`);
    }
    layout.setSummary([
      `${names(Lb.unknownsList)} : ${direction === "assumed" ? ui.directionAssumed : ui.directionReal}`,
      `${Lb.size} : ${sizeMode === "fixed" ? Lb.sizeFixed : Lb.sizeValue}`,
      `${ui.labels} : ${LABEL_GROUPS.map((g) => labelsName(ui, labelMode[g])).join(" / ")}`,
      `${Lb.diagrams} : ${plots.filter((p) => p.on).map((p) => p.key).join(", ") || Lb.diagramsOff}`,
    ].join(" ; "));   // ";" separates (rule 8: "·" is multiplication)
    draw(s);
    formulas(s);
    lesson.update(s);
  }

  function draw(s) {
    for (const g of [gridG, removedG, studiedG, dimsG, sectionG, plotsG]) g.replaceChildren();
    const left = state.side === "left";
    const cx = X(state.x);
    // one scale for every force arrow of the drawing (loads, reactions, N and V)
    const big = Math.max(1, s.maxAbsN, s.maxAbsV, ...s.loads.filter((l) => l.kind !== "q").map((l) => Math.hypot(l.Fx, l.Fy)));
    const k = Math.min(0.07, 100 / big);
    // the two parts: studied (solid) and removed (faded, imagined)
    // without the cut, the whole beam is drawn in one piece, nothing faded
    const leftG = !cutOn || left ? studiedG : removedG, rightG = !cutOn || !left ? studiedG : removedG;
    const groupAt = (xm) => (xm <= state.x + 1e-9 ? leftG : rightG);
    if (!cutOn) el("rect", { class: "body", x: X0, y: BY - T / 2, width: X1 - X0, height: T, rx: 3 }, studiedG);
    else {
      el("rect", { class: "body", x: X0, y: BY - T / 2, width: cx - X0 - (left ? 0 : GAP), height: T, rx: 3 }, leftG);
      el("rect", { class: "body", x: cx + (left ? GAP : 0), y: BY - T / 2, width: X1 - cx - (left ? GAP : 0), height: T, rx: 3 }, rightG);
    }
    // the x axis of the beam (under it): the remarkable points marked by a tick, their names just above it
    el("line", { class: "line-thin c-guide", x1: X0, y1: AXIS_Y, x2: X1, y2: AXIS_Y }, gridG);
    for (const p of points) {
      el("line", { class: "line-thin c-pivot", x1: X(p.x), y1: AXIS_Y - 4, x2: X(p.x), y2: AXIS_Y + 4 }, groupAt(p.x));
      label(groupAt(p.x), "small c-pivot").update(X(p.x), AXIS_Y - 10, p.name);
    }
    drawSupports(groupAt);
    for (const l of s.loads) {
      if (l.kind === "q") drawUniform(l, leftG, rightG);
      else drawLoad(l, groupAt(l.x), k);
    }
    // the cut (not labelled S on the drawing, at the owner's request)
    if (cutOn) el("line", { class: "line-thin dashed c-guide", x1: cx, y1: BY - 70, x2: cx, y2: BY + 70 }, sectionG);
    if (cutOn) {
      // part names
      const mid = (a, b) => (a + b) / 2;
      label(studiedG, "small c-muted").update(left ? mid(X0, cx) : mid(cx, X1), 56, Lb.studied);
      label(removedG, "small c-muted").update(left ? mid(cx, X1) : mid(X0, cx), 56, Lb.removed);
    }
    actionLabel.update(W / 2, 26, !cutOn ? "" : Lb.action
      .replace("{removed}", left ? Lb.partRight : Lb.partLeft)
      .replace("{studied}", left ? Lb.partLeft : Lb.partRight));
    // distances, drawn on the segment they measure (from O): x on the beam axis, the others on the bottom edge;
    // the position of a load is drawn for the load being edited only
    const edge = BY + T / 2;
    if (cutOn && visible.x) {
      // x on the beam axis from O to the cut; its label just below the cut line
      dimension(dimsG, X0, cx, BY, ROW(0), "");
      label(dimsG, "small c-distance").update(cx, BY + 80, tag("x", U.q(state.x, "length", 2)));
    }
    const it = state.items[state.sel], n = numOf(state.sel), v = vis[state.sel];
    if (it.on) {
      for (const [key, row] of [["a", 1], ["b", 1], ["c", 1], ["d", 2]]) {
        if (it[key] === undefined || !v[key]) continue;
        // the position on the bottom edge from O, without a label (the point's name on the x axis says where it is)
        dimension(dimsG, X0, X(it[key]), edge, 0, "");
      }
    }
    // positions of the supports, without a label
    const supportPos = (xm) => dimension(dimsG, X0, X(xm), edge, 0, "");
    if (state.support === "cantilever") {
      if (visible.xA) supportPos(state.xF, `x_${nm.P}`);
    } else {
      if (visible.xA) supportPos(state.xA, `x_${nm.P}`);
      if (visible.xB) supportPos(state.xB, `x_${nm.R}`);
    }
    if (visible.L) {
      // the length, on the bottom edge from O to the end
      dimension(dimsG, X0, X1, edge, ROW(5), tag("L", U.q(L, "length", 2)));
    }
    if (cutOn && showUnknowns) drawUnknowns(s, cx, left, k);
    const bottom = drawPlots(s);
    if (grid.v) {
      // vertical lines every Δx, through the beam and every diagram, numbered under the last one
      // with no diagram shown, an x axis under the beam carries the numbers
      // graduated x axes: one under the beam, and one under the last diagram (if any)
      const dx = gridStep("x"), y1 = BY - 95, axisBeam = AXIS_Y, y2 = bottom ?? axisBeam;
      const axes = bottom === null ? [axisBeam] : [axisBeam, bottom];
      for (const ya of axes) {
        el("line", { class: "line-thin c-guide", x1: X0, y1: ya, x2: X1, y2: ya }, gridG);
        label(gridG, "small c-muted").update(X1 + 34, ya + 12, `x ${U.u("length")}`);
      }
      for (let k = 0; k * dx <= L + 1e-9; k++) {
        const xx = X(k * dx);
        el("line", { class: "bm-grid-line", x1: xx, y1, x2: xx, y2 }, gridG);
        if (L / dx <= 16 || k % 2 === 0) for (const ya of axes) label(gridG, "small c-muted").update(xx, ya + 12, U.n(k * dx, "length", 2));
      }
    }
  }

  function drawSupports(groupAt) {
    const by = BY + T / 2;
    if (state.support === "cantilever") {
      const ax = X(state.xF), out = state.xF < L / 2 ? -1 : 1, g = groupAt(state.xF);
      el("line", { class: "line c-pivot", x1: ax, y1: BY - 42, x2: ax, y2: BY + 42 }, g);
      for (let i = 0; i < 7; i++) el("line", { class: "line-thin c-pivot", x1: ax, y1: BY - 38 + i * 12, x2: ax + out * 12, y2: BY - 30 + i * 12 }, g);
      return;
    }
    // pin (rotule) at A
    const ax = X(state.xA), ga = groupAt(state.xA);
    el("polygon", { class: "body faint", points: `${ax},${by} ${ax - 16},${by + 28} ${ax + 16},${by + 28}` }, ga);
    el("circle", { class: "solid c-pivot", cx: ax, cy: by, r: 4 }, ga);
    el("line", { class: "ground", x1: ax - 26, y1: by + 30, x2: ax + 26, y2: by + 30 }, ga);
    // roller (appui simple) at B
    const bx = X(state.xB), gb = groupAt(state.xB);
    // one roller under the beam, on a stroke for the ground
    // same size as the pin: 28 high (diameter), same ground stroke at the same height
    el("circle", { class: "line c-pivot", cx: bx, cy: by + 14, r: 14, fill: "none" }, gb);
    el("line", { class: "ground", x1: bx - 26, y1: by + 30, x2: bx + 26, y2: by + 30 }, gb);
  }

  // One point load: a force F_i (with its angle), a couple C_i, or a reaction (real direction, value positive).
  function drawLoad(l, g, k) {
    const px = X(l.x);
    if (l.kind === "F") {
      const it = state.items[l.id], n = ln(l.id), v = vis[l.id];
      // svg direction (y down) of the force; F < 0 = the opposite direction
      const sgn = it.F < 0 ? -1 : 1, u = [sgn * Math.cos(rad(it.phi)), sgn * Math.sin(rad(it.phi))];
      const len = Math.max(24, Math.abs(it.F) * k);
      // a downward force pushes on the top face (tip at the point); an upward one pulls from it (tail at the point)
      const pull = u[1] < -1e-9, tip = [px, BY - T / 2];
      const far = pull ? [tip[0] + u[0] * len, tip[1] + u[1] * len] : [tip[0] - u[0] * len, tip[1] - u[1] * len];
      const leg = pull ? u : [-u[0], -u[1]];                               // svg direction of the drawn side
      if (v.F) {
        if (pull) arrow(g, "c-force").update(tip[0] + u[0] * 4, tip[1] + u[1] * 4, far[0], far[1]);
        else arrow(g, "c-force").update(far[0], far[1], tip[0] - u[0] * 4, tip[1] - u[1] * 4);
        el("circle", { class: "solid c-force", cx: tip[0], cy: tip[1], r: 3 }, g);
        label(g, "c-force").update(far[0] + leg[0] * 14 + (leg[0] <= 0 ? -16 : 16), far[1] - 10, tag(`vec(F_${n})`, U.q(Math.abs(it.F), "force", 0)));
      }
      if (v.phi) {
        // φ: acute angle between the force and the beam; the reference side (beam direction) is dotted
        const acute = Math.min(Math.abs(it.phi), 180 - Math.abs(it.phi));
        const toTail = Math.atan2(-leg[1], leg[0]) * 180 / Math.PI;       // maths angle of the drawn side
        const ref = leg[0] < -1e-9 ? 180 : 0;                               // horizontal, on that side
        el("line", { class: "line-thin dotted c-angle", x1: tip[0], y1: tip[1], x2: tip[0] + (ref === 0 ? 60 : -60), y2: tip[1] }, g);
        const r = 30, a0 = ref, a1 = toTail;
        const p = (d) => [tip[0] + r * Math.cos(rad(d)), tip[1] - r * Math.sin(rad(d))];
        const [x0, y0] = p(a0), [x1, y1] = p(a1);
        el("path", { class: "line-thin c-angle", d: `M ${x0} ${y0} A ${r} ${r} 0 0 ${a1 > a0 ? 0 : 1} ${x1} ${y1}` }, g);
        const m = (a0 + a1) / 2, q = [tip[0] + 46 * Math.cos(rad(m)), tip[1] - 46 * Math.sin(rad(m))];
        label(g, "small c-angle").update(q[0], q[1], tag(`φ_${n}`, U.q(acute, "angle", 0)));
      }
      return;
    }
    if (l.kind === "C") {
      if (!vis[l.id].C) return;
      const ccw = l.Mz > 0, n = ln(l.id);
      // a given couple: a flat arc over the beam (an internal M at the cut is a tall arc beside the section)
      arcArrow(g, "c-force").update(px, BY, 32, ccw ? 25 : 155, ccw ? 130 : -130);
      el("circle", { class: "solid c-force", cx: px, cy: BY, r: 2.5 }, g);
      label(g, "small c-force").update(px, BY - 46, `${tag(`vec(C_${n})`, U.q(Math.abs(l.Mz), "torque", 0))}`);
      return;
    }
    const out = l.x < L / 2 ? -1 : 1;           // reactions drawn on the outer side of the support
    if (l.id === "MA") {
      if (Math.abs(l.Mz) < 1e-6) return;
      const ccw = l.Mz > 0;
      const start = out < 0 ? (ccw ? 110 : 250) : (ccw ? -70 : 70);
      arcArrow(g, "c-reaction").update(px, BY, 40, start, ccw ? 140 : -140);
      label(g, "small c-reaction").update(px + out * 62, BY + 2, `${tagR(`vec(M_${nm.P})`, U.q(Math.abs(l.Mz), "torque", 0))} ${ccw ? "↺" : "↻"}`);
      return;
    }
    const horizontal = l.id === "HA";
    const v = horizontal ? l.Fx : l.Fy;
    if (Math.abs(v) < 1e-6) return;
    const len = Math.max(20, Math.abs(v) * k);
    const name = `vec(${rName(l.id)})`;
    const txt = tagR(name, U.q(Math.abs(v), "force", 0));
    if (horizontal) {
      const p = [px, BY];                       // at the exact position of the support
      // pushing (tip at the support, tail outside) or pulling (tail at the support)
      if (v * out < 0) arrow(g, "c-reaction").update(p[0] + out * len, p[1], p[0] + out * 4, p[1]);
      else arrow(g, "c-reaction").update(p[0], p[1], p[0] + out * len, p[1]);
      el("circle", { class: "solid c-reaction", cx: p[0], cy: p[1], r: 3 }, g);
      label(g, "small c-reaction").update(p[0] + out * (len / 2 + 6), p[1] - 14, txt);
      return;
    }
    const by = BY + T / 2, up = v > 0;
    const xoff = 0;                             // at the exact position of the support
    if (up) arrow(g, "c-reaction").update(px + xoff, by + len + 4, px + xoff, by + 4);
    else arrow(g, "c-reaction").update(px + xoff, by, px + xoff, by + len);
    el("circle", { class: "solid c-reaction", cx: px + xoff, cy: by, r: 3 }, g);
    label(g, "small c-reaction").update(px + xoff + (l.id === "VA" ? 38 : -38), by + Math.min(len, 60) - 6, txt);
  }

  // A uniform load q_i: a row of small arrows on [c, d]; the piece beyond the cut goes with the other part.
  function drawUniform(l, leftG, rightG) {
    // downward (q > 0): arrows from above onto the top face; upward (q < 0): from below onto the bottom face
    const up = l.q < 0, out = up ? 1 : -1, h = Math.min(60, Math.max(14, Math.abs(l.q) * 0.03));
    const face = up ? BY + T / 2 : BY - T / 2, top = face + out * h;
    const xm = (l.c + l.d) / 2, gm = xm <= state.x ? leftG : rightG, showQ = vis[l.id].Q;
    if (vis[l.id].q) {
      const pieces = [[l.c, Math.min(l.d, state.x), leftG], [Math.max(l.c, state.x), l.d, rightG]];
      // the top line is cut with the beam; the arrows are spaced evenly over the WHOLE load (from c to d),
      // each one going with the part it acts on, so the spacing never depends on the cut
      for (const [a, b, g] of pieces) {
        if (b - a < 1e-9) continue;
        el("line", { class: "line-thin c-force", x1: X(a), y1: top, x2: X(b), y2: top }, g);
      }
      const xc0 = X(l.c), xd0 = X(l.d), count = Math.max(1, Math.round((xd0 - xc0) / 26));
      for (let j = 0; j <= count; j++) {
        const xj = l.c + ((l.d - l.c) * j) / count, xx = X(xj);
        arrow(xj <= state.x ? leftG : rightG, "c-force", { head: 8, width: 7 }).update(xx, top, xx, face - out);
      }
      label(gm, "small c-force").update(X(xm) - (showQ ? 60 : 0), top + out * (showQ ? 32 : 12), tag(`q_${ln(l.id)}`, U.q(Math.abs(l.q), "lineload", 0)));
    }
    if (!showQ) return;
    // its resultant Q_C = q_BD · |BD| at its middle C, drawn as a summary, not as one more force:
    // a brace gathers the whole load from B to D, and a hollow arrow comes out of it down to C
    const xa = X(l.c), xb = X(l.d), xc = X(xm), yb = top + out * 12, peak = top + out * 24;
    // hollow arrow (outline only, the load shows through as a stage-coloured fill), tip just before the dot at C
    const tip = face - out * 4, dir = -out, hw = 5, head = 18, hh = 12, neck = tip - dir * head;
    const pts = [[xc - hw, yb], [xc - hw, neck], [xc - hh, neck], [xc, tip], [xc + hh, neck], [xc + hw, neck], [xc + hw, yb]];
    el("polygon", { class: "bm-resultant", points: pts.map((p) => p.join(",")).join(" ") }, gm);
    el("path", { class: "bm-brace c-force", d: `M${xa},${top + out * 2} L${xa},${yb} L${xc - 10},${yb} L${xc},${peak} L${xc + 10},${yb} L${xb},${yb} L${xb},${top + out * 2}` }, gm);
    el("circle", { class: "solid c-force", cx: xc, cy: face, r: 3 }, gm);
    const Qv = Math.abs(l.q) * (l.d - l.c);
    // its name right beside the tail of the arrow (its left edge a few pixels from the arrow, whatever its width)
    const qLab = label(gm, "small c-force"), qText = tag(`vec(Q_${mid(l.id)})`, U.q(Qv, "force", 0)), qy = peak + out * 4;
    qLab.update(xc, qy, qText);
    let w = 0;
    try { w = qLab.getBBox().width; } catch { w = 60; }
    qLab.update(xc + 6 + w / 2, qy, qText);
  }

  // N, V, M on the cut face of the studied part: dashed in the assumed (positive) direction,
  // or solid in their real direction with a positive value. Fixed length, or proportional to the value.
  function drawUnknowns(s, cx, left, k) {
    const sg = unknownSigns(state.side);
    const assumed = direction === "assumed";
    const fixed = sizeMode === "fixed";
    const cls = (c) => `${c}${assumed ? " dashed" : ""}`;
    const dir = (val, base) => (assumed || val >= -1e-9 ? base : -base);
    const value = (v, dim) => (assumed ? `${signed(v, U.n(v, dim, 0))} ${U.u(dim)}` : U.q(Math.abs(v), dim, 0));
    // N along the axis, outward = traction
    const n = dir(s.N, sg.N), out = left ? 1 : -1;
    const nLen = fixed ? 56 : Math.abs(s.N) * k;
    const nStart = cx + out * (n * out > 0 ? 0 : nLen + 4);
    arrow(sectionG, cls("c-normal")).update(nStart, BY, nStart + n * nLen, BY);
    // its name just under the tip of its arrow (between V and M)
    {
      // under the tip of its arrow, its outer end at the tip (so a long name with its value goes towards the cut, not into M's arc)
      const tipX = nStart + n * nLen, nLab = label(sectionG, "small c-normal").update(tipX, BY + 24, tagC("vec(N)", value(s.N, "force")));
      let nw = 20;
      try { nw = nLab.getBBox().width || 20; } catch { /* hidden */ }
      nLab.update(tipX - out * Math.max(10, nw / 2), BY + 24, tagC("vec(N)", value(s.N, "force")));
    }
    // V across the beam (+1 = up)
    const v = dir(s.V, sg.V), vx = cx + out * 16;
    const vHalf = fixed ? 40 : (Math.abs(s.V) * k) / 2;
    arrow(sectionG, cls("c-shear")).update(vx, BY + v * vHalf, vx, BY - v * vHalf);
    // its name just beyond the tip of its arrow (above it when V points up, below when it points down)
    const vLab = label(sectionG, "small c-shear").update(vx, BY - v * (Math.max(vHalf, 8) + (v > 0 ? 12 : 20)), tagC("vec(V)", value(s.V, "force")));
    // M around S, on the outer side of the face; proportional = the arc's sweep (300° for the largest |M| of the beam)
    const m = dir(s.M, sg.M);
    const sweep = fixed ? 140 : (300 * Math.abs(s.M)) / Math.max(1e-9, s.maxAbsM);
    // centred a little beyond the cut, away from the studied part, so it clears the arrow of V
    const mx = cx + out * 26, mid = left ? 0 : 180, start = mid - (m > 0 ? 1 : -1) * sweep / 2;
    arcArrow(sectionG, cls("c-bending")).update(mx, BY, 44, start, m > 0 ? sweep : -sweep);
    // its name near the tail of its arc
    const tail = [mx + 44 * Math.cos((start * Math.PI) / 180), BY - 44 * Math.sin((start * Math.PI) / 180)];
    const mLab = label(sectionG, "small c-bending").update(tail[0], tail[1], tagC("vec(M)", value(s.M, "torque")));
    let mw = 30;
    try { mw = mLab.getBBox().width || 30; } catch { /* hidden */ }
    // just under the tail, on the outer side: the arc never goes there (it starts at the tail and turns away)
    mLab.update(tail[0] + out * (mw / 2 - 4), tail[1] + 17, tagC("vec(M)", value(s.M, "torque")));
    // a long name (with its value) may meet the name of V: then it goes just under it
    try {
      const A = mLab.getBBox(), B = vLab.getBBox();
      if (A.x < B.x + B.width && B.x < A.x + A.width && A.y < B.y + B.height && B.y < A.y + A.height)
        mLab.update(tail[0] + out * (mw / 2 - 4), B.y + B.height + A.height / 2 + 2, tagC("vec(M)", value(s.M, "torque")));
    } catch { /* hidden */ }
  }

  // N(x), V(x), M(x) along the beam, with the current cut marked
  function drawPlots(s) {
    const rows = plots.filter(rowShown).map((p) => ({ ...p, ...PLOT_KINDS[p.key] }));
    if (!rows.length) return null;
    // sampled on a grid, plus just before and at every point load, so that jumps are vertical
    const at = (xi) => internalForces(s.loads, xi, "left");
    const samples = [];
    for (let i = 0; i <= 320; i++) samples.push([(L * i) / 320, at((L * i) / 320)]);
    for (const l of s.loads) {
      if (l.kind === "q" || l.x <= 0 || l.x >= L) continue;
      samples.push([l.x - 1e-7, at(l.x - 1e-7)], [l.x, at(l.x)]);
    }
    samples.sort((a, b) => a[0] - b[0]);
    let top = PLOT.top;
    rows.forEach((r) => {
      const y0 = top + r.h / 2;
      top += r.h + PLOT.gap;
      const peak = Math.max(1, ...samples.map(([, f]) => Math.abs(f[r.key])));
      const graded = gridH[r.key], d = gridStep(r.key);
      // with horizontal lines, the scale ends on a line (at least 2 lines each side), so it reads on the axis
      const fixed = scaleFix[r.key];
      // automatic: the frame follows the curve, rounded up to the next graduation line (one is enough); a
      // graduation larger than the curve leaves the frame at the curve's size (only 0 and its edges are marked)
      const max = fixed ? scaleMax(r.key) : graded && d <= peak ? Math.ceil(peak / d - 1e-9) * d : peak;
      // with a fixed scale, a value beyond it is cut at the frame (curves clipped, labels kept at the edge)
      const Yraw = (v) => y0 - (v / max) * (r.h / 2 - 4);
      const Y = fixed ? (v) => Yraw(Math.max(-max, Math.min(max, v))) : Yraw;
      let cg = plotsG;
      if (fixed) {
        const id = `bm-clip-${r.key}`, cp = el("clipPath", { id }, plotsG);
        el("rect", { x: X0 - 20, y: y0 - r.h / 2 - 3, width: X1 - X0 + 40, height: r.h + 6 }, cp);
        cg = el("g", { "clip-path": `url(#${id})` }, plotsG);
      }
      r.cg = cg;
      el("line", { class: "line-thin c-guide", x1: X0, y1: y0, x2: X1, y2: y0 }, plotsG);
      if (graded) {
        // horizontal lines every Δ, and a graduated vertical axis at x = 0 named "N [N]" (or V, M)
        const n = Math.floor(max / d + 1e-9), every = Math.max(1, Math.ceil(16 / ((d / max) * (r.h / 2 - 4))));
        if (n <= 60) for (let k = -n; k <= n; k++) {
          const yy = Y(k * d);
          if (k) el("line", { class: "bm-grid-line", x1: X0, y1: yy, x2: X1, y2: yy }, gridG);
          if (k % every) continue;
          el("line", { class: "line-thin c-guide", x1: X0 - 5, y1: yy, x2: X0, y2: yy }, plotsG);
          label(plotsG, `small ${r.cls}`).update(X0 - 30, yy, k ? signed(k * d, U.n(k * d, r.dim, 0)) : "0");
        }
        if (n === 0) for (const sg of [1, -1]) {
          // no graduation inside the frame: its edges are numbered instead
          el("line", { class: "line-thin c-guide", x1: X0 - 5, y1: Y(sg * max), x2: X0, y2: Y(sg * max) }, plotsG);
          label(plotsG, `small ${r.cls}`).update(X0 - 30, Y(sg * max), signed(sg * max, U.n(sg * max, r.dim, 0)));
        }
        arrow(plotsG, "c-guide", { head: 8, width: 7 }).update(X0, y0 + r.h / 2, X0, y0 - r.h / 2 - 8);
        label(plotsG, `small ${r.cls}`).update(X0 + 34, y0 - r.h / 2 - 12, `${r.key} ${U.u(r.dim)}`);
      } else {
        label(plotsG, `small ${r.cls}`).update(X0 - 52, y0, `${r.key}(x) ${U.u(r.dim)}`);
      }
      if (!curvesOn || !r.on) return;                      // the frame only (to be filled in), no curve
      const line = samples.map(([xi, f]) => `${X(xi).toFixed(1)},${Yraw(f[r.key]).toFixed(1)}`);
      el("polygon", { class: `plot-fill ${r.cls}`, points: `${X0},${y0} ${line.join(" ")} ${X1},${y0}` }, cg);
      el("polyline", { class: `line ${r.cls}`, points: line.join(" "), fill: "none" }, cg);
      // every label of this diagram goes through one placer, which tries a few spots and keeps the first
      // that overlaps no label already placed (the cut's value first, then the jumps, then the values)
      // the axis title (N [N]…) is kept free too
      // and so is the space of the other diagrams (a value never lands in the diagram above or below)
      const band = (yA, yB) => ({ x: -1e4, y: yA, w: 2e4, h: yB - yA });
      const place = makePlacer([
        band(-1e4, y0 - r.h / 2 - PLOT.gap + 2), band(y0 + r.h / 2 + PLOT.gap - 2, 1e4),
        ...(graded ? [{ x: X0 + 4, y: y0 - r.h / 2 - 22, w: 64, h: 20 }] : [])]);
      const v = s[r.key];
      if (cutOn) {
        el("circle", { class: `solid ${r.cls}`, cx: X(state.x), cy: Y(v), r: 4 }, plotsG);
        const sx = state.x < L / 2 ? 1 : -1, cy = Y(v), up = v >= 0 ? -1 : 1;
        place(r.cls, signed(v, U.n(v, r.dim, 0)), [
          (w) => [X(state.x) + sx * (w / 2 + 8), cy + up * 14], (w) => [X(state.x) + sx * (w / 2 + 8), cy + up * 30],
          (w) => [X(state.x) - sx * (w / 2 + 8), cy + up * 14], (w) => [X(state.x) + sx * (w / 2 + 8), cy - up * 14]]);
      }
      if (jumpsOn) drawJumps(s, r, Y, at, place);
      if (valuesOn) drawKeyValues(s, r, Y, at, place);
    });
    if (cutOn) el("line", { class: "line-thin dashed c-guide", x1: X(state.x), y1: PLOT.top - 6, x2: X(state.x), y2: top - PLOT.gap }, plotsG);
    return top - PLOT.gap;                                  // bottom of the last diagram
  }

  // labels of a diagram that avoid each other: place(cls, text, candidates) tries each candidate spot
  // (a function of the label's width and height) and keeps the first free one (else the first)
  function makePlacer(reserved = []) {
    const boxes = [...reserved];
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    return (cls, text, cands) => {
      const lab = label(plotsG, `small ${cls}`);
      lab.update(0, 0, text);
      let w = 8 * String(text).length, h = 14;
      try { const b = lab.getBBox(); if (b.width) { w = b.width; h = b.height; } } catch { /* not in the page yet */ }
      const spots = cands.map((c) => c(w, h));
      const box = ([cx, cy]) => ({ x: cx - w / 2 - 3, y: cy - h / 2 - 2, w: w + 6, h: h + 4 });
      // the first free spot; if none is free, the one that overlaps least
      const cover = (sp) => { const a = box(sp); return boxes.reduce((t, b) => t + (hit(a, b) ? (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * (Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) : 0), 0); };
      const spot = spots.find((sp) => cover(sp) === 0) || spots.reduce((m, sp) => (cover(sp) < cover(m) ? sp : m), spots[0]);
      lab.update(spot[0], spot[1], text);
      boxes.push(box(spot));
    };
  }
  // what a point load adds to N, V, M when the cut passes it (left part: N = −ΣF_x, V = ΣF_y, M = … − ΣC)
  const JUMP = { N: (l) => -l.Fx, V: (l) => l.Fy, M: (l) => -l.Mz };
  // the name of the force or couple that makes a jump: F_Bx / F_By (F_B if vertical), C_B, F_Ax, F_E, M_A
  function jumpName(l, key) {
    if (l.kind === "R") return l.id === "MA" ? `M_${nm.P}` : rName(l.id);
    if (l.kind === "C") return `C_${ln(l.id)}`;
    const it = state.items[l.id], n = ln(l.id);
    const pure = key === "V" ? Math.abs(l.Fx) < 1e-9 : Math.abs(l.Fy) < 1e-9;
    return pure ? `F_${n}` : `F_${n}${key === "N" ? "x" : "y"}`;
  }
  // every jump of a diagram drawn as the arrow of the load that makes it (several loads at one point:
  // one arrow after the other), in the load's colour, named, with its value if "Values" is ticked
  function drawJumps(s, r, Y, at, place) {
    const byX = new Map();
    for (const l of s.loads) {
      if (l.kind === "q" || Math.abs(JUMP[r.key](l)) < 1e-6) continue;
      const k = Math.round(l.x * 1000);
      if (!byX.has(k)) byX.set(k, []);
      byX.get(k).push(l);
    }
    for (const list of byX.values()) {
      const x = list[0].x;
      let v = x <= 1e-9 ? 0 : at(x - 1e-7)[r.key];
      list.forEach((l, i) => {
        const dv = JUMP[r.key](l), y1 = Y(v), y2 = Y(v + dv);
        const cls = l.kind === "R" ? "c-reaction" : "c-force";
        const xx = X(x) + (x >= L - 1e-9 ? -10 : 10) + i * 14;      // beside the vertical step of the curve
        if (Math.abs(y2 - y1) >= 8) arrow(r.cg || plotsG, cls, { head: Math.min(14, Math.abs(y2 - y1) * 0.6), width: 14 }).update(xx, y1, xx, y2);
        const unit = r.key === "M" ? "torque" : "force";
        const name = `vec(${jumpName(l, r.key)})`;
        const text = valuesOn ? `${name} : ${U.q(Math.abs(dv), unit, 0)}` : name;
        // beside the arrow, at mid-height; else beside it higher or lower; else on the other side
        const side = x >= L - 1e-9 ? -1 : 1, ym = (y1 + y2) / 2, half = Math.abs(y2 - y1) / 2;
        place(cls, text, [0, -1, 1].flatMap((k) => [
          (w) => [xx + side * (w / 2 + 8), ym + k * (half + 10)],
          (w) => [xx - side * (w / 2 + 14), ym + k * (half + 10)]]));
        v += dv;
      });
    }
  }
  // the values at the key points of a diagram: at every named point (both values where it jumps)
  // and at the top of M where V changes sign; above the curve when positive, below when negative
  function drawKeyValues(s, r, Y, at, place) {
    const xs = points.map((p) => p.x);
    if (r.key === "M") {
      // extremes of M inside a distributed load: where V crosses zero
      const n = 400;
      let prev = at(0).V;
      for (let i = 1; i <= n; i++) {
        const xi = (L * i) / n, cur = at(xi).V;
        if (prev * cur < 0 && Math.abs(prev - cur) < Math.max(1, Math.abs(prev) + Math.abs(cur)) * 0.5) xs.push(xi - (L / n) * (cur / (cur - prev)));
        prev = cur;
      }
    }
    const tag2 = (v) => signed(v, U.n(v, r.dim, 0));
    // a value: above the curve when positive, below when negative (a little off the point), else further,
    // else beside; side = −1 / +1 for the values just before / after a jump (beside the vertical step)
    const put = (x, v, side = 0) => {
      if (Math.abs(v) < 0.5) return;
      if (cutOn && Math.abs(x - state.x) < 1e-6) return;     // already written by the cut's own label
      const px = X(x), py = Y(v), up = v >= 0 ? -1 : 1;
      const dx = (w) => (side ? side * (w / 2 + 6) : x <= 1e-9 ? w / 2 + 4 : x >= L - 1e-9 ? -(w / 2 + 4) : 0);
      // near its point first (above / below, then a little further), only then a short step aside:
      // a value far from its point would be misread
      const sx = side || (x >= L - 1e-9 ? -1 : 1);
      place(r.cls, tag2(v), [
        ...[16, 30, 44].map((k) => (w) => [px + dx(w), py + up * k]),
        ...[18, 32].map((k) => (w) => [px + dx(w), py - up * k]),
        ...[16, 30].map((k) => (w) => [px + dx(w) + sx * (w / 2 + 6), py + up * k])]);
    };
    // only where something happens: an end of the beam, a jump, a change of slope, or a peak of M
    const d = L / 1e5, f = (xi) => at(xi)[r.key];
    const peaks = new Set(xs.slice(points.length));
    for (const x of xs) {
      const left = x <= 1e-9 ? null : f(x - 1e-7);
      const right = x >= L - 1e-9 ? null : f(x);
      if (left !== null && right !== null && Math.abs(left - right) > 0.5) { put(x, left, -1); put(x, right, 1); continue; }
      const end = left === null || right === null;
      const sl = (f(x - 1e-7) - f(x - d)) / d, sr = (f(x + d) - f(x)) / d;   // slopes just before and after
      const kink = !end && Math.abs(sr - sl) > 0.02 * (Math.abs(sl) + Math.abs(sr)) + 1e-3;
      if (end || kink || peaks.has(x)) put(x, right ?? left);
    }
  }

  /* ---------- formulas ---------- */
  function formulas(s) {
    const r = s.reactions;
    const span = (cls, t) => `<span class="${cls}">${names(t)}</span>`;
    const q = (v, dim, dec = 0) => `${U.n(Math.abs(v), dim, dec)} <span class="unit">${U.u(dim)}</span>`;
    const nf = (v, dim, dec = 0) => U.n(v, dim, dec);
    const react = state.support === "cantilever"
      ? [[rName("HA"), r.HA.Fx, "force"], [rName("VA"), r.VA.Fy, "force"], [`M_${nm.P}`, r.MA.Mz, "torque"]]
      : [[rName("HA"), r.HA.Fx, "force"], [rName("VA"), r.VA.Fy, "force"], [rName("VB"), r.VB.Fy, "force"]];
    const rows = [`<span class="formula-row">${Lb.reactionsRow} : ${react.map(([n, v, d]) => `${span("c-reaction", n)} = ${q(v, d)}`).join(" ; ")}</span>`];
    // components of every acting force
    for (const id of ITEM_IDS.F) {
      const it = state.items[id];
      if (!it.on) continue;
      const n = ln(id), acute = Math.min(it.phi, 180 - it.phi);
      const Fx = Math.abs(it.F * Math.cos(rad(it.phi))), Fy = Math.abs(it.F * Math.sin(rad(it.phi)));   // magnitudes
      rows.push(`<span class="formula-row">${span("c-force", `F_${n}x`)} = ${span("c-force", `F_${n}`)} · cos ${span("c-angle", `φ_${n}`)} = ${nf(Math.abs(it.F), "force")} · cos ${nf(acute, "angle")} = ${q(Fx, "force")} ; ${span("c-force", `F_${n}y`)} = ${span("c-force", `F_${n}`)} · sin ${span("c-angle", `φ_${n}`)} = ${q(Fy, "force")}</span>`);
    }
    // the part studied: a uniform load is replaced by the resultant of its portion on this part
    const part = partLoads(s.loads, state.x, state.side);
    for (const l of part.filter((p) => p.kind === "q")) {
      const n = ln(l.id), { Q, seg } = qPart(l);
      rows.push(`<span class="formula-row">${span("c-force", `Q_${Q}`)} = ${span("c-force", `q_${n}`)} · ${span("c-distance", `|${seg}|`)} = ${nf(Math.abs(l.q), "lineload")} · ${nf(l.len, "length", 2)} = ${q(l.q * l.len, "force")} ; ${span("c-distance", `e_${Q}`)} = ${q(Math.abs(l.x - state.x), "length", 2)}</span>`);
    }

    // terms acting on the studied part (norms, sign read on the drawing: x →, y ↑, ↺ +)
    const termsX = [], termsY = [], termsM = [];
    const posName = (l) => (l.kind === "F" ? `x_${ln(l.id)}` : l.id === "VB" ? `x_${nm.R}` : `x_${nm.P}`);
    const fName = (l, axis) => (l.kind === "F" ? `F_${ln(l.id)}${axis}` : l.kind === "q" ? `Q_${qPart(l).Q}` : rName(l.id));
    for (const l of part) {
      if (Math.abs(l.Fx) > 1e-9) termsX.push({ s: Math.sign(l.Fx), n: fName(l, "x"), v: nf(Math.abs(l.Fx), "force") });
      if (Math.abs(l.Fy) > 1e-9) {
        termsY.push({ s: Math.sign(l.Fy), n: fName(l, "y"), v: nf(Math.abs(l.Fy), "force") });
        const arm = l.x - state.x, mom = arm * l.Fy;
        if (Math.abs(mom) > 1e-9) {
          const armName = l.kind === "q" ? `e_${qPart(l).Q}` : arm > 0 ? `(${posName(l)} − x)` : `(x − ${posName(l)})`;
          termsM.push({ s: Math.sign(mom), n: `${fName(l, "y")} · ${armName}`, v: `${nf(Math.abs(l.Fy), "force")} · ${nf(Math.abs(arm), "length", 2)}` });
        }
      }
      if (Math.abs(l.Mz) > 1e-9) termsM.push({ s: Math.sign(l.Mz), n: l.kind === "C" ? `C_${ln(l.id)}` : `M_${nm.P}`, v: nf(Math.abs(l.Mz), "torque") });
    }
    const sg = unknownSigns(state.side);
    const solve = (key, eq, terms, cls, dim) => {
      // unknown = −(its sign) · Σ (sign · term)
      const k = -sg[key];
      const join = (pick) => terms.map((t, i) => {
        const sgn = k * t.s > 0 ? (i ? " + " : "") : (i ? " − " : "−");
        return `${sgn}${pick(t)}`;
      }).join("");
      const val = s[key];
      const res = `<span class="result">= ${span(`num ${cls}`, signed(val, U.n(val, dim, 0)))} <span class="unit">${U.u(dim)}</span></span>`;
      const body = terms.length ? `${join((t) => names(t.n))} = ${join((t) => `<span class="num">${t.v}</span>`)} ${res}` : `<span class="result">${span(`num ${cls}`, "0")} <span class="unit">${U.u(dim)}</span></span>`;
      return `<span class="formula-row">${eq} ⇒ ${span(cls, key)} = ${body}</span>`;
    };
    if (!cutOn) { calc.innerHTML = `<div class="formula formula-small">${rows.join("")}</div>`; return; }
    calc.innerHTML = `
      <div class="formula formula-small">${rows.join("")}</div>
      <p class="formula-note">${rich(state.side === "left" ? Lb.studyLeft : Lb.studyRight)}</p>
      <div class="formula">
        ${solve("N", `ΣF<sub>x</sub> = 0`, termsX, "c-normal", "force")}
        ${solve("V", `ΣF<sub>y</sub> = 0`, termsY, "c-shear", "force")}
        ${solve("M", `ΣM<sub>S</sub> = 0`, termsM, "c-bending", "torque")}
      </div>
      <p class="formula-note">${rich(Lb.conventionNote)} ${rich(s.N > 1e-6 ? Lb.traction : s.N < -1e-6 ? Lb.compression : "")}</p>`;
  }

  lesson.go(lesson.index);
  return { svg };
}

/** Distance drawn on the segment it measures: thin line with end ticks, label beside it. */
function dimension(g, xa, xb, y, ly, text) {
  el("line", { class: "line-thin c-distance", x1: xa, y1: y, x2: xb, y2: y }, g);
  for (const xx of [xa, xb]) el("line", { class: "line-thin c-distance", x1: xx, y1: y - 6, x2: xx, y2: y + 6 }, g);
  label(g, "small c-distance").update((xa + xb) / 2, ly, text);
}

const slider = (key, text, { min, max, step }, show) => sliderHTML({ id: `bm-${key}`, text, min, max, step, show });
