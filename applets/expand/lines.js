// The calculation of the scene "expand" (HTML, no DOM: unit-tested in tests/algebra.unit.test.js), owner 2026-11-26: two
// blocks (letters, then the values of the graph), each on two rows, their "=" aligned:
//   p(x) = a · (x − x₁) · (x − x₂) = a · [x · x + x · (−x₂) + (−x₁) · x + (−x₁) · (−x₂)]
//                                  = a · [x² − (x₁ + x₂) · x + x₁ · x₂]
//                                  = a · x² − a · (x₁ + x₂) · x + a · x₁ · x₂
//                                  = a · x² + (−a · (x₁ + x₂)) · x + a · x₁ · x₂
//                                  = a · x² + b · x + c
// Returns, per block, { factored (with "p(x) ="), products, gathered, distributed, grouped, expanded }; the scene puts them in a grid.
// Each of the five elements of the factored form (a, the x of the first bracket, −x₁, the x of the second bracket, −x₂) is
// circled in a colour of its own (`--c-track-*`, used nowhere else); every later term is circled in the colours of ALL the
// elements it is made of (nested rings), so the student sees where each element goes and what fuses into a · x², b · x, c.
// The four terms of the brackets carry data-arrow anchors (f1, f2 = first bracket; s1, s2 = second): the scene draws the
// arrows of the distribution between them (f1 → s1, f1 → s2 above the line; f2 → s1, f2 → s2 under it).
import { coeffs, clean } from "../../shared/polynomials/model.js";
import { V, N, sym } from "../../shared/polynomials/write.js";

/** the five elements, in the order they appear: key → CSS suffix of their colour and line */
export const TRACKS = ["a", "x", "m1", "y", "m2"];

/** html in nested rings, one per element (outer first) */
const ring = (keys, html) => [...(Array.isArray(keys) ? keys : [keys])].reverse().reduce((h, k) => `<span class="pl-t pl-t-${k}">${h}</span>`, html);
const anchor = (id, html) => `<span data-arrow="${id}">${html}</span>`;

export function linesOf(s, num) {
  const { a, x1, x2 } = s, { b, c } = coeffs(s);
  const X = V(), X2 = V("x²"), p = `p(${V()})`;
  const abs = (v) => num(clean(Math.abs(v)));
  const par = (v) => (v < 0 ? `(${num(clean(v))})` : num(clean(v)));        // a negative number in a product: in brackets
  const sg = (v) => (v < 0 ? "−" : "+");

  // the elements, with letters and with values
  const L = {
    a: N(sym("a")), x: X, y: X,
    m1: N(`− ${sym("x", 1)}`), m2: N(`− ${sym("x", 2)}`),               // inside the brackets
    m1p: N(`(− ${sym("x", 1)})`), m2p: N(`(− ${sym("x", 2)})`),          // in a product
  };
  // the values (owner, 2026-11-28): the roots put in AS THEY ARE, so every row matches the row with letters: − x₁ → − (−2),
  // (− x₁) → (−(−2)), x₁ + x₂ → (−2) + 5
  const Vv = {
    a: N(num(a)), x: X, y: X,
    m1: N(`− ${par(x1)}`), m2: N(`− ${par(x2)}`),
    m1p: N(`(−${par(x1)})`), m2p: N(`(−${par(x2)})`),
  };
  const line = (E, rest) => {
    const factored = `${ring("a", E.a)} · (${anchor("f1", ring("x", E.x))} ${anchor("f2", ring("m1", E.m1))}) · `
      + `(${anchor("s1", ring("y", E.y))} ${anchor("s2", ring("m2", E.m2))})`;
    // the distribution: each term of the first bracket times each term of the second (the four arrows)
    const products = `${ring("a", E.a)} · [${ring("x", E.x)} · ${ring("y", E.y)} + ${ring("x", E.x)} · ${ring("m2", E.m2p)}`
      + ` + ${ring("m1", E.m1p)} · ${ring("y", E.y)} + ${ring("m1", E.m1p)} · ${ring("m2", E.m2p)}]`;
    return { p, factored, products, ...rest };
  };
  // owner, 2026-11-26: then the products gathered, a distributed, and a, b, c. Each term in the rings of ALL its elements:
  // x² (both x), the term in x (both x, −x₁, −x₂), the number (−x₁, −x₂); with a: a too
  const sum = clean(x1 + x2), prod = clean(x1 * x2), pa = par(a);
  const X2r = (h) => ring(["x", "y"], h), Xr = (h) => ring(["x", "m1", "y", "m2"], h), Cr = (h) => ring(["m1", "m2"], h);
  const aX2 = (h) => ring(["a", "x", "y"], h), aX = (h) => ring(TRACKS, h), aC = (h) => ring(["a", "m1", "m2"], h);
  const A = N(sym("a")), P1 = N(sym("x", 1)), P2 = N(sym("x", 2));
  const letters = {
    gathered: `${ring("a", A)} · [${X2r(X2)} − ${Xr(`(${P1} + ${P2}) ${X}`)} + ${Cr(`${P1} · ${P2}`)}]`,
    distributed: `${aX2(`${A} ${X2}`)} − ${aX(`${A} · (${P1} + ${P2}) ${X}`)} + ${aC(`${A} · ${P1} · ${P2}`)}`,
    // the coefficients put in brackets before naming them b and c (owner, 2026-11-27): + (−a · (x₁ + x₂)) · x
    grouped: `${aX2(`${A} ${X2}`)} + ${aX(`(−${A} · (${P1} + ${P2})) ${X}`)} + ${aC(`${A} · ${P1} · ${P2}`)}`,
    expanded: `${aX2(`${A} ${X2}`)} + ${aX(`${N(sym("b"))} ${X}`)} + ${aC(N(sym("c")))}`,
  };
  const Av = N(num(a)), Ap = N(pa), V1 = N(par(x1)), V2 = N(par(x2));
  const values = {
    gathered: `${ring("a", Av)} · [${X2r(X2)} − ${Xr(`(${V1} + ${V2}) ${X}`)} + ${Cr(`${V1} · ${V2}`)}]`,
    distributed: `${aX2(`${Av} ${X2}`)} − ${aX(`${Ap} · (${V1} + ${V2}) ${X}`)} + ${aC(`${Ap} · ${V1} · ${V2}`)}`,
    grouped: `${aX2(`${Av} ${X2}`)} + ${aX(`(−${Ap} · (${V1} + ${V2})) ${X}`)} + ${aC(`${Ap} · ${V1} · ${V2}`)}`,
    expanded: `${aX2(`${Av} ${X2}`)} ${sg(b)} ${aX(`${N(abs(b))} ${X}`)} ${sg(c)} ${aC(N(abs(c)))}`,
  };
  // the values block starts with the simplified factored form (owner, 2026-11-28): p(x) = 4 · (x + 2) · (x − 5); the next row
  // puts the roots in as they are, x − (−2), and the calculation goes on from there
  const simple = `${ring("a", Av)} · (${X} ${ring("m1", N(`${x1 < 0 ? "+" : "−"} ${abs(x1)}`))}) · (${X} ${ring("m2", N(`${x2 < 0 ? "+" : "−"} ${abs(x2)}`))})`;
  return { letters: line(L, letters), values: { ...line(Vv, values), simple } };
}
