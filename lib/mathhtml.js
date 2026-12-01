// Writing formulas in HTML for every applet (no library: light, works offline, follows the colour tokens and Formula size).
//   frac(n, d)      a fraction with a real bar, its numerator above its denominator
//   k(key, html)    a piece that travels when the formula changes (lib/morph.js); the key is the piece's identity
//   row(html)       one line of a formula (several rows: a calculation one step per line)
// Pure functions (no DOM): unit-tested, usable by the build.

export const frac = (n, d) => `<span class="mh-frac"><span class="mh-num">${n}</span><span class="mh-den">${d}</span></span>`;
export const k = (key, html) => `<span class="mh-k" data-k="${key}">${html}</span>`;
export const row = (html) => `<div class="mh-row">${html}</div>`;
/** brackets that grow with what they hold (a fraction inside) */
export const paren = (html) => `<span class="mh-paren">(</span>${html}<span class="mh-paren">)</span>`;

/**
 * Mathematics written inside a TEXT, properly (owner, 2026-11-30: never a slanted fraction bar, always written as in maths):
 * content strings put it between dollars, "$A/(x − x₁) + B/(x − x₂)$", and rich() (lib/applet.js) renders it with mathInline():
 *   a / b          a fraction with a real bar; the brackets that only group an operand are dropped: (x + 1)/(x − 2), not (x − 1)²
 *   x, A, p        single letters in italics; N(x), D(x), F(x): the name upright, its variable in italics; deg, numbers upright
 *   x², x₁, y_max  superscripts and subscripts (Unicode, or _ for a word)
 * Never put a colour token {…:…} or HTML inside $…$.
 */
