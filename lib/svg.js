// Small SVG drawing helpers. Styling is never done here: pass a CSS class
// (see lib/applet.css, section "Diagram classes") so the theme controls it.

const NS = "http://www.w3.org/2000/svg";

/** Create an SVG element: el("line", {x1:0, ...}, parent) */
export function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  setAttrs(node, attrs);
  if (parent) parent.appendChild(node);
  return node;
}

export function setAttrs(node, attrs) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) node.removeAttribute(k);
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  return node;
}

const fmt = (n) => Math.round(n * 100) / 100;

/**
 * A straight arrow made of a shaft and a filled head (no <marker>, so the
 * head always matches the shaft colour through CSS).
 * Returns a <g> with an `update(x1, y1, x2, y2)` method.
 */
// thickness of the arrows of forces and couples (display choice "Arrow thickness", lib/controls.js);
// the axes (c-guide) keep their size. The shaft follows through CSS (--arrow-k), the head here.
let arrowK = 1;
export const getArrowScale = () => arrowK;
export function setArrowScale(k) {
  arrowK = k;
  document.documentElement.style.setProperty("--arrow-k", String(k));
}
const scaleOf = (cls) => (/\bc-guide\b/.test(cls) ? 1 : arrowK);

// open: a head made of two strokes (a chevron) instead of a filled triangle. House rule: when forces and velocities
// (or other vector kinds) share a drawing, velocities keep the classic filled head and FORCES get the open head
// (thicker shaft, small dot at the point of application); with one kind only, every arrow is classic.
// double: the shaft is two parallel strokes (an ACCELERATION when it shares a drawing with velocities and forces:
// filled head = velocity, open head = force, double shaft = acceleration; dynamics applet).
export function arrow(parent, cls, { head: head0 = 16, width: width0 = 15, open = false, double = false } = {}) {
  const g = el("g", { class: `arrow ${cls}${open ? " arrow-open" : ""}${double ? " arrow-double" : ""}` }, parent);
  const shaft = el(double ? "path" : "line", { class: "arrow-shaft", fill: double ? "none" : null }, g);
  const tip = el(open ? "polyline" : "polygon", { class: open ? "arrow-head-open" : "arrow-head", fill: open ? "none" : null }, g);
  g.update = (x1, y1, x2, y2) => {
    const head = head0 * scaleOf(cls), width = width0 * scaleOf(cls);
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    g.style.display = len < 1 ? "none" : "";
    if (len < 1) return g;
    const ux = dx / len, uy = dy / len;
    const h = Math.min(head, len * 0.6);
    const bx = x2 - ux * h, by = y2 - uy * h;
    const w = (width * h) / head / 2;
    if (open) {
      // the shaft runs to the tip (the strokes of the chevron meet on it), the tip pulled back by half a stroke
      const tx = x2 - ux * 2, ty = y2 - uy * 2;
      setAttrs(shaft, { x1: fmt(x1), y1: fmt(y1), x2: fmt(tx), y2: fmt(ty) });
      setAttrs(tip, { points: [[bx - uy * w, by + ux * w], [tx, ty], [bx + uy * w, by - ux * w]].map((p) => p.map(fmt).join(",")).join(" ") });
      return g;
    }
    if (double) {
      const o = 2.6 * scaleOf(cls), ex = bx + ux, ey = by + uy;
      const d = [1, -1].map((k) => `M ${fmt(x1 - uy * o * k)} ${fmt(y1 + ux * o * k)} L ${fmt(ex - uy * o * k)} ${fmt(ey + ux * o * k)}`).join(" ");
      setAttrs(shaft, { d });
    } else setAttrs(shaft, { x1: fmt(x1), y1: fmt(y1), x2: fmt(bx + ux), y2: fmt(by + uy) });
    setAttrs(tip, {
      points: [
        [x2, y2],
        [bx - uy * w, by + ux * w],
        [bx + uy * w, by - ux * w],
      ].map((p) => p.map(fmt).join(",")).join(" "),
    });
    return g;
  };
  return g;
}

