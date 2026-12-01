// The rows of the calculation of the scene "complex" (HTML, no DOM: unit-tested in tests/algebra.unit.test.js).
import { clean } from "../../shared/polynomials/model.js";
import { V, N, sym, ring, polyHTML } from "../../shared/polynomials/write.js";

/** p(x) = a · [(x − α)² + β²], its expanded form, Δ, and its factorisation over ℂ with z₁ = α + i · β, z₂ = α − i · β */
export function rowsOf({ a, alpha, beta }, mode, num, Lb) {
  const X = ring("x", V()), I = N("<i>i</i>");
  const As = ring("a", N(sym("a"))), Av = ring("a", N(num(a)));
  const al = N("α"), be = N("β");
  const xa = (v) => `${X} ${v < 0 ? "+" : "−"} ${N(num(Math.abs(v)))}`;      // x − α with α < 0 reads x + |α|
  const b = clean(-2 * a * alpha), c = clean(a * (alpha * alpha + beta * beta)), D = clean(b * b - 4 * a * c);
  const z = (k, s, par = false) => ring(k, N(`${par ? "(" : ""}${num(alpha)} ${s} ${num(beta)} · <i>i</i>${par ? ")" : ""}`));   // in a factor: in brackets
  const rows = [
    [`p(${V()}) = ${As} · [(${X} − ${al})² + ${be}²]`, `p(${V()}) = ${Av} · [(${xa(alpha)})² + ${N(num(beta))}²]`],
    [`= ${As} · ${V("x²")} − ${N("2")} · ${As} · ${al} · ${V()} + ${As} · (${al}² + ${be}²)`, `= ${polyHTML([a, b, c], num)}`],
    [`Δ = ${N(sym("b"))}² − ${N("4")} · ${N(sym("a"))} · ${N(sym("c"))} = −${N("4")} · ${N(sym("a"))}² · ${be}²`,
      `Δ = ${N(num(D))} ${D < 0 ? `&lt; 0 ⇒ ${Lb.noReal}` : `= 0 ⇒ ${Lb.double}`}`],
    [`(${X} − ${al})² + ${be}² = (${X} − ${al})² − (${I} · ${be})²   <span class="pl-eval">(${I}² = −1)</span>`,
      `(${xa(alpha)})² + ${N(num(beta))}² = (${xa(alpha)})² − (${N(num(beta))} · ${I})²`],
    [`= (${X} − ${al} − ${I} · ${be}) · (${X} − ${al} + ${I} · ${be})`,
      `= (${xa(alpha)} − ${N(num(beta))} · ${I}) · (${xa(alpha)} + ${N(num(beta))} · ${I})`],
    [`p(${V()}) = ${As} · (${X} − ${ring("1", N("<i>z</i><sub>1</sub>"))}) · (${X} − ${ring("2", N("<i>z</i><sub>2</sub>"))})`,
      `p(${V()}) = ${Av} · (${X} − ${z("1", "+", true)}) · (${X} − ${z("2", "−", true)})`],
    [`${ring("1", N("<i>z</i><sub>1</sub>"))} = ${al} + ${I} · ${be} ; ${ring("2", N("<i>z</i><sub>2</sub>"))} = ${al} − ${I} · ${be}`,
      `${N("<i>z</i><sub>1</sub>")} = ${z("1", "+")} ; ${N("<i>z</i><sub>2</sub>")} = ${z("2", "−")}`],
  ];
  const out = [];
  rows.forEach(([sy, va]) => {
    if (mode !== "values") out.push(sy);
    if (mode !== "names") out.push(mode === "both" ? `<span class="pl-val-row">${va}</span>` : va);
  });
  return out;
}
