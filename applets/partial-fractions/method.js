// The method "partial fractions" as DATA for the method player (lib/method.js): its flowchart (nodes, links, questions), and the
// lines of each node, one per Next, written under the ones before (pieces with a key travel down from their last place above:
// lib/morph.js); the board is wiped only at a significant step (clear: true: the question, the division, the form).
// The two-root examples have their own tuned frames (below); any other denominator (repeated roots, a factor of degree 2 without
// root) goes through the general model (./general.js) and its frames (./frames-general.js). A new example is one line.
import { fromFactors, polyDivide, degree, evalPoly, clean } from "../../shared/polynomials/model.js";
import { substitute, V, xDeg as xD, polyHTML as polyColoured, polyText, fracText, fracHTML } from "../../shared/polynomials/write.js";

// the coefficients are NOT coloured here (owner, 2026-11-30): they do not matter for the method; only the DEGREES do (marked)
const N = (t) => t;
const polyHTML = (c, fmt, o = {}) => polyColoured(c, fmt, { plain: true, ...o });
import { frac, k, row, whyRow, BECAUSE, explainedSteps, say, quiz, gap, named, explain, final, cue, part, moveDown } from "../../lib/mathhtml.js";
import { generalFrames, generalDetail } from "./frames-general.js";
import { model } from "./general.js";

/** the examples: the numerator N, and the two roots of D (roots) or its factors (factors: { r, m } a root and its power, { quad } a factor of degree 2); leading coefficient 1 */
export const EXAMPLES = {
  e1: { n: [5, -1], roots: [-1, 2] },                 // (5x − 1) / (x² − x − 2): proper
  e2: { n: [1, -1, 3, -1], roots: [-1, 2] },          // (x³ − x² + 3x − 1) / (x² − x − 2): a division first
  // any denominator (./general.js, ./frames-general.js; owner, 2026-11-30): a repeated root, and a factor of degree 2 without root
  e3: { n: [7, -1], factors: [{ r: -1, m: 1 }, { r: 1, m: 3 }] },          // (7x − 1) / ((x + 1) · (x − 1)³)
  e4: { n: [6, -6, 4], factors: [{ r: 1, m: 2 }, { quad: [1, 0, 1] }] },   // (6x² − 6x + 4) / ((x − 1)² · (x² + 1))
};
/** the two-root examples written as the general ones */
const asFactors = (ex) => (ex.factors ? ex : { n: ex.n, factors: [...ex.roots].sort((u, v) => u - v).map((r) => ({ r, m: 1 })) });
/** the kind of factors: only simple roots, a repeated root, a factor of degree 2 without root, or both */
export const kindOf = (ex) => {
  const f = asFactors(ex).factors, rep = f.some((b) => !b.quad && (b.m || 1) > 1), quad = f.some((b) => b.quad);
  return rep && quad ? "both" : rep ? "repeated" : quad ? "quadratic" : "distinct";
};

/** everything the frames need, computed once per example */
export function solve(ex) {
  if (ex.factors) return null;                                // the general examples: ./general.js
  const [r1, r2] = [...ex.roots].sort((u, v) => u - v);      // factors in increasing order of their roots (owner's rule)
  const d = fromFactors(1, [r1, r2]);
  const proper = degree(ex.n) < degree(d);
  const { q, r } = polyDivide(ex.n, d);
  const A = clean(evalPoly(r, r1) / (r1 - r2)), B = clean(evalPoly(r, r2) / (r2 - r1));
  return { n: ex.n, d, q, r, r1, r2, A, B, proper, degN: degree(ex.n), degD: degree(d) };
}