/**
 * A hollow arrow (outline only): a SUMMARY of several arrows, e.g. a resultant ΣF⃗, never one more force.
 * update(x1, y1, x2, y2, width = 12): a fat arrow from (x1, y1) to (x2, y2).
 */
export function hollowArrow(parent, cls) {
  const g = el("g", { class: `arrow ${cls}` }, parent);
  const p = el("polygon", { class: "hollow-arrow" }, g);
  g.update = (x1, y1, x2, y2, width = 12) => {
    const w0 = width * scaleOf(cls), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    g.style.display = len < 2 ? "none" : "";
    if (len < 2) return g;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux, h = Math.min(w0 * 1.6, len * 0.6), w = w0 / 2, hw = w0;
    const bx = x2 - ux * h, by = y2 - uy * h;
    const pts = [[x1 + nx * w, y1 + ny * w], [bx + nx * w, by + ny * w], [bx + nx * hw, by + ny * hw], [x2, y2],
      [bx - nx * hw, by - ny * hw], [bx - nx * w, by - ny * w], [x1 - nx * w, y1 - ny * w]];
    setAttrs(p, { points: pts.map((q) => q.map(fmt).join(",")).join(" ") });
    return g;
  };
  return g;
}

/**
 * Circular arc arrow around (cx, cy), used for moments / rotation sense.
 * Angles in degrees, maths convention (0 = right, anticlockwise positive),
 * converted to SVG's y-down space here.
 * update(cx, cy, r, startDeg, sweepDeg): positive sweep = anticlockwise.
 */
export function arcArrow(parent, cls, { head: head0 = 14 } = {}) {
  const g = el("g", { class: `arrow ${cls}` }, parent);
  const path = el("path", { class: "arrow-shaft", fill: "none" }, g);
  const tip = el("polygon", { class: "arrow-head" }, g);
  g.update = (cx, cy, r, startDeg, sweepDeg) => {
    const head = head0 * scaleOf(cls);
    if (Math.abs(sweepDeg) < 2) { g.style.display = "none"; return g; }
    g.style.display = "";
    const rad = (d) => (d * Math.PI) / 180;
    const pt = (d) => [cx + r * Math.cos(rad(d)), cy - r * Math.sin(rad(d))];
    const dir = Math.sign(sweepDeg);
    // leave room for the head
    const headDeg = Math.min(Math.abs(sweepDeg) * 0.5, (head / r) * (180 / Math.PI));
    const end = startDeg + sweepDeg;
    const shaftEnd = end - dir * headDeg * 0.8;
    const [x0, y0] = pt(startDeg);
    const [x1, y1] = pt(shaftEnd);
    const large = Math.abs(shaftEnd - startDeg) > 180 ? 1 : 0;
    const sweepFlag = dir > 0 ? 0 : 1; // SVG y-down flips orientation
    setAttrs(path, { d: `M ${fmt(x0)} ${fmt(y0)} A ${r} ${r} 0 ${large} ${sweepFlag} ${fmt(x1)} ${fmt(y1)}` });
    // head: triangle tangent to the circle at `end`
    const [tx, ty] = pt(end);
    const [bx, by] = pt(end - dir * headDeg);
    const ux = tx - bx, uy = ty - by;
    const len = Math.hypot(ux, uy) || 1;
    const nx = -uy / len, ny = ux / len, w = head * 0.62;
    setAttrs(tip, {
      points: [[tx, ty], [bx + nx * w, by + ny * w], [bx - nx * w, by - ny * w]]
        .map((p) => p.map(fmt).join(",")).join(" "),
    });
    return g;
  };
  return g;
}

/** Little square showing a right angle at corner (x, y) between unit dirs u and v. */
export function rightAngle(parent, cls, size = 12) {
  const p = el("polyline", { class: cls, fill: "none" }, parent);
  p.update = (x, y, ux, uy, vx, vy) => {
    const a = [x + ux * size, y + uy * size];
    const b = [x + (ux + vx) * size, y + (uy + vy) * size];
    const c = [x + vx * size, y + vy * size];
    setAttrs(p, { points: [a, b, c].map((q) => q.map(fmt).join(",")).join(" ") });
    return p;
  };
  return p;
}

