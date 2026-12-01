// The three situations of the energy applet: a cfg each for the shared engine (energy.js).
import { el, label, arcArrow } from "../../lib/svg.js";
import { createEnergyScene } from "./energy.js";
import { anchor } from "../../lib/svg.js";
import { G, TRACK, LAUNCHER, trackHeight, simulateTrack, simulatePendulum, simulateLauncher } from "./physics.js";

const deg = (r) => (r * 180) / Math.PI;
const dim = (g, x1, y1, x2, y2, cls = "c-distance") => {
  el("line", { class: `line-thin ${cls}`, x1, y1, x2, y2 }, g);
  const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * 5, ny = (dx / l) * 5;
  for (const [x, y] of [[x1, y1], [x2, y2]]) el("line", { class: `line-thin ${cls}`, x1: x - nx, y1: y - ny, x2: x + nx, y2: y + ny }, g);
};
const zigzag = (x0, y0, x1, y1, n, w) => {
  const pts = [[x0, y0]], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  for (let i = 1; i < n; i++) { const f = i / n, s = i % 2 ? 1 : -1; pts.push([x0 + dx * f + nx * w * s, y0 + dy * f + ny * w * s]); }
  pts.push([x1, y1]);
  return pts.map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ");
};
// a force along the motion (or against it), drawn in px from the object's centre
const along = (s, sign) => (s.v > 0.05 ? { dx: (sign * s.vx) / s.v, dy: (-sign * s.vy) / s.v } : null);
const ruler = (g, x, y0, yOf, max, step, U, ts) => {
  el("line", { class: "line-thin c-guide", x1: x, y1: y0, x2: x, y2: yOf(max) }, g);
  for (let h = step; h <= max + 1e-9; h += step) {
    el("line", { class: "line-thin c-guide", x1: x - 4, y1: yOf(h), x2: x, y2: yOf(h) }, g);
    anchor(label(g, "small c-muted"), "end").update(x - 6, yOf(h), U.n(h, "length", step < 1 ? 1 : 0));
  }
  anchor(label(g, "small c-muted"), "start").update(x + 6, yOf(max) - 2, `y ${U.u("length")}`);
};

// the zero level of U_G (h = 0): a dashed line across, and its height y_0 above the base (ground or lowest point)
const zeroLevel = (g, yBase, yRef, x1, x2, p, show, tag, U, ts, xDim = x2 - 4) => {
  el("line", { class: "line-thin dashed c-weight", x1, y1: yRef, x2, y2: yRef }, g);
  anchor(label(g, "small c-weight"), "end").update(x2, yRef - 9 * ts * 0.7, "h = 0");
  if (show.yRef && p.yRef > 0.01) {
    dim(g, xDim, yBase, xDim, yRef);
    anchor(label(g, "small c-distance"), "end").update(xDim - 6, yRef + (yBase - yRef) / 4, tag("y_0", U.q(p.yRef, "length", 1)));
  }
};
const yRefSlider = (max) => ({ key: "yRef", min: 0, max, step: 0.1, def: 0, dim: "length", dec: 1, name: "y_0", check: true });

