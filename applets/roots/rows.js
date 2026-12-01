// The rows of the calculation of the scene "roots" (HTML, no DOM: unit-tested in tests/algebra.unit.test.js).
import { factored, clean } from "../../shared/polynomials/model.js";
import { V, N, sym, ring } from "../../shared/polynomials/write.js";

/** The calculation: p(x) with the value of x, the two factors, their signs and the rule of the zero product. */
export function rowsOf(s, num, Lb) {
  const d1 = clean(s.x - s.x1), d2 = clean(s.x - s.x2), p = clean(factored(s, s.x));
  const par = (v) => (v < 0 ? `(${num(v)})` : num(v));
  const xv = ring("x", N(par(s.x)));
  const As = ring("a", N(sym("a"))), Av = ring("a", N(num(s.a)));
  const F1 = ring("1", N(par(d1))), F2 = ring("2", N(par(d2)));
  const sign = (v) => (v > 0 ? "(+)" : v < 0 ? "(−)" : "0");
  return [
    `p(${V()}) = ${As} · (${V()} − ${ring("1", `<span class="pl-x1">${sym("x", 1)}</span>`)}) · (${V()} − ${ring("2", `<span class="pl-x2">${sym("x", 2)}</span>`)})`,
    `p(${N(num(s.x))}) = ${Av} · (${xv} − ${ring("1", `<span class="pl-x1">${par(s.x1)}</span>`)}) · (${xv} − ${ring("2", `<span class="pl-x2">${par(s.x2)}</span>`)})`,
    `= ${Av} · ${F1} · ${F2} = ${N(num(p))}`,
    `${Lb.signs} ${sign(s.a)} · ${sign(d1)} · ${sign(d2)} = ${sign(p)}`,
  ];
}
