// x–y plots shared by every applet that draws a function (integration, algebra…): grid, axes with arrows, numbers,
// names of the axes, curves, signed areas, and draggable dots on the plot. CSS: lib/applet.css ("x–y plots").
import { el, label } from "./svg.js";
import { gridScale, labelsChoice, labelsName } from "./controls.js";
import { makeTag } from "./labels.js";
import { draggable } from "./drag.js";

/** A "nice" step for about `lines` grid lines over `span`: 1, 2 or 5 · 10^k. */
export function niceStep(span, lines = 6) {
  const raw = span / lines, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

let clipCount = 0;
/**
 * A plot in the box { x, y, w, h } (SVG units) for x in xr and y in yr.
 * Returns { X, Y, x2v, y2v, g (clipped group for curves and areas), top (unclipped group), drawFrame(…) }.
 */
export function makePlot(parent, box, { xr = [-1, 7] } = {}) {
  const id = `plot-clip-${++clipCount}`;
  const root = el("g", {}, parent);
  const back = el("g", {}, root);
  const clip = el("clipPath", { id }, root);
  const clipRect = el("rect", {}, clip);
  const g = el("g", { "clip-path": `url(#${id})` }, root);
  const top = el("g", {}, root);
  const P = { box, xr: [...xr], yr: [-1, 1], g, top, back };
  P.X = (x) => box.x + ((x - P.xr[0]) / (P.xr[1] - P.xr[0])) * box.w;
  P.Y = (y) => box.y + box.h - ((y - P.yr[0]) / (P.yr[1] - P.yr[0])) * box.h;
  P.y2v = (py) => P.yr[0] + ((box.y + box.h - py) / box.h) * (P.yr[1] - P.yr[0]);
  P.x2v = (px) => P.xr[0] + ((px - box.x) / box.w) * (P.xr[1] - P.xr[0]);
  P.clear = () => { back.replaceChildren(); g.replaceChildren(); top.replaceChildren(); };
  /** grid, axes with arrows, numbers and the names of the axes (the quantity, with its unit) */
  P.frame = ({ yr, xName, yName, num, yLines = 6 }) => {   // yLines: about how many numbered lines on y (fewer on short plots)
    P.yr = yr;
    setRect(clipRect, box);
    // grid steps: 1 on x and a "nice" step on y, times the common Grid setting (display box, rule 33), kept nice (1, 2, 5 · 10^k)
    // (a finer grid keeps the numbers of the normal one, so they never crowd; a coarser grid numbers its own lines)
    const g = gridScale.get(), sx = g === 1 ? 1 : niceStep(g, 1), sy = niceStep(yr[1] - yr[0], 6 / g);
    const lx = Math.max(sx, 1), ly = Math.max(sy, niceStep(yr[1] - yr[0], yLines));
    for (let x = Math.ceil(P.xr[0] / sx) * sx; x <= P.xr[1] + 1e-9; x += sx) el("line", { class: "grid", x1: P.X(x), x2: P.X(x), y1: box.y, y2: box.y + box.h }, back);
    for (let y = Math.ceil(yr[0] / sy) * sy; y <= yr[1] + 1e-9; y += sy) el("line", { class: "grid", x1: box.x, x2: box.x + box.w, y1: P.Y(y), y2: P.Y(y) }, back);
    // the axes: x through y = 0 (or the bottom edge), y through x = 0
    const y0 = Math.min(Math.max(0, yr[0]), yr[1]), py0 = P.Y(y0), px0 = P.X(0);
    el("line", { class: "line-thin c-guide plot-axis", x1: box.x, x2: box.x + box.w + 14, y1: py0, y2: py0 }, back);
    el("polygon", { class: "c-guide solid", points: `${box.x + box.w + 18},${py0} ${box.x + box.w + 8},${py0 - 5} ${box.x + box.w + 8},${py0 + 5}` }, back);
    el("line", { class: "line-thin c-guide plot-axis", x1: px0, x2: px0, y1: box.y + box.h, y2: box.y - 14 }, back);
    el("polygon", { class: "c-guide solid", points: `${px0},${box.y - 18} ${px0 - 5},${box.y - 8} ${px0 + 5},${box.y - 8}` }, back);
    for (let x = Math.ceil(P.xr[0] / lx) * lx; x <= P.xr[1] + 1e-9; x += lx) {
      if (Math.abs(x) < 1e-9) continue;
      el("line", { class: "line-thin c-guide", x1: P.X(x), x2: P.X(x), y1: py0 - 4, y2: py0 + 4 }, back);
      el("text", { class: "plot-tick", x: P.X(x), y: py0 + 28, "text-anchor": "middle" }, back).append(num(x, 0));
    }
    for (let y = Math.ceil(yr[0] / ly) * ly; y <= yr[1] + 1e-9; y += ly) {
      if (Math.abs(y) < 1e-9) continue;
      el("line", { class: "line-thin c-guide", x1: px0 - 4, x2: px0 + 4, y1: P.Y(y), y2: P.Y(y) }, back);
      el("text", { class: "plot-tick", x: px0 - 10, y: P.Y(y) + 7, "text-anchor": "end" }, back).append(num(y, 2));
    }
    el("text", { class: "plot-tick", x: px0 - 10, y: py0 + 28, "text-anchor": "end" }, back).append("0");
    // names of the axes, outside the plot area (rule 24)
    label(back, "plot-axis-name c-guide").update(box.x + box.w + 30, py0 + 30, xName);
    label(back, "plot-axis-name c-guide").update(px0, box.y - 34, yName);
  };
  /** the curve of f between x0 and x1 */
  P.curve = (f, cls, x0 = P.xr[0], x1 = P.xr[1], parent = g) => {
    // a path, broken where f does not exist (ln for x ≤ 0)
    const n = 360;
    let d = "", pen = false;
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = f(x);
      if (!Number.isFinite(y)) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${r(P.X(x))},${r(P.Y(clampY(P, y)))} `;
      pen = true;
    }
    return el("path", { class: cls, d: d || "M0,0", fill: "none" }, parent);
  };
  /** the area between f and the x axis from x0 to x1, its positive and negative parts apart */
  // k = −1 when the integral runs leftwards (Δx < 0, or x < a): then f > 0 counts negative and the colours swap
  P.area = (f, x0, x1, cls = "", k = 1) => {
    if (x1 - x0 < 1e-9) return;
    const n = 240;
    for (const [sign, c] of [[1, k > 0 ? "in-area-pos" : "in-area-neg"], [-1, k > 0 ? "in-area-neg" : "in-area-pos"]]) {
      const pts = [`${r(P.X(x0))},${r(P.Y(0))}`];
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = f(x); pts.push(`${r(P.X(x))},${r(P.Y(clampY(P, sign > 0 ? Math.max(y, 0) : Math.min(y, 0))))}`); }
      pts.push(`${r(P.X(x1))},${r(P.Y(0))}`);
      el("polygon", { class: `${c} ${cls}`, points: pts.join(" ") }, g);
    }
  };
  /** big + / − in each part of the area that is wide enough (the sign never only by colour, rule 20) */
  P.signs = (f, x0, x1, k = 1) => {
    const n = 400, parts = [];
    let start = x0, s = Math.sign(f(x0 + 1e-6));
    for (let i = 1; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, si = Math.sign(f(x));
      if (si !== s || i === n) { parts.push([start, x, s]); start = x; s = si; }
    }
    for (const [u, v, sg] of parts) {
      if (!sg || P.X(v) - P.X(u) < 70) continue;
      const m = (u + v) / 2, ym = f(m);
      if (Math.abs(P.Y(ym) - P.Y(0)) < 70) continue;
      const pos = sg * k > 0;
      el("text", { class: `in-sign ${pos ? "in-sign-pos" : "in-sign-neg"}`, x: P.X(m), y: P.Y(clampY(P, ym / 2)) + 10, "text-anchor": "middle" }, top).append(pos ? "+" : "−");
    }
  };
  return P;
}
const r = (v) => Math.round(v * 10) / 10;
const clampY = (P, y) => Math.max(P.yr[0] - (P.yr[1] - P.yr[0]), Math.min(P.yr[1] + (P.yr[1] - P.yr[0]), y));
const setRect = (rect, b) => { rect.setAttribute("x", b.x); rect.setAttribute("y", b.y); rect.setAttribute("width", b.w); rect.setAttribute("height", b.h); };

/** A draggable dot (a handle) at (x, y) in the plot; drag(x, y) gets the values (not the pixels). */
export function handle(parent, P, cls, onDrag) {
  const g = el("g", { class: cls }, parent);
  el("circle", { class: "hit", r: 22 }, g);
  el("circle", { class: "handle", r: 7 }, g);
  draggable(g, { frame: parent.ownerSVGElement, onMove: (p) => onDrag(P.x2v(p.x), P.y2v(p.y)) });
  g.place = (x, y) => { g.setAttribute("transform", `translate(${r(P.X(x))},${r(P.Y(y))})`); return g; };
  return g;
}


/** The display box: labels (names / values / both), line thickness, width. Returns { tag(), mode, summary() }. */
export function displayBox({ layout, ui, params, onChange }) {
  const box = { mode: ["names", "values", "both"].includes(params?.get("labels")) ? params.get("labels") : "names" };
  box.tag = makeTag(box.mode);
  const labelsCtl = labelsChoice(ui, {
     value: box.mode,
    onChange: (v) => { box.mode = v; box.tag = makeTag(v); onChange(); },
  });
  layout.presentation.append(labelsCtl.el);
  layout.showGrid();                                   // every scene of this applet draws an x–y grid
  layout.onDisplay(() => onChange());   // the common display settings (text, formulas, lines, width) redraw the scene
  box.summary = () => `${ui.labels} : ${labelsName(ui, box.mode)}`;
  return box;
}

/** One formula per line (a long one gets its own line, never wrapped: rule 18b). */
export const rows = (list) => list.map((t) => `<div class="formula-row">${t}</div>`).join("");

/**
 * Write formula rows into a box and make each one fit its width: a row too wide for the box (a long f on a phone)
 * gets a smaller font instead of being cut or wrapped (rule 18b). Refitted when the box changes size.
 */
const fitted = new WeakSet();
export function setRows(box, list) {
  box.innerHTML = rows(list);
  fitRows(box);
  if (!fitted.has(box) && typeof ResizeObserver === "function") { fitted.add(box); new ResizeObserver(() => fitRows(box)).observe(box); }
}
function fitRows(box) {
  for (const row of box.querySelectorAll(".formula-row")) {
    row.style.fontSize = "";
    if (!row.clientWidth || row.scrollWidth <= row.clientWidth + 1) continue;
    const fs = parseFloat(getComputedStyle(row).fontSize);
    row.style.fontSize = `${Math.floor(fs * (row.clientWidth / row.scrollWidth) * 0.97 * 10) / 10}px`;
  }
}


/**
 * The big formula of the scene, right under the drawing (inside its card), in HTML so that it stays readable on a phone.
 * Fixed number of lines (rule 4). Returns the element; set its innerHTML with rows(…).
 */
export function equationPanel(svg) {
  const d = document.createElement("div");
  d.className = "plot-eq";
  svg.after(d);
  return d;
}

