// The frames of the partial-fractions method for ANY denominator of the model (./general.js): repeated roots, (x − a) · (x − b)³,
// and a factor of degree 2 without real root, (x − a)² · (x² + p · x + q) (owner, 2026-11-30). The same presentation rules as the
// tuned frames of the two first examples (docs/METHODS.md): questions first (quiz), result then why, substitution lines, the
// circled and struck 0, one line per Next. The constants are found in one of three WAYS, the student's choice (owner, 2026-11-30):
//   roots   x = each root, then the coefficients still needed;   values   x = the roots, then other values;   coefs   coefficients only.
import { model, plan, LETTERS, coefAt, cEval, quadRoot, basePoly } from "./general.js";
import { clean, evalPoly } from "../../shared/polynomials/model.js";
import { substitute, V, xDeg as xD, polyHTML as polyColoured, polyText, fracText, fracHTML } from "../../shared/polynomials/write.js";
import { frac, k, row, whyRow, BECAUSE, explainedSteps, say, quiz, gap, named, explain, final, cue, sumRow, signTerms, moveDown, systemRow, part } from "../../lib/mathhtml.js";

const polyHTML = (c, fmt, o = {}) => polyColoured(c, fmt, { plain: true, ...o });
const X = V();
const SUP = ["", "", "²", "³", "⁴", "⁵", "⁶"];
const sup = (j) => (j > 1 ? `<sup>${j}</sup>` : "");

