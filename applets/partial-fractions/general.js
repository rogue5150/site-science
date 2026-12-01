// Partial fractions for ANY denominator made of real roots (simple or repeated) and factors of degree 2 without real root
// (owner, 2026-11-30: (x − a) · (x − b)³ and (x − a)² · (x² + p · x + q)). Pure maths, no HTML: the model the frames are drawn from.
//   ex = { n: [...], factors: [{ r: -1, m: 1 }, { r: 1, m: 3 }] }   or   [{ r: 1, m: 2 }, { quad: [1, 0, 1] }]
// The bases are in increasing order of their roots (owner's rule), a factor of degree 2 last. The leading coefficient of D is 1.
import { polyDivide, degree, evalPoly, clean } from "../../shared/polynomials/model.js";

export const mul = (a, b) => { const o = new Array(a.length + b.length - 1).fill(0); a.forEach((u, i) => b.forEach((v, j) => { o[i + j] += u * v; })); return o; };
export const pow = (p, k) => { let o = [1]; for (let i = 0; i < k; i++) o = mul(o, p); return o; };
/** the coefficient of x^k (k from 0) of p (highest power first) */
export const coefAt = (p, k) => (k < p.length ? p[p.length - 1 - k] : 0);
/** the letters of the unknowns: D is skipped (D(x) is the denominator) */
export const LETTERS = ["A", "B", "C", "E", "F", "G", "H", "K"];

/** the polynomial of a base: (x − r) or the factor of degree 2 */
export const basePoly = (b) => (b.quad ? b.quad : [1, -b.r]);

