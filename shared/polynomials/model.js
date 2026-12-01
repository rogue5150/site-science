// The model of the polynomials topic: a second-degree polynomial given by its factored form
//   p(x) = a · (x − x₁) · (x − x₂)
// and its expanded form a · x² + b · x + c, with b = −a · (x₁ + x₂) and c = a · x₁ · x₂. Pure functions, no DOM.

export const X_MIN = -6, X_MAX = 6;          // the x window of the drawings
export const A_MIN = -5, A_MAX = 5;          // a ≠ 0 (else p is not of degree 2): see clampA
export const R_MIN = -6, R_MAX = 6;          // the roots x₁, x₂ (owner 2026-11-28: room for the example −2 and 5)

/** b and c of the expanded form, from a, x₁, x₂ */
export const coeffs = ({ a, x1, x2 }) => ({ b: -a * (x1 + x2), c: a * x1 * x2 });

/** p(x) from the factored form */
export const factored = ({ a, x1, x2 }, x) => a * (x - x1) * (x - x2);

/** p(x) from the expanded form (the same number for every x: that is what the applet shows) */
export const expanded = (s, x) => { const { b, c } = coeffs(s); return s.a * x * x + b * x + c; };

/** a is never 0 (p would not be of degree 2): a value too close to 0 goes to ±0.1, on the side it came from */
export const clampA = (v) => Math.max(A_MIN, Math.min(A_MAX, Math.abs(v) < 0.1 ? (v < 0 ? -0.1 : 0.1) : v));

/** a number rounded so that floating-point noise (0.30000000000000004) never shows */
export const clean = (v) => Math.round(v * 1e9) / 1e9;

/* ---------- any degree: coefficients from the highest power down, [a₃, a₂, a₁, a₀] ---------- */

/** the product of factors: a · (x − r₁) · (x − r₂) … · (x² + p · x + q) (quad = [p, q], optional) */
export function fromFactors(a, roots = [], quad = null) {
  let c = [a];
  const times = (f) => {                                  // c · f, f also from the highest power down
    const out = new Array(c.length + f.length - 1).fill(0);
    c.forEach((u, i) => f.forEach((v, j) => { out[i + j] += u * v; }));
    c = out;
  };
  for (const r of roots) times([1, -r]);
  if (quad) times([1, quad[0], quad[1]]);
  // a root such as 2/3 is not exact in binary: the coefficients come out as 9.999999999; round away that noise
  return c.map((v) => Math.round(v * 1e6) / 1e6);
}

/** p(x) (Horner's way: fewest multiplications) */
export const evalPoly = (c, x) => c.reduce((s, k) => s * x + k, 0);

/**
 * Horner's scheme for p ÷ (x − r): the sums s (the coefficients of the quotient q, then the remainder R) and the products r · s
 * written under the next coefficient. p(x) = (x − r) · q(x) + R, and R = p(r).
 */
export function horner(c, r) {
  const sums = [], products = [null];
  c.forEach((k, i) => {
    const pr = i ? clean(r * sums[i - 1]) : null;
    if (i) products.push(pr);
    sums.push(clean(k + (pr ?? 0)));
  });
  return { products, sums, q: sums.slice(0, -1), R: sums[sums.length - 1] };
}

/** the real roots of α · x² + β · x + γ (none when Δ < 0), and Δ */
export function quadRoots([A, B, C]) {
  const D = clean(B * B - 4 * A * C);
  if (D < 0) return { D, roots: [] };
  const s = Math.sqrt(D);
  return { D, roots: [clean((-B - s) / (2 * A)), clean((-B + s) / (2 * A))].sort((u, v) => u - v) };
}

/** the positive divisors of a whole number (|n|; 0 has none we can use) */
export const divisors = (n) => { n = Math.abs(Math.round(n)); const d = []; for (let k = 1; k <= n; k++) if (n % k === 0) d.push(k); return d; };

const gcd = (u, v) => (v ? gcd(v, u % v) : Math.abs(u));

/**
 * The rational root test: a whole-coefficient polynomial's rational roots are among ± (divisors of a₀) / (divisors of aₙ).
 * Returns [{ num, den, v }] in lowest terms, sorted by value, without repeats. A root 0 (a₀ = 0) is given as { num: 0, den: 1 }.
 */
