// The rows of the calculation of the scene "candidates" (HTML, no DOM: unit-tested in tests/algebra.unit.test.js).
import { horner, quadRoots, divisors, evalPoly } from "../../shared/polynomials/model.js";
import { V, N, sym, ring, polyHTML, fracText, fracHTML, factorsHTML } from "../../shared/polynomials/write.js";


/**
 * st = { c: p, rest: what is left to factorise, found: [roots found], last: { v, R } | null }
 * Rows: p; the candidates of what is left (± divisors of its last coefficient / divisors of its first); the last test; p as a
 * product so far (and, when what is left has degree 2, its Δ).
 */
export function rowsOf(st, mode, num, Lb) {
  const { c, rest, found, last } = st, out = [];
  const X = V(), restName = found.length ? "q" : "p";
  out.push(`p(${X}) = ${polyHTML(c, num)}`);
  if (rest.length > 1) {
    const a0 = rest[rest.length - 1], an = rest[0];
    const sym0 = N(sym("a", 0)), symn = N(sym("a", rest.length - 1));
    if (mode !== "values") out.push(`${N(sym("r"))} = ± (${Lb.divisorOf} ${sym0}) / (${Lb.divisorOf} ${symn})`);
    if (mode !== "names") {
      const v = a0 === 0 ? `${sym0} = ${N("0")} : ${N(sym("r"))} = ${N("0")}`
        : `${sym0} = ${N(num(a0))} : ${divisors(a0).map((d) => N(num(d))).join(", ")} ; ${symn} = ${N(num(an))} : ${divisors(an).map((d) => N(num(d))).join(", ")}`;
      out.push(mode === "both" ? `<span class="pl-val-row">${v}</span>` : v);
    }
  }
  if (last) {
    const r = ring("1", N(fracHTML(last.v, num)));
    out.push(`${restName}(${r}) = ${N(num(last.R))}`);
    out.push(`<span class="pl-eval">⇒ ${(last.R === 0 ? Lb.isRoot : Lb.notRoot).replace("{r}", N(fracHTML(last.v, num)))}</span>`);
  }
  // p as a product so far: (x − r₁) · … · what is left (a number at the end)
  const lead = rest.length === 1 ? `${N(num(rest[0]))} · ` : "";
  const left = rest.length > 1 ? ` · (${polyHTML(rest, num)})` : "";
  // the factors found, in increasing order of their roots (owner's rule), then what is left
  if (found.length) out.push(`p(${X}) = ${lead}${factorsHTML(found, num, { ringed: () => true })}${left}`);
  if (rest.length === 3) {
    const { D } = quadRoots(rest);
    out.push(`<span class="pl-eval">${(D < 0 ? Lb.noRealRoot : Lb.deltaRoots).replace("{D}", N(num(D)))}</span>`);
  }
  return out;
}

/** test the candidate v on what is left: { R, rest (divided when v is a root), found } */
export function testCandidate(rest, found, v) {
  const h = horner(rest, v);
  return h.R === 0 ? { R: 0, rest: h.q, found: [...found, v] } : { R: h.R, rest, found };
}

/** p is factorised as far as it goes over ℝ: nothing of degree ≥ 1 left, or a degree 2 left with Δ < 0 */
export const isDone = (rest) => rest.length === 1 || (rest.length === 3 && quadRoots(rest).D < 0);
export { evalPoly };