/* ---------------- track ---------------- */
const TK = 64, TRACK_H = 340, TGY = TRACK_H - 30;
export const trackCfg = {
  id: "track", sceneH: TRACK_H, spring: true, motor: true, legend: [300, 26],
  sliders: [
    { key: "m", min: 1, max: 5, step: 0.5, def: 2, dim: "mass", dec: 1, name: "m" },
    { key: "hTop", min: 1, max: 4, step: 0.1, def: 3, dim: "length", dec: 1, name: "h_0" },
    { key: "v0", min: 0, max: 5, step: 0.5, def: 0, dim: "velocity", dec: 1, name: "v_0" },
    { key: "F", min: 0, max: 100, step: 5, def: 0, dim: "force", dec: 0, name: "F", check: true },
    { key: "mu", min: 0, max: 0.6, step: 0.05, def: 0, dim: "none", dec: 2, name: "μ", check: true },
    { key: "k", min: 100, max: 2000, step: 50, def: 800, dim: "stiffness", dec: 0, name: "k" },
    yRefSlider(4),
  ],
  simulate: (p) => simulateTrack(p),
  world: () => ({ X: (x) => 58 + x * TK, Y: (y) => TGY - y * TK }),
  anchorPx: (s, w) => [w.X(s.x), w.Y(s.y) - 15],
  friction: (p) => ({ f: p.mu * p.m * G, row: (U, g) => `f = μ · m · g = ${U.n(p.mu, "none", 2)} · ${U.n(p.m, "mass", 1)} · ${g} <span class="result">= ${U.n(p.mu * p.m * G, "force", 2)} <span class="unit">${U.u("force")}</span></span>` }),
  forces(s, p) {
    const out = [];
    // beside the velocity, on the upper side of the track (the motor pushes along the motion)
    const up = (d) => { let nx = d.dy, ny = -d.dx; if (ny > 0) { nx = -nx; ny = -ny; } return { ox: nx * 18, oy: ny * 18 }; };
    if (s.motor) { const d = along(s, 1); if (d) out.push({ key: "F", cls: "c-force", name: "vec(F_mot)", mag: p.F, ...d, ...up(d) }); }
    if (s.rough) { const d = along(s, -1); if (d) out.push({ key: "mu", cls: "c-bending", name: "vec(F_frott)", mag: p.mu * p.m * G, ...d, ...up(d) }); }
    return out;
  },
  draw(g, { A, B, p, world: w, show, tag, U, L, ts }) {
    const { X, Y } = w, T = TRACK;
    el("line", { class: "ground", x1: 10, y1: TGY, x2: 790, y2: TGY }, g);
    anchor(label(g, "small c-muted"), "end").update(788, TGY + 14, L.ground);
    ruler(g, 40, TGY, Y, 4, 1, U, ts);
    zeroLevel(g, TGY, Y(p.yRef), 60, 788, p, show, tag, U, ts, X(9.05));   // y_0 between the rough zone and the spring
    // the track
    const pts = [];
    for (let i = 0; i <= 120; i++) { const x = T.x0 + ((T.wall - T.x0) * i) / 120; pts.push(`${X(x).toFixed(1)},${Y(trackHeight(x, p.hTop)).toFixed(1)}`); }
    el("polygon", { class: "en-ground-fill", points: `${pts.join(" ")} ${X(T.wall)},${TGY} ${X(T.x0)},${TGY}` }, g);
    el("polyline", { class: "en-track", points: pts.join(" "), fill: "none" }, g);
    // motor zone, rough zone (faint when switched off)
    const yl = Y(T.hLow);
    el("rect", { class: "en-motor", x: X(T.motor[0]), y: yl - 7, width: X(T.motor[1]) - X(T.motor[0]), height: 7, opacity: p.F > 0 ? 1 : 0.3 }, g);
    label(g, "small c-force").update((X(T.motor[0]) + X(T.motor[1])) / 2, TGY + 10 * ts * 0.8, L.motorZone);
    el("rect", { class: "en-rough", x: X(T.rough[0]), y: yl, width: X(T.rough[1]) - X(T.rough[0]), height: 8, opacity: p.mu > 0 ? 1 : 0.3 }, g);
    label(g, "small c-bending").update((X(T.rough[0]) + X(T.rough[1])) / 2, TGY + 10 * ts * 0.8, L.roughZone);
    // wall and spring (pushed by the cart at B)
    el("rect", { class: "body", x: X(T.wall), y: yl - 70, width: 12, height: 70 }, g);
    const free = Math.min(T.wall - 0.1, Math.max(T.springFree, B.x + T.half));
    el("polyline", { class: "en-spring", points: zigzag(X(T.wall), yl - 22, X(free), yl - 22, 10, 9), fill: "none" }, g);
    el("line", { class: "en-spring-plate", x1: X(free), y1: yl - 36, x2: X(free), y2: yl - 8 }, g);
    if (show.heights) {
      for (const [s, n, row] of [[A, "A", 0], [B, "B", 1]]) {
        if (s.c > 0.002) {
          const yy = yl - 52 - row * 16 * ts * 0.7;
          el("line", { class: "line-thin dotted c-guide", x1: X(T.springFree), y1: yl - 8, x2: X(T.springFree), y2: yy }, g);
          dim(g, X(T.springFree), yy, X(T.springFree + s.c), yy);
          anchor(label(g, "small c-distance"), "end").update(X(T.springFree) - 4, yy, tag(`x_${n}`, U.q(s.c, "length", 3)));
        }
      }
    }
    // cart at A (ghost) and at B
    for (const [s, n, ghost] of [[A, "A", true], [B, "B", false]]) {
      const x = X(s.x), y = Y(s.y);
      const sl = (trackHeight(s.x + 0.01, p.hTop) - trackHeight(s.x - 0.01, p.hTop)) / 0.02;
      const cg = el("g", { transform: `rotate(${(-deg(Math.atan(sl))).toFixed(2)} ${x} ${y})` }, g);
      el("rect", { class: ghost ? "en-ghost" : "body", x: x - T.half * TK, y: y - 28, width: 2 * T.half * TK, height: 24, rx: 5 }, cg);
      if (!ghost) {
        for (const dx of [-11, 11]) el("circle", { class: "c-object solid", cx: x + dx, cy: y - 3, r: 4 }, cg);
        label(cg, "small c-muted").update(x, y - 16, "m");
      }
      label(g, "c-pivot").update(x, y - 56 - 6 * ts, n);
      if (show.heights && Math.abs(s.h) > 0.01) {
        const hx = x + T.half * TK + 8, yr = Y(p.yRef);
        dim(g, hx, yr, hx, y);
        anchor(label(g, "small c-distance"), "start").update(hx + 5, (yr + y) / 2, tag(`h_${n}`, U.q(s.h, "length", 2)));
      }
    }
  },
};