export function mathInline(src, tail = "") {   // tail: the punctuation right after the formula, kept with it
  const toks = String(src).match(/\s+|[()]|\/|[A-Za-zα-ωΔΣ][A-Za-zα-ω]*(?:_[A-Za-z0-9]+)?[₀-₉]*|\d+(?:[.,]\d+)?|[⁰¹²³⁴⁵⁶⁷⁸⁹]+|./gu) || [];
  let i = 0;
  // a sequence until ")" (or the end): items are { html, kind, inner? } and "/" signs
  const seq = () => {
    const items = [];
    while (i < toks.length && toks[i] !== ")") {
      const t = toks[i++];
      if (t === "(") { const inner = seq(); i++; items.push({ kind: "group", inner, html: paren(join(inner)) }); continue; }
      if (/^[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/u.test(t) && items.length) { const p = items.at(-1); p.html += t; p.kind = "atom"; continue; }
      if (/^[A-Za-zα-ωΔΣ]/u.test(t)) {
        if (toks[i] === "(" && t.length === 1 && /[A-Z]/.test(t)) {       // a function: N(x), D(x)
          i++; const inner = seq(); i++;
          items.push({ kind: "atom", html: `<span class="mh-fn mh-fn-${t}">${t}(${join(inner)})</span>` });   // mh-fn-N: a scene may colour N(x)
        } else {
          // y_max → y with "max" below; a single letter (or Δ + a letter) in italics, a word (deg, sin) upright
          const [base, sub] = t.split("_"), core = base.replace(/[₀-₉]+$/u, "").replace(/^Δ(?=.)/u, "");
          const b = core.length === 1 ? `<i>${base}</i>` : base;
          items.push({ kind: "atom", html: sub ? `${b}<sub>${sub}</sub>` : b });
        }
        continue;
      }
      items.push({ kind: t === "/" ? "slash" : /^\s+$/.test(t) ? "space" : "atom", html: t === "<" ? "&lt;" : t === ">" ? "&gt;" : t });
    }
    // fractions: an operand, "/", an operand (spaces around "/" ignored)
    const out = [];
    for (let j = 0; j < items.length; j++) {
      if (items[j].kind !== "slash") { out.push(items[j]); continue; }
      while (out.length && out.at(-1).kind === "space") out.pop();
      let n = j + 1;
      while (items[n]?.kind === "space") n++;
      const a = out.pop(), b = items[n];
      const bare = (o) => (o.kind === "group" ? join(o.inner) : o.html);
      out.push({ kind: "atom", html: frac(bare(a), bare(b)) });
      j = n;
    }
    return out;
  };
  const join = (items) => items.map((o) => o.html).join("");
  // ONE block (owner, 2026-11-30: never cut an equation across lines): the formula moves whole to the next line; a formula wider
  // than the line may break only BEFORE an "=" (each member is a block that never breaks)
  const items = seq(), chunks = [[]];
  items.forEach((o, i) => { if (o.html === "=" && i > 0) chunks.push([]); chunks.at(-1).push(o); });
  const parts = chunks.map((c, i) => `<span class="mh-chunk">${join(c).trim()}${i === chunks.length - 1 ? tail : ""}</span>`);
  return `<span class="mh-inline">${parts.join(" ")}</span>`;
}

/**
 * A step justified by the lines under it (owner, 2026-11-30: students learn to justify): left = right, with an arrow from the left
 * member to the right one, drawn by drawWhy() in the colour of the word "because" that opens each justification line (BECAUSE,
 * replaced by the player with the word of the language). One justification per line.
 */
export const whyRow = (left, right) => (Array.isArray(right)
  ? `<div class="mh-row mh-why-row mh-sum"><span class="mh-sum-l"><span class="mh-why-l">${left}</span> =</span><span class="mh-why-r mh-sum-r">${sumTerms(right)}</span></div>`
  : `<div class="mh-row mh-why-row"><span class="mh-why-l">${left}</span> = <span class="mh-why-r">${right}</span></div>`);

/**
 * A long SUM on one line of the board (owner, 2026-11-30: a long line made the whole board tiny on a phone): left = t₁ + t₂ + …,
 * written whole when it fits; when it does not, it breaks only BETWEEN TERMS, before a "+" or "−", the continuation under the
 * first term (each term stays whole, like each member of an equation, rule 36). terms: html, each after the first starting with
 * its sign ("+ …", "− …"); signTerms() writes them from [sign, html] pairs. left = "": the sum alone.
 */
export const sumTerms = (terms) => terms.map((t) => `<span class="mh-sum-t">${t}</span>`).join("");
export const sumRow = (left, terms) => `<div class="mh-row mh-sum">${left ? `<span class="mh-sum-l">${left} =</span>` : ""}<span class="mh-sum-r">${sumTerms(terms)}</span></div>`;
/** [[+1 | −1, html], …] → the terms of sumRow: the first with "−" only when negative, the others with "+ " or "− " */
export const signTerms = (pairs) => pairs.map(([sg, h], i) => (i ? `${sg < 0 ? "−" : "+"} ${h}` : `${sg < 0 ? "−" : ""}${h}`));
export const BECAUSE = "{because}";
/** draws the arrows of the whyRow lines in a box (after the content is in place and fitted; DOM only) */
export function drawWhy(box) {
  // the arrow only while its justification is on the board (owner, 2026-12-01): a "because" line written after the row (and
  // before the next justified row); the row keeps its room, so nothing moves when the arrow appears
  const seq = [...box.querySelectorAll(".mh-why-row, .mh-because")];
  for (const r of box.querySelectorAll(".mh-why-row")) {
    r.querySelector(":scope > .mh-why-arrow")?.remove();
    const l = r.querySelector(".mh-why-l"), rr = r.querySelector(".mh-why-r");
    if (!l || !rr) continue;
    const after = seq[seq.indexOf(r) + 1];
    if (!after?.classList.contains("mh-because")) continue;
    const R = r.getBoundingClientRect(), a = l.getBoundingClientRect(), b = rr.getBoundingClientRect();
    if (!R.width) continue;
    const em = parseFloat(getComputedStyle(r).fontSize) || 16;
    const y = Math.max(a.bottom, b.bottom) - R.top + 0.4 * em, depth = 0.4 * em;   // below the underlines of the tracks
    const x1 = a.left + a.width / 2 - R.left, x2 = b.left + b.width / 2 - R.left, xm = (x1 + x2) / 2;
    // the head: along the curve's direction at its end (P2 − P1 of the quadratic)
    const dx = x2 - xm, dy = -depth, n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n, h = 0.45 * em, w = 0.28 * em;
    const p = (s, t) => `${(x2 - ux * h + s * -uy * w).toFixed(1)},${(y - uy * h + s * ux * w).toFixed(1)}`;
    r.insertAdjacentHTML("beforeend", `<svg class="mh-why-arrow" aria-hidden="true" width="${R.width}" height="${y + depth + em}"><path d="M ${x1.toFixed(1)} ${y.toFixed(1)} Q ${xm.toFixed(1)} ${(y + 2 * depth).toFixed(1)} ${x2.toFixed(1)} ${y.toFixed(1)}" /><polyline points="${p(1)} ${x2.toFixed(1)},${y.toFixed(1)} ${p(-1)}" /></svg>`);
  }
}

/**
 * A line that comes back further down (owner, 2026-11-30: after its justifications, the calculation goes on from the justified
 * line, so it moves below them): named(html, id) marks a line on the board, moveDown(html, id) writes it again at the bottom and
 * removes it from its old place (its keyed pieces travel down). Both stay strings for every other use.
 */
export const named = (html, id) => Object.assign(new String(html), { line: id });
export const moveDown = (html, id) => Object.assign(new String(html), { take: id });
/** the same line, written again IN ITS PLACE with more on it (its explanation: owner, 2026-11-30, first the result, then why) */
export const explain = (html, id, add = []) => Object.assign(new String(html), { swap: id, add, ...(html?.quiz ? { quiz: html.quiz } : {}) });
// add: the lines written under it in the same step (its "because" lines: one explanation shown whole at once, owner 2026-11-30)

/**
 * The whole "result, then why" sequence as frames (owner, 2026-11-30), the pattern to reuse in every method:
 *   1. the result alone, plain (the student can guess why);
 *   2. each part's explanation, whole, one part per press (the line again in its place with its marks, and its "because" line);
 *   3. the line back under its explanations, plain again: the calculation goes on from it.
 * explainedSteps("form", plainHTML, [{ html: lineWithPart1Marked, because: [row1] }, { html: lineWithAllMarked, because: [row2] }])
 */
export const explainedSteps = (id, plain, parts, after = plain, { stay = false } = {}) =>
  [named(plain, id), ...parts.map((p) => explain(p.html, id, p.because)), stay ? explain(after, id) : moveDown(after, id)];
// stay: the line goes back to the classical notation IN ITS PLACE (its explanation lines stay under it), e.g. the degrees of N
// and D before the question. ALWAYS: classical notation first, the optional exponents / coefficients only in the explanation,
// classical again after it (owner, 2026-11-30; Playbook).

/**
 * A line of WORDS on the board (an explanation in a sentence, in the language of the page; owner, 2026-11-30: say why a step is
 * allowed before doing it). say("values", "always") is replaced by the player with nodes.values.board.always from the content
 * (rich text: $…$ maths, <b>). Extra html (a formula) may follow the words on the same line.
 */
// params: words put in the text in place of {1}, {2}… (e.g. the name of an unknown), before it is rendered
export const say = (node, key, after = "", params = []) =>
  `<div class="mh-row mh-say">{w:${node}.${key}${params.map((p) => `|${p}`).join("")}}${after ? ` <span class="mh-inline">${after}</span>` : ""}</div>`;

/**
 * A question INSIDE a step (owner, 2026-11-30: a question asked on the board gets answers to choose from): the frame shows answer
 * buttons under the board; Next first shows the right one (green ✓, the others faded red ✗, and what it means), then goes on.
 * quiz(line, "deg", ["deg0", "deg1", "deg2"], "deg0"); texts in content: nodes.<id>.quiz.<qid> = { choices, then, wrong } (the question itself is on the board: say()).
 */
// labels: the buttons' texts when they depend on the example ({ key: html }), else from the content
export const quiz = (line, id, choices, answer, labels = null) => Object.assign(typeof line === "string" ? new String(line) : line, { quiz: { id, choices, answer, labels } });

/** a line that opens a new part of an explanation (the second fraction, the second root): some space above it (owner, 2026-11-30) */
export const gap = (line) => Object.assign(new String(String(line).replace('class="mh-row', 'class="mh-row mh-gap')), line?.quiz ? { quiz: line.quiz } : {});

/** the final answer of a method: framed, so the student sees the work is done (owner, 2026-11-30) */
export const final = (line) => String(line).replace('class="mh-row', 'class="mh-row mh-final');

/**
 * A CUE: the little landmark a teacher still writes when he only calculates ("x = 2 :"), shown in "calculations only" and left
 * out of the full method (where a sentence says it already); with space above, since what follows is not the direct continuation
 * of the line before (owner, 2026-11-30)
 */
export const cue = (html) => `<div class="mh-row mh-cue mh-gap">${html}</div>`;

/**
 * A SYSTEM of equations (owner, 2026-12-01; Playbook): each equation on its own line, its label before it with a spaced arrow
 * (x³ ⟶ 0 = A + B, never ":"), the labels in one column, the equations in another; brace: true draws the big brace between the
 * arrows and the equations, which says "a system to solve". Written one equation per press, then the brace on the next press
 * (named / moveDown keep it ONE line of the board). rows: [{ label, eq, cls }] (cls: e.g. the colour of its power).
 */
export const systemRow = (rows, { brace = false } = {}) => `<div class="mh-row mh-system${brace ? " has-brace" : ""}" style="--sys-n: ${rows.length}">${
  rows.map((r, i) => `<span class="mh-sys-label${r.cls ? ` ${r.cls}` : ""}" style="grid-row: ${i + 1}">${r.label}<span class="mh-sys-arrow">⟶</span></span><span class="mh-sys-eq${r.cls ? ` ${r.cls}` : ""}" style="grid-row: ${i + 1}">${r.eq}</span>`).join("")
}${brace ? `<svg class="mh-brace" viewBox="0 0 10 100" preserveAspectRatio="none" aria-hidden="true"><path d="M9,1 C5,1 5,3 5,8 L5,43 C5,48 4,50 1,50 C4,50 5,52 5,57 L5,92 C5,97 5,99 9,99" vector-effect="non-scaling-stroke"/></svg>` : ""}</div>`;

/**
 * The PARTS of a calculation shown by colour (owner, 2026-12-01: in a division, which bit is N(x), D(x), Q(x), R(x), and the
 * correspondence from line to line): part("N", html) highlights the piece in the colour of N (CSS .mh-part-N, given by the
 * topic); with a name, part("N", html, "N(x)"), the name is written small under it (the line that shows what each part is).
 */
export const part = (key, html, name = "") => `<span class="mh-mark mh-part mh-part-${key}"${name ? ` data-name="${name}"` : ""}>${html}</span>`;