export const METHOD = {
  start: "proper",
  nodes: {
    proper: { kind: "question", clear: true, at: [1, 0], choices: { yes: "factor", no: "divide" }, answer: (ex) => ((ex.factors ? model(ex) : solve(ex)).proper ? "yes" : "no") },
    divide: { kind: "step", clear: true, at: [2, 1], next: "factor" },
    factor: { kind: "step", at: [1, 2], next: "kind" },
    kind: { kind: "question", at: [1, 3], choices: { distinct: "form", repeated: "formRep", quadratic: "formQuad", both: "formMix" }, answer: kindOf },
    form: { kind: "step", clear: true, at: [0, 4], next: "multiply" },
    formRep: { kind: "step", clear: true, words: "form", at: [1, 4], next: "multiply" },
    formQuad: { kind: "step", clear: true, words: "form", at: [2, 4], next: "multiply" },
    formMix: { kind: "step", clear: true, words: "form", at: [3, 4], next: "multiply" },
    multiply: { kind: "step", at: [1, 5], next: "values" },
    values: { kind: "step", clear: true, at: [1, 6], next: "result" },
    result: { kind: "end", at: [1, 7] },
  },
  // the constants are found in one of three ways, the student's choice (owner, 2026-11-30): a menu at the top of the formulas box
  ways: ["roots", "values", "coefs"],
  frames: (id, ex, fmt, way = "roots") => (ex.factors || (id === "values" && way === "coefs") ? generalFrames(id, asFactors(ex), fmt, way) : frames(id, ex, fmt)),
  detail: (id, ex, fmt, way) => (ex.factors ? generalDetail(id, ex, fmt, way) : detail(id, ex, fmt)),
};

/* ---------- the formulas ---------- */
const X = V();