/** Solve M · u = v (Gaussian elimination, partial pivoting); null when it has no single solution */
export function solveLinear(M, v) {
  const n = M[0]?.length ?? 0, A = M.map((row, i) => [...row, v[i]]);
  let r = 0; const where = new Array(n).fill(-1);
  for (let c = 0; c < n && r < A.length; c++) {
    let p = r; for (let i = r; i < A.length; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
    if (Math.abs(A[p][c]) < 1e-12) continue;
    [A[r], A[p]] = [A[p], A[r]];
    for (let i = 0; i < A.length; i++) if (i !== r) { const f = A[i][c] / A[r][c]; for (let j = c; j <= n; j++) A[i][j] -= f * A[r][j]; }
    where[c] = r; r++;
  }
  if (where.some((w) => w < 0)) return null;
  return where.map((w, c) => clean(A[w][n] / A[w][c]));
}
/** the rank of a set of rows (how many unknowns they fix) */
export function rank(M) {
  const A = M.map((r) => [...r]); let rk = 0;
  for (let c = 0; c < (A[0]?.length ?? 0) && rk < A.length; c++) {
    let p = rk; for (let i = rk; i < A.length; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
    if (Math.abs(A[p][c]) < 1e-12) continue;
    [A[rk], A[p]] = [A[p], A[rk]];
    for (let i = rk + 1; i < A.length; i++) { const f = A[i][c] / A[rk][c]; for (let j = c; j < A[i].length; j++) A[i][j] -= f * A[rk][j]; }
    rk++;
  }
  return rk;
}

/** Everything about one example: D, the division, the fractions, the unknowns with their polynomials, their values */
export function model(ex) {
  const bases = ex.factors.map((f) => (f.quad ? { quad: f.quad, m: 1 } : { r: f.r, m: f.m || 1 }));
  const d = bases.reduce((p, b) => mul(p, pow(basePoly(b), b.m)), [1]);
  const proper = degree(ex.n) < degree(d);
  const { q, r } = polyDivide(ex.n, d);
  const R = proper ? ex.n : r;
  // the fractions: one per power of a root, one per factor of degree 2 (its numerator of degree 1: two unknowns)
  const fractions = [], unknowns = [];
  let li = 0;
  bases.forEach((b, bi) => {
    for (let j = 1; j <= b.m; j++) {
      const rest = bases.reduce((p, c, ci) => mul(p, pow(basePoly(c), ci === bi ? c.m - j : c.m)), [1]);   // D ÷ (base)^j
      if (b.quad) {
        const lx = LETTERS[li++], l1 = LETTERS[li++];
        fractions.push({ base: bi, pow: j, letters: [lx, l1], rest });
        unknowns.push({ L: lx, frac: fractions.length - 1, P: mul([1, 0], rest) }, { L: l1, frac: fractions.length - 1, P: rest });
      } else {
        const L = LETTERS[li++];
        fractions.push({ base: bi, pow: j, letters: [L], rest });
        unknowns.push({ L, frac: fractions.length - 1, P: rest });
      }
    }
  });
  // the identity R(x) = Σ u · P_u(x): one equation per power of x (deg D of them)
  const n = degree(d);
  const eqs = Array.from({ length: n }, (_, k) => ({ k, coefs: unknowns.map((u) => clean(coefAt(u.P, k))), rhs: clean(coefAt(R, k)) }));
  const values = solveLinear(eqs.map((e) => e.coefs), eqs.map((e) => e.rhs));
  const roots = bases.filter((b) => !b.quad).map((b) => b.r);
  return { n: ex.n, d, q, R, proper, degN: degree(ex.n), degD: n, bases, fractions, unknowns, eqs, values, roots };
}

/** a polynomial (real coefficients) at a complex z = [re, im] */
export const cEval = (p, [a, b]) => p.reduce(([re, im], c) => [re * a - im * b + c, re * b + im * a], [0, 0]).map(clean);
/** the complex root with a positive imaginary part of a factor of degree 2 without real root */
export const quadRoot = ([A, B, C]) => [clean(-B / (2 * A)), clean(Math.sqrt(4 * A * C - B * B) / (2 * A))];

/** The value equation at x = x0: Σ P_u(x0) · u = R(x0) */
export const valueEq = (m, x0) => ({ x0, coefs: m.unknowns.map((u) => clean(evalPoly(u.P, x0))), rhs: clean(evalPoly(m.R, x0)) });

/** The equations each way of finding the constants uses, in order (owner, 2026-11-30: three ways, the student chooses):
 *   "roots"  x = each root (one constant each), then the coefficients still needed (the highest powers, then the constant term…)
 *   "values" x = each root, then other simple values (0, 2, −2, 3…) until every constant is fixed
 *   "coefs"  the coefficients of every power of x */
export function plan(m, way = "roots") {
  const rootEqs = way === "coefs" ? [] : m.roots.map((r) => ({ type: "root", ...valueEq(m, r) }));
  const rows = rootEqs.map((e) => e.coefs);
  const extra = [];
  const enough = () => rank(rows) >= m.unknowns.length;
  if (way === "values") {
    // a factor of degree 2 without real root: its complex root makes it zero (owner, 2026-12-01: x = i cancels x² + 1); one
    // complex equation = two real ones (the real parts, the imaginary parts)
    m.bases.forEach((b, bi) => {
      if (!b.quad || enough()) return;
      const z = quadRoot(b.quad), R = cEval(m.R, z), P = m.unknowns.map((u) => cEval(u.P, z));
      const re = { coefs: P.map((v) => v[0]), rhs: R[0] }, im = { coefs: P.map((v) => v[1]), rhs: R[1] };
      rows.push(re.coefs, im.coefs);
      extra.push({ type: "complex", z, base: bi, re, im });
    });
    for (const x0 of [0, 2, -2, 3, -3, 4, -4]) {
      if (enough()) break;
      if (m.roots.includes(x0)) continue;
      const e = valueEq(m, x0);
      if (rank([...rows, e.coefs]) > rank(rows)) { rows.push(e.coefs); extra.push({ type: "value", ...e }); }
    }
  } else if (way === "coefs") {
    for (let k = m.degD - 1; k >= 0; k--) extra.push({ type: "coef", ...m.eqs[k] });
  } else {
    // after the roots, the coefficient with the FEWEST unknowns still to find (ties: the highest power), one at a time, until
    // every constant is fixed; an equation with one unknown fixes it for the next choices
    const known = new Set(rootEqs.flatMap((e) => e.coefs.flatMap((c, i) => (c && e.coefs.filter(Boolean).length === 1 ? [i] : []))));
    const left = (e) => e.coefs.filter((c, i) => c && !known.has(i)).length;
    const used = new Set();
    while (!enough()) {
      const cands = m.eqs.filter((e) => !used.has(e.k) && left(e) > 0 && rank([...rows, e.coefs]) > rank(rows));
      if (!cands.length) break;
      const best = Math.min(...cands.map(left));
      const e = cands.filter((c) => left(c) === best).sort((a, b) => b.k - a.k)[0];
      // the other powers the student could have chosen (a different number of unknowns: more, or none left), for the question
      const others = m.eqs.filter((o) => !used.has(o.k) && o.k !== e.k && left(o) !== best).map((o) => o.k);
      used.add(e.k); rows.push(e.coefs); extra.push({ type: "coef", ...e, others });
      if (best === 1) e.coefs.forEach((c, i) => { if (c) known.add(i); });
    }
  }
  return { rootEqs, extra };
}