/* ---------------- pendulum ---------------- */
const PK = 90, PEN_H = 340, PIV = { x: 400, y: 36 };
export const pendulumCfg = {
  id: "pendulum", sceneH: PEN_H, spring: false, motor: false, legend: [40, 26],
  sliders: [
    { key: "m", min: 0.5, max: 5, step: 0.5, def: 1, dim: "mass", dec: 1, name: "m" },
    { key: "L", min: 1, max: 3, step: 0.1, def: 2.5, dim: "length", dec: 1, name: "L", check: true },
    { key: "theta0", min: 10, max: 90, step: 1, def: 60, dim: "angle", dec: 0, name: "θ_0", check: true },
    { key: "f", min: 0, max: 2, step: 0.1, def: 0, dim: "force", dec: 1, name: "f", check: true },
    yRefSlider(3),
  ],
  simulate: (p) => simulatePendulum(p),
  world: () => ({ X: (x) => PIV.x + x * PK, Y: (y) => PIV.y - y * PK }),
  anchorPx: (s, w) => [w.X(s.x), w.Y(s.y)],
  friction: (p) => ({ f: p.f }),
  forces(s, p) {
    const d = p.f > 0 && s.rough ? along(s, -1) : null;
    return d ? [{ key: "f", cls: "c-bending", name: "vec(F_frott)", mag: p.f, ...d, ox: 0, oy: 0 }] : [];
  },
  draw(g, { A, B, p, world: w, show, tag, U, L, ts }) {
    const { X, Y } = w;
    el("rect", { class: "body", x: PIV.x - 40, y: PIV.y - 14, width: 80, height: 10 }, g);
    el("circle", { class: "c-pivot solid", cx: PIV.x, cy: PIV.y, r: 4 }, g);
    const yLow = Y(-p.L), y0 = Y(-p.L + p.yRef);
    el("line", { class: "line-thin dotted c-guide", x1: 60, y1: yLow, x2: 788, y2: yLow }, g);
    anchor(label(g, "small c-muted"), "start").update(62, yLow + 9 * ts * 0.7, L.ground);
    zeroLevel(g, yLow, y0, 60, 788, p, show, tag, U, ts);
    // release angle θ₀: from the vertical (dotted), on the bisector
    if (show.theta0) {
      el("line", { class: "line-thin dotted c-angle", x1: PIV.x, y1: PIV.y, x2: PIV.x, y2: PIV.y + 90 }, g);
      arcArrow(g, "thin c-angle", { head: 7 }).update(PIV.x, PIV.y, 60, -90, p.theta0);
      const m = ((-90 + p.theta0 / 2) * Math.PI) / 180;
      label(g, "small c-angle").update(PIV.x + Math.cos(m) * (74 + 6 * ts), PIV.y - Math.sin(m) * (74 + 6 * ts), tag("θ_0", U.q(p.theta0, "angle", 0)));
    }
    for (const [s, n, ghost] of [[A, "A", true], [B, "B", false]]) {
      const x = X(s.x), y = Y(s.y);
      el("line", { class: ghost ? "line-thin dashed c-object" : "en-string", x1: PIV.x, y1: PIV.y, x2: x, y2: y }, g);
      el("circle", { class: ghost ? "en-ghost" : "body", cx: x, cy: y, r: 13 }, g);
      if (!ghost) label(g, "small c-muted").update(x, y, "m");
      // the point's name outside the ball, on the line from the pivot (never on the arrows, which are tangent)
      const rl = Math.hypot(x - PIV.x, y - PIV.y) || 1;
      label(g, "c-pivot").update(x + ((x - PIV.x) / rl) * (24 + 6 * ts), y + ((y - PIV.y) / rl) * (24 + 6 * ts), n);
      if (show.heights && Math.abs(s.h) > 0.01) {
        const hx = x + (s.x >= 0 ? 1 : -1) * 20;
        dim(g, hx, y0, hx, y);
        anchor(label(g, "small c-distance"), s.x >= 0 ? "start" : "end").update(hx + (s.x >= 0 ? 5 : -5), (y0 + y) / 2, tag(`h_${n}`, U.q(s.h, "length", 2)));
      }
      if (!ghost && show.L) {
        const mx = (PIV.x + x) / 2, my = (PIV.y + y) / 2, l = Math.hypot(x - PIV.x, y - PIV.y) || 1;
        const nx = -(y - PIV.y) / l, ny = (x - PIV.x) / l, side = nx > 0 ? 1 : -1;
        anchor(label(g, "small c-distance"), side > 0 ? "start" : "end").update(mx + nx * 10 * side * side + side * 4, my + ny * 10, tag("L", U.q(p.L, "length", 1)));
      }
    }
  },
};