export function generalFrames(id, ex, fmt = String, way = "roots") {
  const m = model(ex);
  const num = (v) => (v < 0 ? `−${fracHTML(-v, fmt)}` : fracHTML(v, fmt));
  const neg = (v) => (v < 0 ? `(${num(v)})` : num(v));
  const T = (key, html, added = false) => `<span class="mh-mark pl-t pl-t-${key}${added ? " is-added" : ""}">${html}</span>`;
  const deg = (h) => `<span class="mh-mark pl-deg">${h}</span>`;
  const it = (L) => `<i>${L}</i>`;
  // the constants already found (the roots' values), highlighted from the sentence that says so to the system (owner, 2026-12-01)
  let markKnown = new Set();
  const known1 = (h) => `<span class="mh-mark mh-known">${h}</span>`;
  const U = (L) => (markKnown.has(L) ? known1(k(L, it(L))) : k(L, it(L)));
  const col = (bi) => `m${Math.min(bi + 1, 2)}`;
  const inl = (h) => `<span class="mh-inline">${h}</span>`;
  const F = k("F", `F(${X}) =`);
  const letters = m.unknowns.map((u) => u.L);

  /* the brackets: (x − r) or (x² + p · x + q), with their power; marks: the degree of the inside shown (x¹, x² highlighted) */
  const inner = (b, marks = false) => (b.quad ? polyHTML(b.quad, fmt, marks ? { lead: deg } : {})
    : `${marks ? xD(1) : X} ${b.r < 0 ? "+" : "−"} ${fracHTML(Math.abs(b.r), fmt)}`);
  const br = (b, marks = false) => `(${inner(b, marks)})`;
  const bp = (bi, j, { key, added = false, marks = false, plain = false, cur = -1 } = {}) => {
    // cur: the bracket we are dealing with now, highlighted (owner, 2026-12-01; Playbook)
    const h0 = `${br(m.bases[bi], marks)}${sup(j)}`, h = bi === cur ? `<span class="mh-cur">${h0}</span>` : h0, t = plain ? h : T(col(bi), h, added);
    return key ? k(key, t) : t;
  };
  const Dfact = (pre = "f", o = {}) => m.bases.map((b, bi) => bp(bi, b.m, { key: pre ? `${pre}${bi}` : undefined, ...o })).join(" · ");
  /** what the fraction fi lacks to reach D: D ÷ its denominator, factored */
  const restParts = (fi) => { const f = m.fractions[fi]; return m.bases.map((b, bi) => [bi, bi === f.base ? b.m - f.pow : b.m]).filter(([, p]) => p > 0); };
  const restH = (fi, o = {}) => restParts(fi).map(([bi, p]) => bp(bi, p, o)).join(" · ");
  const den = (fi, o = {}) => bp(m.fractions[fi].base, m.fractions[fi].pow, o);
  /** the numerator of a fraction: A, or C · x + E over a factor of degree 2 */
  const numer = (fi, inProduct = false) => {
    const L = m.fractions[fi].letters;
    if (L.length === 1) return U(L[0]);
    const h = `${U(L[0])} ${X} + ${U(L[1])}`;
    return inProduct ? `(${h})` : h;
  };

  const Rc = m.R;
  const Nh = k("N", polyHTML(m.n, fmt)), Dplain = k("D", polyHTML(m.d, fmt));
  const Dh = k("D", m.bases.reduce((h, b, bi) => T(col(bi), h), polyHTML(m.d, fmt)));
  const NhDeg = k("N", polyHTML(m.n, fmt, { lead: deg })), DhDeg = k("D", polyHTML(m.d, fmt, { lead: deg }));
  const Q = m.proper ? "" : `${k("Q", polyHTML(m.q, fmt))} + `;
  const Rh = (key = "R") => k(key, polyHTML(Rc, fmt));
  const start = row(`${F} ${frac(Nh, Dplain)}`), startDeg = row(`${F} ${frac(NhDeg, DhDeg)}`);
  const split = row(`${F} ${Q}${frac(Rh(), Dplain)}`);
  const factored = row(`${F} ${Q}${frac(Rh(), Dfact())}`);
  const lhs = frac(Rh(), Dfact());
  // long sums: sumRow, they break between terms on a narrow screen (never the whole board made tiny)
  const fracs = (numOf) => m.fractions.map((f, fi) => `${fi ? "+ " : ""}${frac(numOf(fi), den(fi, { key: `d${fi}` }))}`);
  const formRow = sumRow(lhs, fracs((fi) => numer(fi)));
  const products = (o) => m.fractions.map((f, fi) => `${fi ? "+ " : ""}${numer(fi, true)} · ${restH(fi, o)}`);
  const multiplied = sumRow(Rh(), products({ added: true }));

  /* ---------- the constants: equations written as "number = c · A + c · B + …" ---------- */
  const termsH = (c, subs = {}) => {
    let out = "";
    for (const L of letters) {
      const v = c[L];
      if (!v || Math.abs(v) < 1e-12) continue;
      const body = subs[L] ?? U(L), mag = Math.abs(Math.abs(v) - 1) < 1e-12 ? body : `${num(Math.abs(v))} · ${body}`;
      out += out ? ` ${v < 0 ? "−" : "+"} ${mag}` : `${v < 0 ? "−" : ""}${mag}`;
    }
    return out;
  };
  const exprH = (e, subs = {}) => {
    const t = termsH(e.c, subs);
    if (!t) return num(e.k0);
    return Math.abs(e.k0) < 1e-12 ? t : `${t} ${e.k0 < 0 ? "−" : "+"} ${num(Math.abs(e.k0))}`;
  };
  const eqLine = (e, subs = {}, prefix = "") => row(`${prefix}${num(e.k)} = ${termsH(e.c, subs) || num(0)}`);
  const hi = (h) => `<span class="mh-mark mh-sub">${h}</span>`;
  /** a value put in place of an unknown whose coefficient is c: in brackets when negative or after a minus sign, −(1) */
  const subV = (c, v) => hi(Math.abs(c + 1) < 1e-12 || v < 0 ? `(${num(v)})` : num(v));
  const asEq = (coefs, rhs) => ({ k: rhs, c: Object.fromEntries(letters.map((L, i) => [L, coefs[i]]).filter(([, v]) => Math.abs(v) > 1e-12)) });
  const powLabel = (kk) => `${V(`x${kk === 1 ? "¹" : kk === 0 ? "⁰" : SUP[kk]}`)} :`;

  /** solve the equations one unknown at a time (substitution), every step one line; known: the values already found */
  function solveLines(eqs, known) {
    const out = [];
    let work = eqs.map((e) => ({ k: e.k, c: { ...e.c } }));
    const tidy = (e) => { for (const L of Object.keys(e.c)) if (Math.abs(e.c[L]) < 1e-12) delete e.c[L]; e.k = clean(e.k); };
    const putVal = (e, L, v) => { e.k = clean(e.k - e.c[L] * v); delete e.c[L]; tidy(e); };
    const putExpr = (e, L, x) => { const c = e.c[L]; delete e.c[L]; e.k = clean(e.k - c * x.k0); for (const [u, v] of Object.entries(x.c)) e.c[u] = clean((e.c[u] || 0) + c * v); tidy(e); };
    // the values found by the roots, put in every equation (highlighted), then the equation simplified
    const kn = Object.keys(known);
    if (work.some((e) => kn.some((L) => e.c[L]))) {
      out.push(say("values", "putKnown", "", [kn.map((L) => `${L} = ${fracText(known[L], fmt).replace("-", "−")}`).join(" ; ")]));
      for (const e of work) if (kn.some((L) => e.c[L])) {
        out.push(eqLine(e, Object.fromEntries(kn.map((L) => [L, subV(e.c[L] || 1, known[L])]))));
        kn.forEach((L) => { if (e.c[L]) putVal(e, L, known[L]); });
        if (Object.keys(e.c).length > 1) out.push(eqLine(e));         // one unknown left: its value is the next line
      }
    }
    const exprs = [];
    for (let guard = 0; guard < 20; guard++) {
      work = work.filter((e) => Object.keys(e.c).length);
      if (!work.length) break;
      work.sort((a, b) => Object.keys(a.c).length - Object.keys(b.c).length);
      const e = work.shift(), ls = letters.filter((L) => e.c[L]);
      if (ls.length === 1) {                                         // one unknown: its value
        const L = ls[0], c = e.c[L], v = clean(e.k / c);
        out.push(row(`${U(L)} = ${Math.abs(c - 1) < 1e-12 ? "" : `${frac(num(e.k), num(c))} = `}${k(`${L}v`, num(v))}`));
        known[L] = v;
        const users = work.filter((o) => o.c[L]);
        if (users.length) out.push(say("values", "putKnown", "", [`${L} = ${fracText(v, fmt).replace("-", "−")}`]));
        for (const o of users) { out.push(eqLine(o, { [L]: subV(o.c[L], v) })); putVal(o, L, v); if (Object.keys(o.c).length > 1) out.push(eqLine(o)); }
      } else {                                                       // several: one of them in terms of the others (a coefficient ±1, the last letter)
        const L = [...ls].reverse().find((u) => Math.abs(Math.abs(e.c[u]) - 1) < 1e-12) ?? ls.at(-1), c = e.c[L];
        const x = { k0: clean(e.k / c), c: Object.fromEntries(ls.filter((u) => u !== L).map((u) => [u, clean(-e.c[u] / c)])) };
        out.push(row(`${U(L)} = ${exprH(x)}`));
        exprs.push({ L, x });
        const users = work.filter((o) => o.c[L]);
        if (users.length) out.push(say("values", "putExpr", "", [`${L} = ${exprText(x)}`]));
        for (const o of users) { out.push(eqLine(o, { [L]: hi(`(${exprH(x)})`) })); putExpr(o, L, x); if (Object.keys(o.c).length) out.push(eqLine(o)); }
      }
    }
    // back: the unknowns written in terms of others, now that those are known
    for (const { L, x } of exprs.reverse()) {
      const v = clean(x.k0 + Object.entries(x.c).reduce((s, [u, c]) => s + c * known[u], 0));
      out.push(row(`${U(L)} = ${exprH(x, Object.fromEntries(Object.keys(x.c).map((u) => [u, subV(x.c[u], known[u])])))} = ${k(`${L}v`, num(v))}`));
      known[L] = v;
    }
    return out;
  }
  const exprText = (x) => {
    const t = letters.filter((L) => x.c[L]).map((L, i) => { const v = x.c[L], a = Math.abs(v);
      return `${i ? (v < 0 ? " − " : " + ") : v < 0 ? "−" : ""}${Math.abs(a - 1) < 1e-12 ? "" : `${fracText(a, fmt)} · `}${L}`; }).join("");
    if (!t) return fracText(x.k0, fmt).replace("-", "−");
    return Math.abs(x.k0) < 1e-12 ? t : `${t} ${x.k0 < 0 ? "−" : "+"} ${fracText(Math.abs(x.k0), fmt)}`;
  };

  /** the identity at the top of the board, written again IN ITS PLACE with the bracket we deal with now highlighted (cur = −1:
   * none), together with the line that asks about it (owner, 2026-12-01: highlight the bracket we currently deal with) */
  const identity = (cur = -1) => sumRow(Rh(), products({ plain: true, cur }));
  const focus = (cur, line) => Object.assign(explain(identity(cur), "ident", [line]), line?.quiz ? { quiz: line.quiz } : {});

  /** x = x0 put in the identity: the question that chooses it, the substitution line, the calculation (the 0 circled, the terms
   * it cancels struck), the equation it gives; a root gives one constant at once */
  const at = (x0, idx, isRoot) => {
    const zero = (h) => `<span class="mh-mark mh-zero">${h}</span>`;
    const xv = hi(neg(x0));
    const put = (h) => substitute(h, xv);   // 5 x → 5 · (−1): the dot comes back
    // the bracket dealt with (a root's) highlighted here too: it is the one that becomes 0
    const curB = isRoot ? m.bases.findIndex((b) => !b.quad && b.r === x0) : -1;
    // st: the terms the 0 cancels struck here too, where (1 − 1) is read (owner, 2026-12-01)
    const sk = (h, on) => (on ? `<span class="mh-strike">${h}</span>` : h);
    const plainId = (st = false) => sumRow(put(polyHTML(Rc, fmt)), m.fractions.map((f, fi) => `${fi ? "+ " : ""}${sk(`${put(numer(fi, true))} · ${put(restH(fi, { plain: true, cur: curB }))}`, st && termOf(fi).z)}`));
    // the value of each bracket of each term, the 0 circled
    const val = clean(evalPoly(Rc, x0));
    const termOf = (fi, strike) => {
      const parts = restParts(fi).map(([bi, p]) => { const v = clean(evalPoly(m.bases[bi].quad || [1, -m.bases[bi].r], x0)); return { v, h: `${v === 0 ? zero(neg(v)) : neg(v)}${SUP[p] || ""}` }; });
      const nm = m.fractions[fi].letters.length === 1 ? U(m.fractions[fi].letters[0]) : `(${U(m.fractions[fi].letters[0])} · ${neg(x0)} + ${U(m.fractions[fi].letters[1])})`;
      const h = `${nm}${parts.length ? ` · ${parts.map((p) => p.h).join(" · ")}` : ""}`, z = parts.some((p) => p.v === 0);
      return { h: strike && z ? `<span class="mh-strike">${h}</span>` : h, z, c: parts.reduce((s, p) => s * p.v, 1) };
    };
    const calc = (st) => sumRow(num(val), m.fractions.map((f, fi) => `${fi ? "+ " : ""}${termOf(fi, st).h}`));
    const zeroLetters = m.fractions.flatMap((f, fi) => (termOf(fi).z ? f.letters : []));
    const e = asEq(m.unknowns.map((u) => clean(evalPoly(u.P, x0))), val);
    // the question first: which value of x? (a root: the one that makes the bracket 0; another value: a small one, not a root)
    let ask;
    if (isRoot) {
      const bi = m.bases.findIndex((b) => !b.quad && b.r === x0), bracket = br(m.bases[bi]);
      const cands = [...new Set([x0, -x0, 0].map((v) => clean(v)))].sort((u, v) => u - v);
      const labels = Object.fromEntries(cands.map((v) => [`v${v}`, `${X} = ${num(v)}`]));
      const q = quiz(say("values", "which", "", [inl(`<span class="mh-cur">${bracket}</span>`)]), "root", Object.keys(labels), `v${clean(x0)}`, labels);
      ask = focus(bi, idx ? gap(q) : q);
    } else {
      const big = 10, used = m.roots[0] ?? 1;
      const cands = [...new Set([x0, used, big])].sort((u, v) => u - v);
      const labels = Object.fromEntries(cands.map((v) => [`v${v}`, `${X} = ${num(v)}`]));
      ask = quiz(say("values", "whichValue"), "value", Object.keys(labels), `v${x0}`, labels);
    }
    const lines = [
      isRoot ? ask : idx ? gap(ask) : ask,
      say("values", "choose", `${X} = ${hi(num(x0))}`),
      cue(`${X} = ${hi(num(x0))} :`),
      named(plainId(), `calc${x0}`),
      moveDown(`${plainId()}${calc(false)}`, `calc${x0}`),   // the calculation under it: ONE board line, so both can be struck together
    ];
    if (zeroLetters.length) {
      const left = letters.filter((L) => e.c[L]);
      const words = zeroLetters.length === 1 ? say("values", "zero0", "", [zeroLetters[0], left.join(", ")])
        : say("values", "zeroMany", "", [zeroLetters.join(", "), left.join(", ")]);
      lines.push(explain(`${plainId(true)}${calc(true)}`, `calc${x0}`, [words]));
    }
    lines.push(say("values", "so"), eqLine(e));
    return { lines, eq: e };
  };

  /** a complex number a + b i, written as in maths: −2 − 6 i, i, −2 i, −1 + i; br: in brackets when it is a sum or negative */
  const cx = ([a, b], brk = false) => {
    const ia = Math.abs(b), ib = Math.abs(ia - 1) < 1e-12 ? "<i>i</i>" : `${num(ia)} <i>i</i>`;
    let h;
    if (Math.abs(b) < 1e-12) h = num(a);
    else if (Math.abs(a) < 1e-12) h = `${b < 0 ? "−" : ""}${ib}`;
    else h = `${num(a)} ${b < 0 ? "−" : "+"} ${ib}`;
    const sum = Math.abs(a) > 1e-12 && Math.abs(b) > 1e-12;
    return brk && (sum || a < 0 || (Math.abs(a) < 1e-12 && b < 0)) ? `(${h})` : h;
  };
  const cmul = ([a, b], [c, d]) => [clean(a * c - b * d), clean(a * d + b * c)];
  const cpow = (z, p) => { let o = [1, 0]; for (let i = 0; i < p; i++) o = cmul(o, z); return o; };
  /** x = z, the complex root of a factor of degree 2 (owner, 2026-12-01: x = i cancels x² + 1): asked, put in, the 0 circled and
   * the terms struck, then the real parts and the imaginary parts: two equations */
  const atComplex = (e, idx) => {
    const b = m.bases[e.base], z = e.z, zH = cx(z), xv = hi(cx(z, true));
    const put = (h) => substitute(h, xv);
    const zero = (h) => `<span class="mh-mark mh-zero">${h}</span>`;
    const cands = { vz: `${X} = ${zH}`, v1: `${X} = ${num(1)}`, vm1: `${X} = ${num(-1)}` };
    const lines = [focus(e.base, quiz(gap(say("values", "complexRoot", "", [inl(`<span class="mh-cur">${br(b)}</span>`), `${X} = ${zH}`])), "root", ["vm1", "v1", "vz"], "vz", cands))];
    lines.push(say("values", "choose", `${X} = ${hi(zH)}`), cue(`${X} = ${hi(zH)} :`));
    const R = cEval(Rc, z);
    const termOf = (fi, strike) => {
      const parts = restParts(fi).map(([bi, p]) => { const v = cEval(basePoly(m.bases[bi]), z), isZ = Math.abs(v[0]) < 1e-12 && Math.abs(v[1]) < 1e-12;
        return { v, p, z: isZ, h: `${isZ ? zero(num(0)) : cx(v, true)}${SUP[p] || ""}` }; });
      const L = m.fractions[fi].letters;
      const nm = L.length === 1 ? U(L[0]) : `(${U(L[0])} · ${cx(z, true)} + ${U(L[1])})`;
      const h = `${nm}${parts.length ? ` · ${parts.map((q) => q.h).join(" · ")}` : ""}`, zz = parts.some((q) => q.z);
      return { h: strike && zz ? `<span class="mh-strike">${h}</span>` : h, z: zz, w: parts.reduce((t, q) => cmul(t, cpow(q.v, q.p)), [1, 0]), nm };
    };
    const calc = (st) => sumRow(cx(R), m.fractions.map((f, fi) => `${fi ? "+ " : ""}${termOf(fi, st).h}`));
    const zeroLetters = m.fractions.flatMap((f, fi) => (termOf(fi).z ? f.letters : []));
    const left = m.fractions.map((f, fi) => ({ fi, t: termOf(fi) })).filter((o) => !o.t.z);
    const sk = (h, on) => (on ? `<span class="mh-strike">${h}</span>` : h);
    const sub = (st = false) => sumRow(put(polyHTML(Rc, fmt)), m.fractions.map((f, fi) => `${fi ? "+ " : ""}${sk(`${put(numer(fi, true))} · ${put(restH(fi, { plain: true, cur: e.base }))}`, st && termOf(fi).z)}`));
    lines.push(named(sub(), `calcz${idx}`), moveDown(`${sub()}${calc(false)}`, `calcz${idx}`));
    lines.push(explain(`${sub(true)}${calc(true)}`, `calcz${idx}`, [say("values", "zeroMany", "", [zeroLetters.join(", "), left.flatMap((o) => m.fractions[o.fi].letters).join(", ")])]));
    lines.push(say("values", "so"));
    lines.push(row(`${cx(R)} = ${left.map((o) => `${o.t.nm} · ${cx(o.t.w, true)}`).join(" + ")}`));
    // expanded: the real part + the imaginary part (i² = −1)
    const reC = asEq(e.re.coefs, 0).c, imC = asEq(e.im.coefs, 0).c;
    const reH = termsH(reC), imH = termsH(imC);
    let rhs = reH;
    if (imH) {
      const many = Object.keys(imC).length > 1, neg1 = !many && imH.startsWith("−");
      const body = many ? `(${imH}) <i>i</i>` : `${neg1 ? imH.slice(1) : imH} <i>i</i>`;
      rhs = rhs ? `${rhs} ${neg1 ? "−" : "+"} ${body}` : `${neg1 ? "−" : ""}${body}`;
    }
    // multiplied out, i² = −1: a justified step (arrow + "because"; owner, 2026-12-01)
    const prod = left.map((o) => `${o.t.nm} · ${cx(o.t.w, true)}`).join(" + ");
    lines.push(whyRow(cx(R), rhs || num(0)), row(`${prod} = ${rhs || num(0)} ${BECAUSE} <i>i</i>² = ${num(-1)}`));
    lines.push(say("values", "reIm"));
    const reEq = asEq(e.re.coefs, e.re.rhs), imEq = asEq(e.im.coefs, e.im.rhs);
    lines.push(systemRow([{ label: "Re", eq: `${num(reEq.k)} = ${termsH(reEq.c) || num(0)}` }, { label: "Im", eq: `${num(imEq.k)} = ${termsH(imEq.c) || num(0)}` }], { brace: true }));
    return { lines, entries: [{ label: `Re (${X} = ${zH})`, q: reEq, wrap: (h) => h }, { label: `Im (${X} = ${zH})`, q: imEq, wrap: (h) => h }] };
  };

  /** after the system (letters): the values found by the roots put in the WHOLE system (owner, 2026-12-01: only now, with a note
   * that it could have been done earlier), the system simplified, then "after solving this system, we get…": no question, no
   * steps (students can solve a system; a link to that lesson) */
  const lateAndSolved = (entries, known) => {
    const out = [], kn = Object.keys(known);
    if (kn.length) {
      out.push(gap(say("values", "knownLate", "", [kn.map((L) => hi(`${it(L)} = ${num(known[L])}`)).join(" ; ")])));
      const sub = [], simple = [];
      for (const { label, q, wrap } of entries) {
        sub.push({ label, eq: wrap(`${num(q.k)} = ${termsH(q.c, Object.fromEntries(kn.map((L) => [L, subV(q.c[L] || 1, known[L])]))) || num(0)}`) });
        const e = { k: clean(q.k - kn.reduce((t, L) => t + (q.c[L] || 0) * known[L], 0)), c: Object.fromEntries(Object.entries(q.c).filter(([L]) => !(L in known))) };
        simple.push({ label, eq: wrap(`${num(e.k)} = ${termsH(e.c) || num(0)}`) });
      }
      out.push(systemRow(sub, { brace: true }), systemRow(simple, { brace: true }));
    }
    const found = letters.filter((L) => !(L in known)).map((L) => `${U(L)} = ${k(`${L}v`, num(m.values[letters.indexOf(L)]))}`);
    out.push(gap(say("values", "solved")), row(found.join(" ; ")));
    return out;
  };

  // each frame is ONE new line, written under the lines before (the board is wiped only by a node with clear: true)
  switch (id) {
    case "proper": return explainedSteps("start", start,
      [{ html: startDeg, because: [row(`deg N(${X}) = ${deg(num(m.degN))} ; deg D(${X}) = ${deg(num(m.degD))}`)] }], start, { stay: true });
    case "divide": {
      // each part in its colour, named under it in the division line (owner, 2026-12-01)
      const Qp = k("Q", polyHTML(m.q, fmt)), Rp = k("R", polyHTML(Rc, fmt));
      const startP = row(`${F} ${frac(part("N", Nh), part("D", Dplain))}`);
      const splitP = row(`${F} ${part("Q", Qp)} + ${frac(part("R", Rp), part("D", Dplain))}`);
      const div = (marks) => row(`${part("N", Nh, "N(x)")} = (${part("D", marks ? DhDeg : Dplain, "D(x)")}) · ${part("Q", Qp, "Q(x)")} + ${part("R", k("R", polyHTML(Rc, fmt, marks ? { lead: deg } : {})), "R(x)")}`);
      const qs = { q0: m.q, q1: [...m.q, 0], q2: [...m.q.slice(0, -1), m.q.at(-1) + 1] };
      const qLabels = Object.fromEntries(Object.entries(qs).map(([key, c]) => [key, `Q(${X}) = ${polyHTML(c, fmt)}`]));
      return [startP, quiz(say("divide", "askQ"), "q", ["q0", "q1", "q2"], "q0", qLabels),
        ...explainedSteps("div", div(false), [{ html: div(true), because: [] }], div(false), { stay: true }), splitP];
    }
    // which values make D(x) zero? then how many times each one (the product), then a factor of degree 2 without root: Δ < 0
    case "factor": {
      const rs = m.roots, list = (v) => v.map((r) => `${X} = ${num(r)}`).join(" ; ");
      let extra = 2; while (rs.includes(extra) || rs.includes(-extra)) extra++;
      const rLabels = { r0: list(rs), r1: list([...rs, extra].sort((a, b) => a - b)), r2: list(rs.length > 1 ? rs.slice(1) : [clean(-rs[0])]) };
      const out = [quiz(say("factor", "askRoots"), "roots", ["r0", "r1", "r2"], "r0", rLabels)];
      // the product: right, a power one less (or more), and another mistake (the sign inside the factor of degree 2, or the powers swapped)
      const write = (bs) => bs.map((b) => `${br(b)}${sup(b.m)}`).join(" · ");
      const bs = m.bases.map((b) => ({ ...b }));
      const rep = bs.findIndex((b) => !b.quad && b.m > 1);
      const v1 = bs.map((b, i) => (i === (rep >= 0 ? rep : 0) ? { ...b, m: rep >= 0 ? b.m - 1 : b.m + 1 } : b));
      const qi = bs.findIndex((b) => b.quad);
      const v2 = qi >= 0 ? bs.map((b, i) => (i === qi ? { ...b, quad: [b.quad[0], b.quad[1], -b.quad[2]] } : b))
        : bs.length > 1 ? bs.map((b, i) => ({ ...b, m: bs[bs.length - 1 - i].m })) : bs.map((b) => ({ ...b, m: b.m + 1 }));
      if (rep >= 0 || qi >= 0) out.push(quiz(say("factor", "askProduct"), "product", ["p0", "p1", "p2"], "p0",
        { p0: `D(${X}) = ${write(bs)}`, p1: `D(${X}) = ${write(v1)}`, p2: `D(${X}) = ${write(v2)}` }));
      out.push(row(`${Dh} = ${Dfact()}`));
      if (qi >= 0) {
        const [a, b, c] = m.bases[qi].quad, D = clean(b * b - 4 * a * c);
        out.push(say("factor", "noRoot", "", [inl(br(m.bases[qi]))]));
        out.push(row(`Δ = ${neg(b)}² − 4 · ${neg(a)} · ${neg(c)} = ${num(D)} &lt; ${num(0)}`));
      }
      return out;
    }
    case "kind": return [factored];
    // one fraction per factor, one per POWER of a repeated factor (asked first), then the degree of each numerator, one factor at a time
    case "form": case "formRep": case "formQuad": case "formMix": {
      const dots = (key) => k(key, `<span class="mh-dots">…</span>`);
      const dotsRow = sumRow(lhs, fracs((fi) => dots(`n${fi}`)));
      const word = (c) => `<span class="mh-mark mh-word mh-word-${c}">{w:form.num}</span>`;
      // the stage of each base: 0 dots, 1 the word "guess" (asked), 2 the degree of the inside noticed, 3 the guess written
      const numAt = (fi, st) => {
        const f = m.fractions[fi], c = col(f.base), L = f.letters;
        if (st === 0) return dots(`n${fi}`);
        if (st < 3) return k(`n${fi}`, word(c));
        // the numerator found keeps the colour of its guess until every numerator is found (owner, 2026-12-01)
        return k(`n${fi}`, `<span class="mh-mark mh-guess mh-word-${c}">${L.length === 1 ? `${it(L[0])}${xD(0)}` : `${it(L[0])} ${xD(1)} + ${it(L[1])}${xD(0)}`}</span>`);
      };
      const rowAt = (stages) => whyRow(lhs, m.fractions.map((f, fi) =>
        `${fi ? "+ " : ""}${frac(numAt(fi, stages[f.base]), den(fi, { key: `d${fi}`, marks: stages[f.base] === 2 }))}`));
      const out = [factored];
      // how many fractions does a repeated factor give? (the question before the line with the fractions)
      m.bases.forEach((b, bi) => {
        if (b.quad || b.m < 2) return;
        const cands = Array.from({ length: b.m + 1 }, (_, i) => i + 1);   // every count from 1 to the power + 1 (owner, 2026-12-01: 2 too)
        out.push(quiz(say("form", "askMany", "", [inl(bp(bi, b.m))]), "many", cands.map((n) => `n${n}`), `n${b.m}`, Object.fromEntries(cands.map((n) => [`n${n}`, num(n)]))));
      });
      const parts = [];
      const st = m.bases.map(() => 0);
      m.bases.forEach((b, bi) => {
        const c = col(bi), dIn = b.quad ? 2 : 1;
        const L0 = m.fractions.find((f) => f.base === bi).letters[0], li = LETTERS.indexOf(L0);
        const guess = (d) => [`${it(L0)}`, `${it(L0)} ${X} + ${it(LETTERS[li + 1])}`, `${it(L0)} ${X}² + ${it(LETTERS[li + 1])} ${X} + ${it(LETTERS[li + 2])}`][d];
        const labels = Object.fromEntries([0, 1, 2].map((d) => [`deg${d}`, `deg ${num(d)} → ${guess(d)}`]));
        const askL = [bi ? gap(say("form", "ask", "", [`mh-word-${c}`])) : say("form", "ask", "", [`mh-word-${c}`]), row(`deg(${word(c)}) = ?`)];
        st[bi] = 1; parts.push({ html: quiz(rowAt([...st]), "degG", ["deg0", "deg1", "deg2"], `deg${dIn - 1}`, labels), because: askL });
        st[bi] = 2; parts.push({ html: rowAt([...st]), because: [row(`deg(${word(c)}) = ${num(dIn)} − 1 = ${deg(num(dIn - 1))} ${BECAUSE} deg${T(c, br(b, true))} = ${deg(num(dIn))}`)] });
        st[bi] = 3; parts.push({ html: rowAt([...st]), because: [] });
      });
      const steps = explainedSteps("form", dotsRow, parts, formRow);
      return [...out, steps[0], say("form", "general"), ...steps.slice(1)];
    }
    // the same denominator: what each fraction lacks (asked), all on D, then × D: the identity
    case "multiply": {
      const out = m.fractions.map((f, fi) => {
        const right = restH(fi, { plain: true }), own = den(fi, { plain: true }), all = Dfact("", { plain: true });
        const order = [["a", right], ["b", own], ["c", all]];
        const rot = order.map((_, i) => order[(i + fi) % 3]);            // the right answer not always at the same place
        const labels = Object.fromEntries(rot.map(([, h], i) => [["a", "b", "c"][i], h]));
        const ans = ["a", "b", "c"][rot.findIndex(([key]) => key === "a")];
        return quiz(say("multiply", "askFirst", "", [inl(frac(m.fractions[fi].letters.length === 1 ? it(m.fractions[fi].letters[0]) : `${it(m.fractions[fi].letters[0])} ${X} + ${it(m.fractions[fi].letters[1])}`, own))]), "lack", ["a", "b", "c"], ans, labels);
      });
      // every fraction on the same denominator D (each times what it lacks, highlighted): a sum, it breaks between its terms
      const same = sumRow(lhs, m.fractions.map((f, fi) => `${fi ? "+ " : ""}${frac(`${numer(fi, true)} · ${restH(fi, { added: true })}`, Dfact(`s${fi}-`))}`));
      return [...out, same, quiz(say("multiply", "askRid"), "rid", ["mul", "add", "div"], "mul"), multiplied];
    }
    case "values": {
      const p = plan(m, way), out = [named(multiplied, "ident"), say("values", "always")];
      out.push(say("values", way === "coefs" ? "coefsIntro" : way === "values" ? "valuesIntro" : "zero"));
      out.push(say("values", "otherWays"));
      const known = {};
      p.rootEqs.forEach((r, i) => {
        const { lines, eq } = at(r.x0, i, true);
        out.push(...lines);
        const L = letters.find((u) => eq.c[u]), c = eq.c[L], v = clean(eq.k / c);
        // the constant found, highlighted: the same highlight follows it to the system (owner, 2026-12-01)
        out.push(row(`${known1(U(L))} = ${Math.abs(c - 1) < 1e-12 ? "" : `${frac(num(eq.k), num(c))} = `}${k(`${L}v`, num(v))}`));
        known[L] = v;
      });
      const eqs = [];
      if (p.extra.length && p.extra[0].type === "coef") {
        // COMPARING THE COEFFICIENTS, the whole passage shown (owner, 2026-11-30: the understanding of the process first, the
        // solving after): the identity again, each product expanded, then distributed, then the terms of the same degree grouped,
        // the left side written with every power; every power of x keeps ONE colour (underline) from line to line; then the WHOLE
        // system, one equation per power in its colour; only then it is solved
        const pw = (kk) => (kk === 0 ? "" : kk === 1 ? X : V(`x${SUP[kk]}`));
        const P = (kk, h) => `<span class="mh-mark pl-p pl-p-${Math.min(kk, 3)}">${h}</span>`;
        /** one monomial c · body · x^k, its sign apart: [sign, html]; body "" = a number */
        const mono = (c, body, kk) => {
          const a = Math.abs(c), one = Math.abs(a - 1) < 1e-12;
          const coef = [!one || (!body && !kk) ? num(a) : "", body].filter(Boolean).join(" · ");   // 3 · A: a product of numbers
          return [c < 0 ? -1 : 1, P(kk, [coef, pw(kk)].filter(Boolean).join(" ") || num(a))];        // 3 · A x²: no dot before the power
        };
        const terms = (pairs) => signTerms(pairs);
        const polyP = (c) => { const n = c.length - 1, out = []; c.forEach((v, i) => { if (Math.abs(v) > 1e-12) out.push(mono(v, "", n - i)); }); return terms(out).join(" "); };
        // a factor of degree 2: its complex root would cancel it too; said, but we go on with identification (owner, 2026-12-01)
        const qb = m.bases.find((b) => b.quad);
        // the bracket dealt with no longer highlighted in the identity (the roots are done)
        const plainAgain = (line) => (p.rootEqs.length ? focus(-1, line) : line);
        if (qb && way !== "coefs") out.push(plainAgain(gap(say("values", "complexNote", "", [inl(br(qb)), `${X} = ${cx(quadRoot(qb.quad))}`]))));
        markKnown = new Set(Object.keys(known));
        const restLine = say("values", way === "coefs" ? "expand" : "rest", "", [Object.keys(known).map((L) => known1(it(L))).join(", ")]);
        out.push(qb && way !== "coefs" ? restLine : plainAgain(gap(restLine)));
        // 1. the identity (the products), 2. each product expanded, 3. distributed, 4. grouped by power
        out.push(sumRow(polyHTML(Rc, fmt), products({ plain: true })));
        out.push(say("values", "expandEach"));
        const Rp = polyP(Rc.length ? Rc : [0]);
        out.push(sumRow(Rp, m.unknowns.map((u, i) => { const single = u.P.filter((v) => Math.abs(v) > 1e-12).length === 1;
          return `${i ? "+ " : ""}${U(u.L)} · ${single ? polyP(u.P) : `(${polyP(u.P)})`}`; })));
        const dist = [];
        m.unknowns.forEach((u) => { const n = u.P.length - 1; u.P.forEach((v, i) => { if (Math.abs(v) > 1e-12) dist.push(mono(v, U(u.L), n - i)); }); });
        out.push(sumRow(Rp, terms(dist)));
        out.push(say("values", "group"));
        const grouped = [];
        for (let kk = m.degD - 1; kk >= 0; kk--) {
          const e = asEq(m.eqs[kk].coefs, 0), t = termsH(e.c), many = Object.keys(e.c).length > 1;
          if (t) grouped.push([1, P(kk, `${many ? `(${t})` : t}${kk ? ` ${pw(kk)}` : ""}`)]);
        }
        out.push(sumRow(Rp, terms(grouped)));
        // the left side with EVERY power, even those with the coefficient 0 (written once in full, then the classical notation)
        out.push(say("values", "full"));
        const leftFull = [];
        for (let kk = m.degD - 1; kk >= 0; kk--) { const c = clean(coefAt(Rc, kk)); leftFull.push([1, P(kk, `${c < 0 ? `(${num(c)})` : num(c)}${kk ? ` ${pw(kk)}` : ""}`)]); }
        out.push(sumRow(terms(leftFull).join(" "), terms(grouped)));
        // the whole system: the coefficients of each power are equal on both sides
        out.push(say("values", "identify"));
        // one equation per press, its power before it with an arrow (never ":"), then the big brace: a system to solve
        // (owner, 2026-12-01); the system stays ONE line of the board (named, then moveDown)
        const sys = [];
        for (let kk = m.degD - 1; kk >= 0; kk--) {
          // the label x³ … x⁰ with <sup>: the italic font has no ⁰
          const q = asEq(m.eqs[kk].coefs, m.eqs[kk].rhs);
          sys.push({ label: P(kk, `${X}<sup>${kk}</sup>`), eq: P(kk, `${num(q.k)} = ${termsH(q.c) || num(0)}`) });
          out.push(sys.length === 1 ? named(systemRow(sys), "sys") : moveDown(systemRow([...sys]), "sys"));
        }
        out.push(moveDown(systemRow(sys, { brace: true }), "sys"));
        markKnown = new Set();
        out.push(...lateAndSolved(Array.from({ length: m.degD }, (_, i) => m.degD - 1 - i).map((kk) => ({ label: P(kk, `${X}<sup>${kk}</sup>`), q: asEq(m.eqs[kk].coefs, m.eqs[kk].rhs), wrap: (h) => P(kk, h) })), known));
      } else if (p.extra.length) {
        const entries = [];
        const cpx = p.extra.filter((e) => e.type === "complex"), vals = p.extra.filter((e) => e.type === "value");
        cpx.forEach((e, i) => { const r = atComplex(e, i); out.push(...r.lines); entries.push(...r.entries); });
        if (vals.length) out.push(focus(-1, gap(say("values", cpx.length ? "moreAfter" : "more", "", [Object.keys(known).join(", ")]))));
        vals.forEach((e, i) => { const { lines, eq } = at(e.x0, i + 1, false); out.push(...lines); entries.push({ label: `${X} = ${num(e.x0)}`, q: eq, wrap: (h) => h }); });
        // the equations together: a system, the known letters still highlighted letters
        markKnown = new Set(Object.keys(known));
        out.push(gap(say("values", "together")), systemRow(entries.map((en) => ({ label: en.label, eq: `${num(en.q.k)} = ${termsH(en.q.c) || num(0)}` })), { brace: true }));
        markKnown = new Set();
        out.push(...lateAndSolved(entries, known));
      }
      return out;
    }
    case "result": {
      const v = m.values, byL = Object.fromEntries(letters.map((L, i) => [L, v[i]]));
      // first the FORM with its letters (a reminder), then the values put in (highlighted, each letter travels to its value),
      // then the result written classically (owner, 2026-12-01)
      const Qt = m.proper ? [] : [`${k("Q", polyHTML(m.q, fmt))}`];
      const letterOf = (L, put) => k(`c${L}`, put ? hi(neg(byL[L])) : it(L));
      const numOf = (f, put) => (f.letters.length === 1 ? letterOf(f.letters[0], put) : `${letterOf(f.letters[0], put)} ${X} + ${letterOf(f.letters[1], put)}`);
      const formWith = (put) => sumRow(k("F", `F(${X})`), [...Qt, ...m.fractions.map((f, fi) => frac(numOf(f, put), den(fi, { key: `d${fi}` })))].map((t, i) => (i ? `+ ${t}` : t)));
      const pre = [say("result", "form"), formWith(false), formWith(true)];
      const pairs = m.proper ? [] : [[1, k("Q", polyHTML(m.q, fmt))]];
      m.fractions.forEach((f, fi) => {
        const d = den(fi, { key: `d${fi}` });
        if (f.letters.length === 1) {
          const a = byL[f.letters[0]];
          if (Math.abs(a) > 1e-12) pairs.push([a < 0 ? -1 : 1, frac(k(`${f.letters[0]}v`, num(Math.abs(a))), d)]);
        } else pairs.push([1, frac(polyHTML([byL[f.letters[0]], byL[f.letters[1]]], fmt), d)]);
      });
      return [...pre, final(sumRow(k("F", `F(${X})`), signTerms(pairs)))];   // framed: the work is done
    }
    default: return [row("")];
  }
}