function frames(id, ex, fmt = String) {
  const num = (v) => N(v < 0 ? `−${fracHTML(-v, fmt)}` : fracHTML(v, fmt));
  const factor = (r) => `(${X} ${r < 0 ? "+" : "−"} ${N(fracHTML(Math.abs(r), fmt))})`;
  // COLOURS FOLLOW THE ELEMENTS from step to step (owner, 2026-11-29): each factor keeps one colour from where it appears to the
  // end, underlined (the colours of x₁ and x₂ in the algebra course: (x − x₁) red, (x − x₂) pink); D, made of both, wears both;
  // a factor ADDED in a step (the common denominator) is the same colour, highlighted, so the eye sees where it comes from
  const T = (key, html, added = false) => `<span class="mh-mark pl-t pl-t-${key}${added ? " is-added" : ""}">${html}</span>`;   // mh-mark: shown on the 2 newest lines only
  const s = solve(ex);
  const F = k("F", `F(${X}) =`);
  const Dtr = (h) => T("m1", T("m2", h));
  const Nh = k("N", polyHTML(s.n, fmt)), Dh = k("D", Dtr(polyHTML(s.d, fmt)));
  // the degree: the leading term marked where the degrees are compared (deg N vs deg D; deg R < deg D)
  const deg = (h) => `<span class="mh-mark pl-deg">${h}</span>`;
  const NhDeg = k("N", polyHTML(s.n, fmt, { lead: deg })), DhDeg = k("D", polyHTML(s.d, fmt, { lead: deg }));
  const Q = s.proper ? "" : `${k("Q", polyHTML(s.q, fmt))} + `;
  const R = (key = "R") => k(key, polyHTML(s.proper ? s.n : s.r, fmt));
  const F1 = (key = "f1", added = false) => k(key, T("m1", factor(s.r1), added));
  const F2 = (key = "f2", added = false) => k(key, T("m2", factor(s.r2), added));
  const Ak = k("A", N("<i>A</i>")), Bk = k("B", N("<i>B</i>"));
  // classical notation first; the degrees shown (x¹, highlighted exponents) only while they are explained (owner, 2026-11-30)
  const start = row(`${F} ${frac(Nh, k("D", polyHTML(s.d, fmt)))}`);
  const startDeg = row(`${F} ${frac(NhDeg, DhDeg)}`);
  const split = row(`${F} ${Q}${frac(R(), k("D", polyHTML(s.d, fmt)))}`);   // D plain: its factors are not known yet
  const factored = row(`${F} ${Q}${frac(R(), `${F1()} · ${F2()}`)}`);
  const lhs = frac(R(), `${F1()} · ${F2()}`);
  const form = row(`${lhs} = ${frac(Ak, F1("f1b"))} + ${frac(Bk, F2("f2b"))}`);
  // before the questions about the numerators, nothing is known about them yet: "…" (owner, 2026-11-30)
  const dots = (key) => k(key, `<span class="mh-dots">…</span>`);
  const formDots = row(`${lhs} = ${frac(dots("A"), F1("f1b"))} + ${frac(dots("B"), F2("f2b"))}`);
  // the same, with the degrees marked: the exponent of each factor's x (x¹) and of its numerator A or B (A · x⁰)
  const xDeg = (r) => `(${xD(1)} ${r < 0 ? "+" : "−"} ${N(fracHTML(Math.abs(r), fmt))})`;
  // the form with its degrees shown (x¹, x⁰ faint, exponents highlighted), one fraction after the other (owner, 2026-11-30)
  // each fraction explained in 3 presses (owner, 2026-11-30: the student must first ASK the question): 1. its numerator is the
  // highlighted word "numerator" and the question "what is its degree?"; 2. the degree of the bracket below is noticed (x¹),
  // "deg(numerator) = 0 because deg(x¹ + 1) = 1"; 3. only then the numerator's form, A · x⁰
  // the guess wears the colour of ITS denominator (owner, 2026-11-30: the relationship shows): (x − r₁) red, (x − r₂) pink
  const word = (m) => `<span class="mh-mark mh-word mh-word-${m}">{w:form.num}</span>`;
  const fracX = (stage, key, U, fk, m, r, plain) => stage === 0 ? plain
    : frac(stage < 3 ? k(key, word(m)) : k(key, `<span class="mh-mark mh-guess mh-word-${m}">${N(`<i>${U}</i>`)}${xD(0)}</span>`), stage < 2 ? plain.den : k(fk, T(m, xDeg(r))));
  const pA = Object.assign(frac(dots("A"), F1("f1b")), { den: F1("f1b") }), pB = Object.assign(frac(dots("B"), F2("f2b")), { den: F2("f2b") });
  const fracA = (st) => (st === 0 ? String(pA) : fracX(st, "A", "A", "f1b", "m1", s.r1, pA));
  const fracB = (st) => (st === 0 ? String(pB) : fracX(st, "B", "B", "f2b", "m2", s.r2, pB));
  const formAt = (a, b) => whyRow(lhs, `${fracA(a)} + ${fracB(b)}`);   // justified by the lines under it (arrow, "because")
  const ask = (m, second) => [second ? gap(say("form", "ask", "", [`mh-word-${m}`])) : say("form", "ask", "", [`mh-word-${m}`]), row(`deg(${word(m)}) = ?`)];   // the second fraction: space above
  const why1 = (fk, m, r) => row(`deg(${word(m)}) = ${num(1)} − 1 = ${deg(num(0))} ${BECAUSE} deg${k(fk, T(m, xDeg(r)))} = ${deg(num(1))}`);
  // the same denominator: each fraction, top and bottom, times the factor it lacks (added: highlighted)
  const same = row(`${lhs} = ${frac(`${Ak} · ${F2("f2a", true)}`, `${F1("f1b")} · ${F2("f2a2", true)}`)} + ${frac(`${Bk} · ${F1("f1a", true)}`, `${F1("f1a2", true)} · ${F2("f2b")}`)}`);
  const together = row(`${lhs} = ${frac(`${Ak} · ${F2("f2a", true)} + ${Bk} · ${F1("f1a", true)}`, `${F1("f1b")} · ${F2("f2b")}`)}`);
  const multiplied = row(`${R()} = ${Ak} · ${F2("f2a", true)} + ${Bk} · ${F1("f1a", true)}`);
  // the identity with the bracket that the root r cancels highlighted (r = null: none): the bracket we deal with now
  const curF = (r, h) => (r === null ? h : `<span class="mh-cur">${h}</span>`);
  const identity = (r) => row(`${R()} = ${Ak} · ${r === s.r2 ? curF(r, factor(s.r2)) : factor(s.r2)} + ${Bk} · ${r === s.r1 ? curF(r, factor(s.r1)) : factor(s.r1)}`);
  // x = a root (owner, 2026-11-30): first WHY we may choose x (the identity holds for every x), then we CHOOSE it so that a bracket
  // is 0 and its term disappears; the identity then gives a condition on the constants, one line each
  const at = (x, which, second = false) => {   // second: the second root, some space above its part
    const val = clean(evalPoly(s.proper ? s.n : s.r, x));
    const c1 = clean(x - s.r1), c2 = clean(x - s.r2);                                 // the values of (x − r₁) and (x − r₂)
    const neg = (c) => (c < 0 ? `(${num(c)})` : num(c));                            // a negative factor in brackets: A · (−3)
    // WHY (owner, 2026-11-30): no tracking colours here (they teach nothing at this step); the 0 that the choice of x creates is
    // what we wanted, so it is circled, and a sentence says why it is useful
    const zero = (h) => `<span class="mh-mark mh-zero">${h}</span>`;
    const v1 = c1 === 0 ? zero(neg(c1)) : neg(c1), v2 = c2 === 0 ? zero(neg(c2)) : neg(c2);
    const coef = which === "B" ? c1 : c2, U = k(which, N(`<i>${which}</i>`));
    const term = (c, u) => `${c === 1 ? "" : `${num(c)} · `}${u}`;
    // SUBSTITUTION (owner, 2026-11-30; Playbook): first the line with x replaced by its value, the value highlighted everywhere
    // (it is chosen, so it stands out), THEN the calculation on the next line
    const xv = `<span class="mh-mark mh-sub">${neg(x)}</span>`;
    const put = (h) => substitute(h, xv);   // 5 x → 5 · (−1): the dot comes back
    // a REAL question before the choice (owner, 2026-11-30): which value of x cancels this bracket? the root, its opposite, 0
    const bracket = factor(x), cands = [...new Set([x, -x, 0].map((v) => clean(v)))].sort((u, v) => u - v);
    const labels = Object.fromEntries(cands.map((v) => [`v${v}`, `${X} = ${num(v)}`]));
    const strike = (h, on) => (on ? `<span class="mh-strike">${h}</span>` : h);
    const sub = (st) => row(`${put(polyHTML(s.proper ? s.n : s.r, fmt))} = ${strike(`${Ak} · ${put(x === s.r2 ? curF(x, factor(s.r2)) : factor(s.r2))}`, st && c2 === 0)} + ${strike(`${Bk} · ${put(x === s.r1 ? curF(x, factor(s.r1)) : factor(s.r1))}`, st && c1 === 0)}`);
    const calc = (st) => row(`${k(`v${which}`, num(val))} = ${strike(`${Ak} · ${v2}`, st && c2 === 0)} + ${strike(`${Bk} · ${v1}`, st && c1 === 0)}`);
    const askL = quiz(second ? gap(say("values", "which", "", [`<span class="mh-inline"><span class="mh-cur">${bracket}</span></span>`])) : say("values", "which", "", [`<span class="mh-inline"><span class="mh-cur">${bracket}</span></span>`]), "root", Object.keys(labels), `v${clean(x)}`, labels);
    return [
      // the identity above written again with the bracket we deal with highlighted, with the question (owner, 2026-12-01)
      Object.assign(explain(identity(x), "ident", [askL]), { quiz: askL.quiz }),
      say("values", "choose", `${X} = <span class="mh-mark mh-sub">${num(x)}</span>`),
      cue(`${X} = <span class="mh-mark mh-sub">${num(x)}</span> :`),       // calculations only: where we are
      named(sub(false), `calc${which}`),
      // the calculation under it (ONE board line); then, with the sentence that says why that 0 is what we wanted, the term it
      // cancels is STRUCK in both, where (1 − 1) is read too (owner, 2026-11-30, 2026-12-01)
      moveDown(`${sub(false)}${calc(false)}`, `calc${which}`),
      explain(`${sub(true)}${calc(true)}`, `calc${which}`, [say("values", "zero0", "", [which === "B" ? "A" : "B", which])]),
      say("values", "so"),
      row(`${num(val)} = ${term(coef, U)}`),
      row(`${U} = ${coef === 1 ? "" : `${frac(num(val), num(coef))} = `}${k(`${which}v`, num(which === "B" ? s.B : s.A))}`),
    ];
  };

  const withAfterFirst = (line, list) => [list[0], line, ...list.slice(1)];   // a line written right after the first of a list
  // each frame is ONE new line, written under the lines before (the board is wiped only by a node with clear: true)
  switch (id) {
    // F(x) in the classical notation, then its degrees explained (the exponents shown and highlighted, and the line of the
    // degrees), then F(x) classical again before the question
    case "proper": return explainedSteps("start", start,
      [{ html: startDeg, because: [row(`deg N(${X}) = ${deg(num(s.degN))} ; deg D(${X}) = ${deg(num(s.degD))}`)] }], start, { stay: true });
    // the division in the classical notation, then deg R < deg D shown on it, then classical again (D in brackets: a sum)
    case "divide": {
      // each part in its colour, named under it in the division line (owner, 2026-12-01): N, D, Q, R and where they go
      const Dp = k("D", polyHTML(s.d, fmt)), Rp = k("R", polyHTML(s.proper ? s.n : s.r, fmt)), Qp = k("Q", polyHTML(s.q, fmt));
      const startP = row(`${F} ${frac(part("N", Nh), part("D", Dp))}`);
      const splitP = row(`${F} ${part("Q", Qp)} + ${frac(part("R", Rp), part("D", Dp))}`);
      const div = (marks) => row(`${part("N", Nh, "N(x)")} = (${part("D", marks ? DhDeg : Dp, "D(x)")}) · ${part("Q", Qp, "Q(x)")} + ${part("R", k("R", polyHTML(s.proper ? s.n : s.r, fmt, marks ? { lead: deg } : {})), "R(x)")}`);
      // the question the student asks himself first (owner, 2026-11-30): what is the quotient? the right one and two near misses
      const qs = { q0: s.q, q1: [...s.q, 0], q2: [...s.q.slice(0, -1), s.q.at(-1) + 1] };
      const qLabels = Object.fromEntries(Object.entries(qs).map(([key, c]) => [key, `Q(${X}) = ${polyHTML(c, fmt)}`]));
      return [startP, quiz(say("divide", "askQ"), "q", ["q0", "q1", "q2"].sort(), "q0", qLabels),
        ...explainedSteps("div", div(false), [{ html: div(true), because: [] }], div(false), { stay: true }), splitP];
    }
    // which values make D(x) zero? (its roots give its factors); the roots, their opposites, a mix
    case "factor": {
      const both = (u, v) => `${X} = ${num(u)} ; ${X} = ${num(v)}`;
      const rLabels = { r0: both(s.r1, s.r2), r1: both(clean(-s.r2), clean(-s.r1)), r2: both(s.r1, clean(-s.r2)) };
      return [quiz(say("factor", "askRoots"), "roots", ["r0", "r1", "r2"], "r0", rLabels), row(`${Dh} = ${F1()} · ${F2()}`), factored];
    }
    case "kind": return [row(`${X} = ${T("m1", num(s.r1))} ; ${X} = ${T("m2", num(s.r2))}`)];
    // the degrees that guide the form: each factor of degree 1 → a numerator of degree 0 (a number); marked in the form line
    // the justification of the form, ONE per line, each with "because" (owner, 2026-11-30)
    // first the RESULT, plain; then the explanation of the FIRST fraction, whole (its degrees and its "because" line), then the
    // second one's; then the form comes back under them, the calculation goes on from it (owner, 2026-11-30)
    // "because" lines read: the conclusion, "because", what was noticed (no ⇒); the exponents highlighted there too
    // "one fraction per factor" (the text), the line with the fractions and their "…", then what is left to find (owner,
    // 2026-11-30: we now need the most general form the numerators can take), then the questions
    case "form": case "formRep": case "formQuad": case "formMix": return [factored, ...withAfterFirst(say("form", "general"), explainedSteps("form", formDots, [
      // the question is asked with answers to choose from (owner, 2026-11-30): the degree, and the numerator it gives
      { html: quiz(formAt(1, 0), "deg", ["deg0", "deg1", "deg2"], "deg0"), because: ask("m1") },
      { html: formAt(2, 0), because: [why1("f1c", "m1", s.r1)] },
      { html: formAt(3, 0), because: [] },
      { html: quiz(formAt(3, 1), "deg", ["deg0", "deg1", "deg2"], "deg0"), because: ask("m2", true) },
      { html: formAt(3, 2), because: [why1("f2c", "m2", s.r2)] },
      { html: formAt(3, 3), because: [] },
    ], form))];
    // the questions of the same denominator: by what must each fraction be multiplied (top and bottom)? then what to do with
    // the same denominator on both sides?
    case "multiply": {
      const f1 = factor(s.r1), f2 = factor(s.r2);
      const mLabels = { a: f1, b: f2, c: `${f1} · ${f2}` };
      return [
        quiz(say("multiply", "askFirst", "", [`<span class="mh-inline">${frac(N("<i>A</i>"), f1)}</span>`]), "lack", ["a", "b", "c"], "b", mLabels),
        quiz(say("multiply", "askFirst", "", [`<span class="mh-inline">${frac(N("<i>B</i>"), f2)}</span>`]), "lack", ["a", "b", "c"], "a", mLabels),
        same, together,
        quiz(say("multiply", "askRid"), "rid", ["mul", "add", "div"], "mul"),
        multiplied];
    }
    // the identity first (a new board), then why x may be chosen, then each root in turn
    case "values": {
      const out = [named(multiplied, "ident"), say("values", "always"), say("values", "zero"), ...at(s.r2, "B"), ...at(s.r1, "A", true)];
      out.push(explain(identity(null), "ident", [out.pop()]));   // the roots done: the identity plain again
      return out;
    }
    // the form with its letters (a reminder), then the values put in (highlighted), then the result, framed (owner, 2026-12-01)
    case "result": {
      const hiV = (v) => `<span class="mh-mark mh-sub">${v < 0 ? `(${num(v)})` : num(v)}</span>`;
      const formWith = (put) => row(`${F} ${Q}${frac(k("cA", put ? hiV(s.A) : "<i>A</i>"), F1("f1b"))} + ${frac(k("cB", put ? hiV(s.B) : "<i>B</i>"), F2("f2b"))}`);
      return [say("result", "form"), formWith(false), formWith(true),
        final(row(`${F} ${Q}${frac(k("Av", num(s.A)), F1("f1b"))} + ${frac(k("Bv", num(s.B)), F2("f2b"))}`))];   // framed: the work is done
    }
    default: return [row("")];
  }
}