// Names in labels:
//   "F_x", "F_θ", "x_A", "M_{O}"  → lowered subscript
//   "vec(F)", "vec(OA)"            → an arrow drawn above (vectors always wear an arrow)
const SUB = /_(\{[^}]*\}|[A-Za-z0-9θ]+)/g;
const VEC = /vec\(([^)]*)\)/g;

/**
 * Text label with a background halo. Returns a <g class="label …"> (so it can hold the
 * vector arrows) with update(x, y, text). Hide it with style.display, restyle with class.
 */
// a label anchored at its start or end ("start" | "middle" | "end"), so it never runs into what it names, whatever the text size
export const anchor = (lbl, a) => { lbl.querySelector("text").setAttribute("text-anchor", a); return lbl; };

export function label(parent, cls = "") {
  const g = el("g", { class: `label ${cls}` }, parent);
  const t = el("text", { "text-anchor": "middle", "dominant-baseline": "middle" }, g);
  const arrows = el("g", {}, g);
  let last = null, vecRanges = [];
  g.update = (x, y, text) => {
    setAttrs(t, { x: fmt(x), y: fmt(y) });
    text = String(text);
    if (text !== last) {
      last = text;
      t.replaceChildren();
      vecRanges = [];
      let count = 0, i = 0;
      const addPlain = (str) => {
        let j = 0;
        for (const m of str.matchAll(SUB)) {
          t.append(str.slice(j, m.index));
          const subText = m[1].replace(/[{}]/g, "");
          el("tspan", { class: "sub", "baseline-shift": "sub", text: subText }, t);
          count += m.index - j + subText.length;
          j = m.index + m[0].length;
        }
        t.append(str.slice(j));
        count += str.length - j;
      };
      for (const m of text.matchAll(VEC)) {
        addPlain(text.slice(i, m.index));
        const from = count;
        addPlain(m[1]);
        vecRanges.push([from, count]);
        i = m.index + m[0].length;
      }
      addPlain(text.slice(i));
    }
    drawArrows();
    return g;
  };
  function drawArrows() {
    arrows.replaceChildren();
    for (const [a, b] of vecRanges) {
      try {
        const x0 = t.getStartPositionOfChar(a).x, x1 = t.getEndPositionOfChar(b - 1).x;
        const top = t.getExtentOfChar(a).y - 0.5;   // just above the letter: its halo must not hide a T bar
        const d = `M ${fmt(x0)} ${fmt(top)} H ${fmt(x1)} M ${fmt(x1 - 4)} ${fmt(top - 3)} L ${fmt(x1)} ${fmt(top)} L ${fmt(x1 - 4)} ${fmt(top + 3)}`;
        el("path", { d, fill: "none", stroke: "var(--bg-stage)", "stroke-width": 3, "stroke-linecap": "round" }, arrows);
        el("path", { d, fill: "none", stroke: "currentColor", "stroke-width": 1.4, "stroke-linecap": "round", "stroke-linejoin": "round" }, arrows);
      } catch { /* not rendered yet (hidden): drawn on the next update */ }
    }
  }
  return g;
}

/**
 * Keep diagram labels readable when the SVG is shrunk (phones): sets
 * --label-scale on the svg, which .label font sizes multiply by.
 */
export function autoScaleLabels(svg, { max = 1.8, strength = 0.7 } = {}) {
  const vbWidth = svg.viewBox.baseVal.width;
  const apply = () => {
    if (!svg.clientWidth) return;
    const s = Math.min(max, Math.max(1, (vbWidth / svg.clientWidth) * strength));
    svg.style.setProperty("--label-scale", s.toFixed(2));
  };
  new ResizeObserver(apply).observe(svg);
  apply();
}
