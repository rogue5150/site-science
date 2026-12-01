// How the polynomials topic writes its formulas (HTML), without any DOM (used by the scenes and by the unit tests):
// NUMBERS orange (N), the VARIABLE x green (V), and the ring of each element of the factored form (ring).
/** the variable x (green, italic); x² with "²" */
export const V = (t = "x") => `<i class="pl-var">${t}</i>`;
/** a number: a symbol (a, x₁, b…, italic) or a value (2, −1,5), orange */
export const N = (t) => `<span class="pl-num">${t}</span>`;
/** a symbol that stands for a number: N(sym("x", 1)) = x₁ in orange italic */
export const sym = (letter, sub = "") => `<i>${letter}</i>${sub === "" ? "" : `<sub>${sub}</sub>`}`;
/** the ring of an element of the factored form: k = "a" | "x" | "1" | "2" (several = nested, outer first) */
export const ring = (k, html) => [...String(k)].reverse().reduce((h, kk) => `<span class="pl-ring pl-ring-${kk}">${h}</span>`, html);


import { frac } from "../../lib/mathhtml.js";

const POW = ["", "", "²", "³", "⁴", "⁵"];
/** x, x², x³ (the variable, green) */
export const xPow = (k) => (k === 0 ? "" : V(`x${POW[k]}`));

/** a power that shows a DEGREE: only the exponent highlighted (owner, 2026-11-30: never the x nor the coefficient); faint = the
 * power usually not written (¹, ⁰), at 50 %; class mh-mark: highlight and faint parts gone once the line is no longer one of the newest */
export const degSup = (d, faint = false) => `<span class="mh-mark pl-deg pl-sup${faint ? " mh-faint-t" : ""}">${d}</span>`;
/**
 * x with its power written even when it is usually not, the exponent highlighted: x², x¹, or " x⁰" after a number (the unwritten
 * part faint) (owner, 2026-11-30): where a DEGREE is shown
 */
export const xDeg = (p) => (p === 0 ? `<span class="mh-faint"> ${V("x")}</span>${degSup(0, true)}` : V(`x${degSup(p, p === 1)}`));

/**
 * A polynomial in expanded form, from its coefficients (highest power first): 2 x³ − 3 x² − 11 x + 6 (NO dot between a
 * coefficient and its power of x, owner 2026-12-01; Playbook: a space), numbers orange,
 * x green; a coefficient 0 is left out, a coefficient 1 is not written (x³, − x). wrapNum(html, i) may wrap each number
 * (e.g. in a ring). names: the symbols a₃ · x³ + a₂ · x² + … instead of the values (letter = "a").
 */
export function polyHTML(c, num, { names = false, letter = "a", wrapNum = (h) => h, plain = false, lead = null } = {}) {
  // plain: the coefficients in the text colour (when their colour does not matter, e.g. a method about degrees);
  // lead: the leading term (the one that gives the degree) shows its exponent highlighted (xDeg)
  const NN = plain ? (t) => t : N;
  const n = c.length - 1, terms = [];
  c.forEach((k, i) => {
    const p = n - i;
    if (names) { terms.push(`${terms.length ? "+ " : ""}${wrapNum(NN(sym(letter, p)), i)}${p ? ` ${xPow(p)}` : ""}`); return; }
    if (Math.abs(k) < 1e-12) return;
    const mag = num(Math.abs(k)), one = Math.abs(Math.abs(k) - 1) < 1e-12 && p > 0;
    const isLead = lead && !terms.length;
    // the leading term, where the degree is shown: its power always written, x¹ or x⁰ faint (mh-faint) when it is not usually written
    const xp = isLead ? xDeg(p) : xPow(p);
    let body = one ? xp : `${wrapNum(NN(mag), i)}${p ? ` ${xp}` : (isLead ? xp : "")}`;
    terms.push(terms.length ? `${k < 0 ? "−" : "+"} ${body}` : `${k < 0 ? "−" : ""}${body}`);
  });
  return terms.join(" ") || NN("0");
}

/** the same, as plain text (a drop-down option): 2x³ − 3x² − 11x + 6 */
export function polyText(c, num) {
  const n = c.length - 1, terms = [];
  c.forEach((k, i) => {
    const p = n - i;
    if (Math.abs(k) < 1e-12) return;
    const one = Math.abs(Math.abs(k) - 1) < 1e-12 && p > 0;
    const body = `${one ? "" : num(Math.abs(k))}${p ? `x${POW[p]}` : ""}`;
    terms.push(terms.length ? `${k < 0 ? "−" : "+"} ${body}` : `${k < 0 ? "−" : ""}${body}`);
  });
  return terms.join(" ");
}

/** a number as a fraction when it is one (1/2, −2/3), else as num() writes it */
/** the same in HTML: a fraction with a real bar (owner, 2026-11-30: never a slanted bar in a formula); a whole number as num(v) */
export function fracHTML(v, num) {
  const t = fracText(v, num), m = /^(−?)(\d+)\/(\d+)$/.exec(t);
  return m ? `${m[1]}${frac(m[2], m[3])}` : t;
}

export function fracText(v, num) {
  for (let d = 2; d <= 12; d++) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) < 1e-9 && Math.abs(v - Math.round(v)) > 1e-9) {
      const g = (a, b) => (b ? g(b, a % b) : Math.abs(a)), k = g(n, d);
      return `${n < 0 ? "−" : ""}${Math.abs(n) / k}/${d / k}`;
    }
  }
  return num(v);
}

/**
 * A product of factors (x − r) written in INCREASING order of their roots, left to right (owner's rule, 2026-11-26:
 * (x + 3) · (x + 1) · (x − 4)); a repeated root as a power, (x − 1)². ringed(r): that factor's number in the ring of r (pink).
 */
export function factorsHTML(roots, num, { ringed = () => false } = {}) {
  const groups = [];
  for (const r of [...roots].sort((u, v) => u - v)) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(last.r - r) < 1e-9) last.k++; else groups.push({ r, k: 1 });
  }
  return groups.map(({ r, k }) => {
    const inner = N(`${r < 0 ? "+" : "−"} ${fracHTML(Math.abs(r), num)}`);
    return `(${V()} ${ringed(r) ? ring("1", inner) : inner})${k > 1 ? `<sup>${k}</sup>` : ""}`;
  }).join(" · ");
}

/**
 * x replaced by a value in a formula (a substitution): every x of the html becomes `value` (its power kept). A coefficient written
 * before x with a space only (2 x², C x: no dot in a polynomial, owner 2026-12-01) gets its "·" back, since two numbers side by
 * side must be multiplied visibly: 2 x² → 2 · (−1)².
 */
export const substitute = (html, value) => html.replace(/(\S?)( ?)<i class="pl-var">x([²³⁴⁵]?)<\/i>/g,
  (_, pre, sp, p) => `${pre}${sp && pre && !/[+−=(·-]/.test(pre) ? " · " : sp}${value}${p}`);