/** the example's values, in the flowchart (labels: values / both), plain text */
const kindOf = (m) => { const rep = m.bases.some((b) => !b.quad && b.m > 1), quad = m.bases.some((b) => b.quad);
  return rep && quad ? "both" : rep ? "repeated" : quad ? "quadratic" : "distinct"; };
export function generalDetail(id, ex, fmt = String, way = "roots") {
  const m = model(ex), t = (c) => polyText(c, fmt).replace(/-/g, "−"), n = (v) => fracText(v, fmt).replace("-", "−");
  const fac = (b) => (b.quad ? `(${t(b.quad)})` : `(x ${b.r < 0 ? "+" : "−"} ${fracText(Math.abs(b.r), fmt)})${SUP[b.m] || ""}`);
  const letters = m.unknowns.map((u) => u.L);
  const vals = letters.map((L, i) => `${L} = ${n(m.values[i])}`).join(" ; ");
  const form = m.bases.map((b) => `deg ${b.quad ? "1" : "0"}`).join(" ; ");
  return {
    proper: `deg N(x) = ${m.degN} ; deg D(x) = ${m.degD}`,
    divide: m.proper ? "" : `Q(x) = ${t(m.q)} ; R(x) = ${t(m.R)}`,
    factor: `D(x) = ${m.bases.map(fac).join(" · ")}`,
    kind: m.bases.map(fac).join(" · "),
    // only the node of this example's way shows its values
    [{ distinct: "form", repeated: "formRep", quadratic: "formQuad", both: "formMix" }[kindOf(m)]]: form,
    multiply: letters.join(", "),
    values: vals,
    result: `${m.proper ? "" : `Q(x) = ${t(m.q)} ; `}${vals}`,
  }[id] || "";
}