export function candidates(c) {
  const a0 = c[c.length - 1], an = c[0];
  if (a0 === 0) return [{ num: 0, den: 1, v: 0 }];
  const out = new Map();
  for (const p of divisors(a0)) for (const q of divisors(an)) for (const s of [1, -1]) {
    const g = gcd(p, q), n = (s * p) / g, d = q / g;
    out.set(`${n}/${d}`, { num: n, den: d, v: n / d });
  }
  return [...out.values()].sort((u, v) => u.v - v.v);
}

/**
 * Polynomials to work on (scenes horner, candidates): given by their factors (so the full factorisation is known), with whole
 * coefficients. The texts name them by their expanded form (written by the scene).
 */
export const PRESETS = {
  three: { a: 1, roots: [1, 2, 3] },
  mixed: { a: 1, roots: [-2, 1, 3] },
  half: { a: 2, roots: [-2, 0.5, 3] },
  third: { a: 3, roots: [-1, 1 / 3, 2] },
  double: { a: 1, roots: [-2, 1, 1] },
  complex: { a: 1, roots: [-1], quad: [0, 1] },
  complex2: { a: 2, roots: [1.5], quad: [-2, 2] },
};
export const PRESET_IDS = Object.keys(PRESETS);

/** a new random polynomial of degree 3 with whole coefficients: a · (x − r₁) · (x − r₂) · (x − m / a) */
export function randomPreset(rand = Math.random) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const a = pick([1, 1, 2, 3]), r1 = pick([-3, -2, -1, 1, 2, 3]), r2 = pick([-3, -2, -1, 1, 2, 3]), m = pick([-3, -2, -1, 1, 2, 3]);
  return { a, roots: [r1, r2, m / a].sort((u, v) => u - v) };
}

/** the window of a drawing that shows the real roots of a preset: x from 1 below the smallest to 1 above the largest (0 in it), y ± a nice range */
export function windowOf(c, roots) {
  const lo = Math.min(-1, ...roots) - 1, hi = Math.max(1, ...roots) + 1;
  const xr = [Math.floor(lo), Math.ceil(hi)];
  let m = 1;
  for (let i = 0; i <= 200; i++) m = Math.max(m, Math.abs(evalPoly(c, xr[0] + ((xr[1] - xr[0]) * i) / 200)));
  // the curve can go far up at the ends of the window: the range follows the part between the roots (+ a margin), max 40
  let mid = 1;
  const r0 = Math.min(...roots), r1 = Math.max(...roots);
  for (let i = 0; i <= 100; i++) mid = Math.max(mid, Math.abs(evalPoly(c, r0 - 0.3 + ((r1 - r0 + 0.6) * i) / 100)));
  const y = Math.min(m, Math.max(4, mid * 1.5), 40);
  const s = y <= 5 ? 1 : y <= 10 ? 2 : y <= 25 ? 5 : 10;
  return { xr, yr: [-Math.ceil(y / s) * s, Math.ceil(y / s) * s] };
}

/** a fraction num / den in lowest terms close to v (den ≤ 12), or null */
export function asFraction(v) {
  for (let d = 1; d <= 12; d++) { const n = Math.round(v * d); if (Math.abs(n / d - v) < 1e-9) return { num: n, den: d }; }
  return null;
}

/** degree of a polynomial (coefficients from the highest power down; leading zeros ignored) */
export const degree = (c) => { const i = c.findIndex((v) => Math.abs(v) > 1e-12); return i < 0 ? -Infinity : c.length - 1 - i; };

/**
 * Long division of polynomials: n = d · q + r with deg r < deg d. Coefficients from the highest power down.
 * Returns { q, r } (q = [0] when deg n < deg d; r keeps deg d − 1 + 1 coefficients, leading zeros trimmed).
 */
export function polyDivide(n, d) {
  const dd = d.slice(d.findIndex((v) => Math.abs(v) > 1e-12));
  let r = n.slice(n.findIndex((v) => Math.abs(v) > 1e-12));
  if (r.length < dd.length) return { q: [0], r };
  const q = new Array(r.length - dd.length + 1).fill(0);
  for (let i = 0; i < q.length; i++) {
    const f = clean(r[i] / dd[0]);
    q[i] = f;
    dd.forEach((v, j) => { r[i + j] = clean(r[i + j] - f * v); });
  }
  r = r.slice(q.length);
  const first = r.findIndex((v) => Math.abs(v) > 1e-12);
  return { q, r: first < 0 ? [0] : r.slice(first) };
}
