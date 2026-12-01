// A formula typed by the student, f(x) = …, read without eval (a small parser) and integrated numerically.
//   numbers 0,5 or 0.5 ; x ; + − * · × / ^ ² ³ ; brackets ; implicit products (2x, 3(x + 1), x sin(x)) ;
//   sin cos tan exp ln log sqrt √ abs ; constants pi π e.
// compileFormula(text) → { ok, f, F, lo, error }: f the function, F an antiderivative (a table of Simpson sums, step 0,01),
// lo the smallest x from which f exists up to the right end of the window (ln(x): 0,1).

const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, "√": Math.sqrt, abs: Math.abs,
};
const CONSTS = { pi: Math.PI, "π": Math.PI, e: Math.E };

function tokenize(src) {
  const s = src.replace(/\s+/g, " ").trim(), out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === " ") { i++; continue; }
    const num = /^\d+(?:[.,]\d+)?|^[.,]\d+/.exec(s.slice(i));
    if (num) { out.push({ t: "num", v: parseFloat(num[0].replace(",", ".")) }); i += num[0].length; continue; }
    const id = /^(sqrt|sin|cos|tan|exp|ln|log|abs|pi|x|e|π|√)/i.exec(s.slice(i));
    if (id) {
      const w = id[0].toLowerCase();
      out.push(w === "x" ? { t: "x" } : w in FUNCS ? { t: "fn", v: w } : { t: "const", v: CONSTS[w] });
      i += id[0].length; continue;
    }
    if ("+-−".includes(c)) { out.push({ t: c === "+" ? "+" : "-" }); i++; continue; }
    if ("*·×".includes(c)) { out.push({ t: "*" }); i++; continue; }
    if ("/÷:".includes(c)) { out.push({ t: "/" }); i++; continue; }
    if (c === "^") { out.push({ t: "^" }); i++; continue; }
    if (c === "²" || c === "³") { out.push({ t: "^" }, { t: "num", v: c === "²" ? 2 : 3 }); i++; continue; }
    if ("([{".includes(c)) { out.push({ t: "(" }); i++; continue; }
    if (")]}".includes(c)) { out.push({ t: ")" }); i++; continue; }
    throw new Error(`« ${c} »`);
  }
  return out;
}

/** Parse into a JS function of x (closures; no eval). Throws on a syntax error. */
export function parseFormula(src) {
  const tk = tokenize(src);
  let p = 0;
  const peek = () => tk[p], eat = (t) => (tk[p]?.t === t ? tk[p++] : null);
  const startsPrimary = (k) => k && ["num", "x", "const", "fn", "("].includes(k.t);
  function expr() {
    let a = term();
    for (;;) {
      if (eat("+")) { const l = a, r = term(); a = (x) => l(x) + r(x); }
      else if (eat("-")) { const l = a, r = term(); a = (x) => l(x) - r(x); }
      else return a;
    }
  }
  function term() {
    let a = unary();
    for (;;) {
      if (eat("*")) { const l = a, r = unary(); a = (x) => l(x) * r(x); }
      else if (eat("/")) { const l = a, r = unary(); a = (x) => l(x) / r(x); }
      else if (startsPrimary(peek())) { const l = a, r = power(); a = (x) => l(x) * r(x); }   // 2x, 3(x + 1), x sin(x)
      else return a;
    }
  }
  function unary() {
    if (eat("-")) { const u = unary(); return (x) => -u(x); }
    if (eat("+")) return unary();
    return power();
  }
  function power() {
    const base = primary();
    if (eat("^")) { const e = unary(); return (x) => base(x) ** e(x); }
    return base;
  }
  function primary() {
    const k = tk[p++];
    if (!k) throw new Error("…");
    if (k.t === "num") return () => k.v;
    if (k.t === "const") return () => k.v;
    if (k.t === "x") return (x) => x;
    if (k.t === "fn") { const arg = power(), g = FUNCS[k.v]; return (x) => g(arg(x)); }
    if (k.t === "(") { const e = expr(); if (!eat(")")) throw new Error(")"); return e; }
    throw new Error("?");
  }
  const f = expr();
  if (p < tk.length) throw new Error("?");
  return f;
}

const X0 = -2, X1 = 8, STEP = 0.01;           // the table of F covers the window with a margin
const simpson = (f, a, b) => ((b - a) / 6) * (f(a) + 4 * f((a + b) / 2) + f(b));

export function compileFormula(text, xmin = -1, xmax = 7) {
  let f;
  try { f = parseFormula(text); } catch (e) { return { ok: false, error: e.message }; }
  const safe = (x) => { const y = f(x); return Number.isFinite(y) && Math.abs(y) < 1e6 ? y : NaN; };   // 1/x near 0: does not exist
  // where f exists: from the last point where it does not, to the right end of the window
  let bad = -Infinity, any = false;
  for (let x = xmin; x <= xmax + 1e-9; x += STEP) { if (Number.isFinite(safe(x))) any = true; else bad = x; }
  if (!any) return { ok: false, error: "∅" };
  let lo = bad === -Infinity ? xmin : Math.ceil((bad + STEP) * 10 - 1e-9) / 10;
  while (lo < xmax && !Number.isFinite(safe(lo))) lo = Math.round((lo + 0.1) * 10) / 10;   // ln(x): not at 0, from 0,1
  // F: Simpson cell by cell from an anchor where f exists, outwards; NaN beyond a point where f does not exist
  const n = Math.round((X1 - X0) / STEP), T = new Float64Array(n + 1).fill(NaN);
  const anchor = Math.round((Math.max(lo, Math.min(0, xmax)) - X0) / STEP);
  T[anchor] = 0;
  for (let k = anchor; k < n; k++) { const v = simpson(safe, X0 + k * STEP, X0 + (k + 1) * STEP); T[k + 1] = T[k] + v; }
  for (let k = anchor; k > 0; k--) { const v = simpson(safe, X0 + (k - 1) * STEP, X0 + k * STEP); T[k - 1] = T[k] - v; }
  const F = (x) => {
    if (!(x >= X0 && x <= X1)) return NaN;
    const k = Math.min(n - 1, Math.floor((x - X0) / STEP)), xk = X0 + k * STEP;
    return T[k] + simpson(safe, xk, x);
  };
  return { ok: true, f: safe, F, lo };
}

/** The formula as it is shown: centre dot, decimal comma, x² and powers raised (text escaped: it was typed). */
export function prettyFormula(text) {
  let t = text.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  t = t.replace(/\s*[*×]\s*/g, " · ").replace(/(\d)\.(\d)/g, "$1,$2").replace(/-/g, "−");
  t = t.replace(/\s*([+−/])\s*/g, " $1 ").replace(/\(\s*−\s*/g, "(−").replace(/^\s*−\s*/, "−");
  t = t.replace(/\^\s*−\s*/g, "^−").replace(/\^\s*2(?!\d)/g, "²").replace(/\^\s*3(?!\d)/g, "³");
  return t.replace(/\^\s*(\([^()]*\)|−?[\w,.π]+)/g, (_, e) => "<sup>" + e.replace(/^\((.*)\)$/, "$1") + "</sup>");
}