/* ---------------- vertical launcher ---------------- */
const LAU_H = 380, LGY = LAU_H - 30, LX = 420, BALL = 13;
export const launcherCfg = {
  id: "launcher", sceneH: LAU_H, spring: true, motor: false, legend: [150, 26],
  sliders: [
    { key: "m", min: 0.2, max: 1, step: 0.05, def: 0.5, dim: "mass", dec: 2, name: "m" },
    { key: "k", min: 50, max: 500, step: 10, def: 300, dim: "stiffness", dec: 0, name: "k" },
    { key: "x0", min: 0.05, max: 0.25, step: 0.01, def: 0.15, dim: "length", dec: 2, name: "x_0", check: true },
    { key: "f", min: 0, max: 1, step: 0.05, def: 0, dim: "force", dec: 2, name: "f", check: true },
    yRefSlider(2),
  ],
  simulate: (p) => simulateLauncher(p),
  world(p, samples) {
    const top = Math.max(1, ...samples.map((s) => s.h)) + 0.25;
    const k = Math.min(180, (LGY - 50) / top);
    return { k, top, X: (x) => LX + x * k, Y: (y) => LGY - y * k };
  },
  anchorPx: (s, w) => [LX, w.Y(s.y) - BALL],
  friction: (p) => ({ f: p.f }),
  forces(s, p) {
    const d = p.f > 0 && s.rough ? along(s, -1) : null;
    return d ? [{ key: "f", cls: "c-bending", name: "vec(F_frott)", mag: p.f, ...d, ox: -22, oy: 0 }] : [];
  },
  draw(g, { A, B, p, world: w, show, tag, U, L, ts }) {
    const { Y } = w;
    el("line", { class: "ground", x1: 10, y1: LGY, x2: 790, y2: LGY }, g);
    anchor(label(g, "small c-muted"), "end").update(788, LGY + 14, L.ground);
    const step = w.top > 6 ? 2 : w.top > 2.5 ? 1 : 0.5;
    ruler(g, 60, LGY, Y, Math.floor((w.top - 0.1) / step) * step, step, U, ts);
    zeroLevel(g, LGY, Y(p.yRef), 80, 788, p, show, tag, U, ts);
    // the tube and the spring under the ball at B
    el("rect", { class: "en-tube", x: LX - 26, y: Y(LAUNCHER.rest + 0.15), width: 52, height: LGY - Y(LAUNCHER.rest + 0.15) }, g);
    const topY = Y(Math.min(LAUNCHER.rest, B.y));
    el("polyline", { class: "en-spring", points: zigzag(LX, LGY, LX, topY, 12, 14), fill: "none" }, g);
    el("line", { class: "en-spring-plate", x1: LX - 18, y1: topY, x2: LX + 18, y2: topY }, g);
    el("line", { class: "line-thin dotted c-guide", x1: LX - 40, y1: Y(LAUNCHER.rest), x2: LX + 70, y2: Y(LAUNCHER.rest) }, g);
    if (show.x0 || show.heights) {
      for (const [s, n, col] of [[A, "A", 0], [B, "B", 1]]) {
        if (s.c > 0.002 && (show.heights || (n === "A" && show.x0))) {
          const x = LX + 46 + col * 40;
          dim(g, x, Y(LAUNCHER.rest), x, Y(LAUNCHER.rest - s.c));
          anchor(label(g, "small c-distance"), "start").update(x + 5, Y(LAUNCHER.rest - s.c / 2), tag(`x_${n}`, U.q(s.c, "length", 3)));
        }
      }
    }
    for (const [s, n, ghost] of [[A, "A", true], [B, "B", false]]) {
      const y = Y(s.y) - BALL;
      el("circle", { class: ghost ? "en-ghost" : "body", cx: LX, cy: y, r: BALL }, g);
      if (!ghost) label(g, "small c-muted").update(LX, y, "m");
      anchor(label(g, "c-pivot"), n === "A" ? "end" : "start").update(LX + (n === "A" ? -32 : 32), y, n);
      if (show.heights && Math.abs(s.h) > 0.01) {
        const hx = n === "A" ? LX - 90 : LX - 60, yr = Y(p.yRef);
        el("line", { class: "line-thin dotted c-guide", x1: hx, y1: Y(s.y), x2: LX - BALL, y2: Y(s.y) }, g);
        dim(g, hx, yr, hx, Y(s.y));
        anchor(label(g, "small c-distance"), "end").update(hx - 4, (yr + Y(s.y)) / 2, tag(`h_${n}`, U.q(s.h, "length", 2)));
      }
    }
  },
};

export const SCENES = { track: trackCfg, pendulum: pendulumCfg, launcher: launcherCfg };
export const createScene = (id) => (args) => createEnergyScene(args, SCENES[id]);
