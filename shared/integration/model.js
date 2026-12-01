import { compileFormula, prettyFormula } from "./formula.js";
// Integration, pure maths: the functions, their exact antiderivatives, the Riemann sums and the accumulated
// area A(x) = ∫_a^x f(t) dt. No DOM here: the scenes and the unit tests share it.

export const X_MIN = -1, X_MAX = 7;                 // the x window of every drawing
export const FREE_X = [0, 2, 4, 6];                 // the free curve passes through 4 points at these x
export const FREE_Y = [1, 3, -1, 2];                // their default heights
// the rectangle widths offered (the slider "Δx"); n = (b − a) / Δx rounded, so Δx = (b − a) / n is exact on the drawing
// Δx is ORIENTED: negative = from a to b going left (a > b), so ∫_a^b = −∫_b^a
const DX_POS = [0.02, 0.025, 0.04, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 4, 8];
export const DX_LIST = [...DX_POS.map((d) => -d).reverse(), ...DX_POS];
export const N_MAX = 200;
export const nOf = (a, b, dx) => Math.max(1, Math.min(N_MAX, Math.round((b - a) / dx)));
export const N_LIST = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50, 64, 80, 100, 128, 160, 200];
export const METHODS = ["left", "right", "mid", "trap"];

// a polynomial as its coefficients [c0, c1, c2, …]; its value and its antiderivative (constant 0)
const polyAt = (c, x) => c.reduceRight((s, k) => s * x + k, 0);
const polyInt = (c) => [0, ...c.map((k, i) => k / (i + 1))];

/** The cubic through 4 points (Lagrange), as coefficients. */
export function cubicThrough(xs, ys) {
  let c = [0, 0, 0, 0];
  xs.forEach((xi, i) => {
    // basis polynomial L_i = Π (x − x_j) / (x_i − x_j)
    let p = [1], d = 1;
    xs.forEach((xj, j) => {
      if (j === i) return;
      p = [...p.map((k) => -xj * k), 0].map((k, m) => k + (m ? p[m - 1] : 0));
      d *= xi - xj;
    });
    c = c.map((k, m) => k + (ys[i] * (p[m] || 0)) / d);
  });
  return c;
}

/**
 * The functions offered. expr(num) writes f(x) with the language's numbers; F is an antiderivative
 * (used for the exact value ∫_a^b f = F(b) − F(a)).
 */
export const FUNCS = {
  line:   { f: (x) => 0.5 * x + 1, F: (x) => 0.25 * x * x + x, expr: (n) => `f(x) = ${n(0.5)} · x + 1` },
  square: { f: (x) => (x * x) / 8, F: (x) => (x ** 3) / 24, expr: () => "f(x) = x² / 8" },
  dome:   { f: (x) => 3 - ((x - 2) ** 2) / 4, F: (x) => 2 * x + (x * x) / 2 - (x ** 3) / 12, expr: () => "f(x) = 3 − (x − 2)² / 4" },   // f(0) = 2
  cubic:  {
    f: (x) => ((x + 0.5) * (x - 3) * (x - 6.5)) / 6,
    F: (x) => (x ** 4 / 4 - 3 * x ** 3 + (14.75 * x * x) / 2 + 9.75 * x) / 6,
    expr: (n) => `f(x) = (x + ${n(0.5)}) · (x − 3) · (x − ${n(6.5)}) / 6`,
  },
  sine:   { f: (x) => 2 * Math.sin(x), F: (x) => -2 * Math.cos(x), expr: () => "f(x) = 2 · sin(x)" },
  cosine: { f: (x) => 2 * Math.cos(x), F: (x) => 2 * Math.sin(x), expr: () => "f(x) = 2 · cos(x)" },
  exp:    { f: (x) => Math.exp(x / 4), F: (x) => 4 * Math.exp(x / 4), expr: () => "f(x) = e^(x / 4)" },
  // ln exists only for x > 0: the bounds stay at x ≥ lo (0.1), the curve is drawn from just above 0
  ln:     { f: (x) => (x > 0 ? Math.log(x) : NaN), F: (x) => (x > 0 ? x * Math.log(x) - x : NaN), lo: 0.1, expr: () => "f(x) = ln(x)" },
  free:   null,                                    // built from the 4 points (funcOf)
  typed:  null,                                    // a formula typed by the student (funcOf, formula.js)
};
export const FUNC_IDS = Object.keys(FUNCS);

export const TYPED_DEFAULT = "x^2/4 - x + 1";
const typedCache = new Map();
/**
 * { f, F, expr, lo } for a function id; the free one is the cubic through the points pts (4 heights); the typed one is the formula
 * `expr` (text; when it cannot be read, the default formula).
 */
export function funcOf(id, pts = FREE_Y, expr = TYPED_DEFAULT) {
  if (id === "typed") {
    if (!typedCache.has(expr)) {
      const c = compileFormula(expr, X_MIN, X_MAX);
      typedCache.set(expr, c.ok ? { f: c.f, F: c.F, lo: c.lo, typed: expr, expr: () => `f(x) = ${prettyFormula(expr)}` } : null);
    }
    return typedCache.get(expr) || funcOf("typed", pts, TYPED_DEFAULT);
  }
  if (id !== "free") return FUNCS[id];
  const c = cubicThrough(FREE_X, pts), C = polyInt(c);
  return { f: (x) => polyAt(c, x), F: (x) => polyAt(C, x), expr: null };
}

/** The smallest x a bound can take for this function (ln: x > 0). */
export const lowest = (fn) => fn.lo ?? X_MIN;

/** Exact ∫_a^b f(x) dx. */
export const exact = (fn, a, b) => fn.F(b) - fn.F(a);

