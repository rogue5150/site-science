// The Horner table and the rows of the calculation of the scene "horner" (HTML, no DOM: unit-tested in tests/algebra.unit.test.js).
import { horner, quadRoots, clean } from "../../shared/polynomials/model.js";
import { V, N, sym, ring, polyHTML, fracText, fracHTML, factorsHTML } from "../../shared/polynomials/write.js";

const minusR = (r, num) => (r < 0 ? `+ ${fracHTML(-r, num)}` : `− ${fracHTML(r, num)}`);   // x − r with r < 0 reads x + |r|; 1/3 as a fraction

/**
 * Horner's scheme for p ÷ (x − r), as a table: the coefficients of p (first row), the products r · qₖ written under the next
 * coefficient (second row, in the ring of r), the sums (third row): the coefficients of q, then the remainder R (boxed).
 * names: symbols (aₖ, r · qₖ, qₖ, R), values: numbers, both: the number with its name under it.
 */
export function hornerTable(c, r, mode, num) {
  const n = c.length - 1, h = horner(c, r);
  const cell = (val, name) => (mode === "names" ? name : mode === "values" ? val : `<span class="pl-cell">${val}<small>${name}</small></span>`);
  const rName = N(sym("r")), q = (k) => N(sym("q", k));
  const row1 = c.map((k, i) => cell(N(num(k)), N(sym("a", n - i))));
  const row2 = c.map((k, i) => (i ? ring("1", cell(N(num(h.products[i])), `${rName} · ${q(n - i)}`)) : ""));
  const row3 = h.sums.map((s, i) => (i < n ? cell(N(num(s)), q(n - 1 - i)) : `<span class="pl-R">${cell(N(num(s)), N(sym("R")))}</span>`));
  const tr = (first, cells, cls = "") => `<tr class="${cls}"><td class="pl-h-r">${first}</td>${cells.map((x) => `<td>${x}</td>`).join("")}</tr>`;
  return `<table class="pl-horner">${tr("", row1)}${tr(ring("1", cell(N(num(r)), rName)), row2)}${tr("", row3, "pl-h-sum")}</table>`;
}

/** the rows under the table: p = (x − r) · q + R, the verdict (R = p(r)), and, when r is a root, the rest of the factorisation */
export function rowsOf({ c, r }, mode, num, Lb) {
  const h = horner(c, r), out = [];
  const X = V(), Rr = ring("1", N(sym("r")));
  if (mode !== "values") out.push(`p(${X}) = (${X} − ${Rr}) · q(${X}) + ${N(sym("R"))}`);
  if (mode !== "names") {
    const v = `${polyHTML(c, num)} = (${X} ${ring("1", N(minusR(r, num)))}) · (${polyHTML(h.q, num)}) ${h.R < 0 ? "−" : "+"} ${N(num(Math.abs(h.R)))}`;
    out.push(mode === "both" ? `<span class="pl-val-row">${v}</span>` : v);
  }
  const fill = (t) => t.replace("{r}", N(num(r))).replace("{R}", N(num(h.R)));
  out.push(`${N(sym("R"))} = p(${ring("1", N(num(r)))}) = ${N(num(h.R))}${h.R === 0 ? "" : " ≠ 0"}`);
  out.push(`<span class="pl-eval">⇒ ${fill(h.R === 0 ? Lb.isRoot : Lb.notRoot)}</span>`);   // a sentence, on its own row (may wrap)
  if (h.R === 0 && h.q.length === 3) {
    // q of degree 2: its roots (Δ), so p is factorised completely, or q has no real root and stays as it is (over ℝ)
    const { D, roots } = quadRoots(h.q);
    if (roots.length) {
      // every factor in increasing order of its root (owner's rule); r keeps its ring
      const lead = h.q[0] === 1 ? "" : `${N(num(h.q[0]))} · `;
      out.push(`p(${X}) = ${lead}${factorsHTML([r, ...roots.map(clean)], num, { ringed: (u) => Math.abs(u - r) < 1e-9 })}`);
    } else out.push(`<span class="pl-eval">${Lb.irreducible.replace("{D}", N(num(D)))}</span>`);
  }
  return out;
}