/** the example's values, in the flowchart (labels: values / both), plain text */
function detail(id, ex, fmt = String) {
  const s = solve(ex), t = (c) => polyText(c, fmt).replace(/-/g, "−");
  const fac = (r) => `(x ${r < 0 ? "+" : "−"} ${fracText(Math.abs(r), fmt)})`;
  return {
    proper: `deg N(x) = ${s.degN} ; deg D(x) = ${s.degD}`,
    divide: s.proper ? "" : `Q(x) = ${t(s.q)} ; R(x) = ${t(s.r)}`,
    factor: `D(x) = ${fac(s.r1)} · ${fac(s.r2)}`,
    kind: `x = ${fracText(s.r1, fmt).replace("-", "−")} ; x = ${fracText(s.r2, fmt).replace("-", "−")}`,
    form: `deg A = 0 ; deg B = 0`,   // no slanted fraction bar, ever (owner, 2026-11-30): the form itself is in the text
    multiply: `${t(s.proper ? s.n : s.r)} = A · ${fac(s.r2)} + B · ${fac(s.r1)}`,
    values: `A = ${fracText(s.A, fmt).replace("-", "−")} ; B = ${fracText(s.B, fmt).replace("-", "−")}`,
    result: `${s.proper ? "" : `Q(x) = ${t(s.q)} ; `}A = ${fracText(s.A, fmt)} ; B = ${fracText(s.B, fmt)}`.replace(/-/g, "−"),
  }[id] || "";
}