/** Where the method samples f on the strip [x0, x1]: one point (left, right, mid) or both ends (trapezoids). */
export function samples(method, x0, x1) {
  if (method === "left") return [x0];
  if (method === "right") return [x1];
  if (method === "mid") return [(x0 + x1) / 2];
  return [x0, x1];
}

/**
 * The Riemann sum (or trapezoids) of f on [a, b] with n strips.
 * Returns { dx, sum, strips: [{ x0, x1, h0, h1, xs }] } (h0 = h1 for rectangles; xs = the sample points).
 */
export function riemann(fn, a, b, n, method) {
  const dx = (b - a) / n, strips = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const x0 = a + i * dx, x1 = a + (i + 1) * dx, xs = samples(method, x0, x1);
    const h0 = method === "trap" ? fn.f(x0) : fn.f(xs[0]), h1 = method === "trap" ? fn.f(x1) : h0;
    sum += ((h0 + h1) / 2) * dx;
    strips.push({ x0, x1, h0, h1, xs });
  }
  return { dx, sum, strips };
}

/** The parts of the area above and below the x axis on [a, b] (both ≥ 0): ∫ f = above − below. */
export function areaParts(fn, a, b, steps = 2000) {
  let above = 0, below = 0;
  const h = (b - a) / steps;
  for (let i = 0; i < steps; i++) {
    // Simpson on each small step, positive and negative parts apart (exact enough: the error is at the roots only)
    const x0 = a + i * h, y0 = fn.f(x0), ym = fn.f(x0 + h / 2), y1 = fn.f(x0 + h);
    const pos = (h / 6) * (Math.max(y0, 0) + 4 * Math.max(ym, 0) + Math.max(y1, 0));
    const neg = (h / 6) * (Math.min(y0, 0) + 4 * Math.min(ym, 0) + Math.min(y1, 0));
    above += pos; below -= neg;
  }
  return { above, below };
}

/** Everything scene "area" shows, also what its exercises check. */
export function areaState({ fn: id, a, b, n, dx: dx0, method, pts, expr }) {
  n = n ?? nOf(a, b, dx0);
  const fn = funcOf(id, pts, expr), r = riemann(fn, a, b, n, method), I = exact(fn, a, b), parts = areaParts(fn, Math.min(a, b), Math.max(a, b));
  return { fn: id, a, b, n, method, dx: r.dx, S: r.sum, I, err: r.sum - I, absI: Math.abs(I), absErr: Math.abs(r.sum - I), above: parts.above, below: parts.below,
    signChange: parts.above > 1e-6 && parts.below > 1e-6, maxAbsPt: Math.max(...(pts || FREE_Y).map(Math.abs)) };
}

/** Everything scene "accumulate" shows: A(x), the strip ΔA from x to x + Δx, its rectangle f(x) · Δx, ΔA / Δx. */
export function accState({ fn: id, a, x, dx, pts, expr }) {
  const fn = funcOf(id, pts, expr), A = exact(fn, a, x), dA = exact(fn, x, x + dx), fx = fn.f(x);
  return { fn: id, a, x, dx, A, dA, fx, rect: fx * dx, ratio: dA / dx, gap: Math.abs(dA / dx - fx) };
}

/* ---------------- between two curves ---------------- */

/** Where f = g on [a, b] (sign changes of f − g, refined by bisection), in increasing order. */
export function crossings(f, g, a, b, steps = 800) {
  const d = (x) => f.f(x) - g.f(x), out = [];
  // a crossing is a change of sign of f − g between two samples where it is not zero (f = g on a whole stretch: none)
  let xl = a, dl = d(a);
  for (let i = 1; i <= steps; i++) {
    const x1 = a + ((b - a) * i) / steps, d1 = d(x1);
    if (Math.abs(d1) < 1e-12) continue;
    if (Math.abs(dl) >= 1e-12 && dl * d1 < 0) {
      let lo = xl, hi = x1;
      for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (d(lo) * d(m) <= 0) hi = m; else lo = m; }
      out.push((lo + hi) / 2);
    }
    xl = x1; dl = d1;
  }
  return out.filter((x, i, arr) => x > a + 1e-9 && x < b - 1e-9 && (i === 0 || x - arr[i - 1] > 1e-6));
}

/**
 * The integral between f and g on [a, b]: signed I = ∫ (f − g) dx, and the area A = ∫ |f − g| dx, cut at the crossings into
 * pieces where one curve is on top: on each piece ∫ (top − bottom) dx > 0. Exact (antiderivatives).
 */
export function betweenState({ f: idF, g: idG, a, b, ptsF, ptsG, exprF, exprG, mode = "signed" }) {
  const f = funcOf(idF, ptsF, exprF), g = funcOf(idG, ptsG, exprG);
  const xs = [a, ...crossings(f, g, a, b), b];
  const pieces = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i], x1 = xs[i + 1], v = exact(f, x0, x1) - exact(g, x0, x1);
    pieces.push({ x0, x1, top: v >= 0 ? "f" : "g", value: Math.abs(v), signed: v });
  }
  const I = exact(f, a, b) - exact(g, a, b);
  const above = pieces.filter((p) => p.top === "f").reduce((s, p) => s + p.value, 0);
  const below = pieces.filter((p) => p.top === "g").reduce((s, p) => s + p.value, 0);
  return { f: idF, g: idG, a, b, mode, I, absI: Math.abs(I), A: above + below, above, below, roots: xs.slice(1, -1),
    nRoots: xs.length - 2, pieces, intF: exact(f, a, b), intG: exact(g, a, b) };
}
