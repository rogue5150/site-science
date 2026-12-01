// A METHOD, step by step (owner, 2026-11-29): like an animated slide show of a calculation, with questions that choose the
// way, and a flowchart that shows where the student is. Shared by every applet that teaches a method (maths, physics…):
// an applet only writes its method as DATA (nodes, links, formulas), the player does the rest.
//
//   method = {
//     start: "first",                       the first node
//     nodes: { id: {
//       kind: "step" | "question" | "end" | "later",   later = drawn in the flowchart, not built yet (greyed)
//       at: [col, row],                     its place in the flowchart (columns 0, 1, 2…; rows top to bottom)
//       next: "id",                         step: the node after it
//       choices: { key: "id", … },          question: each answer and the node it leads to
//       answer: (example) => "key",         question: the right answer for this example
//     } },
//     frames: (id, example) => [html, …],   the LINES each node writes, one per Next, each under the ones before (lib/mathhtml.js;
//                                           pieces with keys travel from their last place above)
//     nodes.<id>.words: "id2"              this node's questions use the texts of node id2 (several nodes, the same questions)
//     nodes.<id>.clear: true                this node starts a new board (a significant step): the lines above are wiped
//     detail: (id, example) => "text",     a short line with the example's values, in the flowchart (labels: values / both)
//     ways: ["a", "b"],                     optional: several ways of doing a part of the method, the student's choice (a menu at the
//                                           top of the formulas box, texts Lb.ways.label / Lb.ways.<key>; ?way= in the address);
//                                           frames(id, example, num, way) and detail(id, example, num, way) receive it
//   }
// Texts (content.<lang>.json, scene labels): nodes.<id>.title (flowchart and caption), .text (what happens), .question,
// .choices.<key> (button), .wrong.<key> (why that answer is not right here). The player's buttons: lib/ui-texts.js (mp*).
// The page (sceneLayout): the animation in the stage; the controls (Back / Next / Play, speed, restart) right under it; the
// flowchart (an svg: zoom, Image export, labels names / values / both) in the formulas box, beside the animation on a computer.

import { BECAUSE, drawWhy } from "./mathhtml.js";
import { el } from "./svg.js";
import { sliderHTML, labelsChoice, labelsName, segmented, selectRow } from "./controls.js";
import { makeZoomable } from "./zoom.js";
import { morph } from "./morph.js";

const BASE_MS = 1375;                     // one animation at 100 [%] (owner, 2026-12-01: 80 % of the former speed, 1100 ms)
const COL_W = 184, ROW_H = 96, BOX_W = 172, BOX_H = 66, PAD = 10, TOP = 96;   // TOP: room for the zoom buttons

export function methodPlayer({ layout, ui, Lb, rich, num, params, method, examples, exampleNames, onState }) {
  // the player's own words: common to every method (lib/ui-texts.js)
  const P = { detail: ui.mpDetail, detailFull: ui.mpDetailFull, detailCalc: ui.mpDetailCalc, because: ui.mpBecause, back: ui.mpBack, next: ui.mpNext, play: ui.mpPlay, pause: ui.mpPause, restart: ui.mpRestart, speed: ui.mpSpeed,
    speedName: ui.mpSpeedName, example: ui.mpExample, flowchart: ui.mpFlowchart, later: ui.mpLater, wrong: ui.mpWrong };
  const T = (id) => Lb.nodes[id] || {};
  let exId = Object.keys(examples)[0];
  let speed = 100;                         // [%]
  let mode = ["names", "values", "both"].includes(params?.get("labels")) ? params.get("labels") : "names";
  let detail = params?.get("detail") === "calc" ? "calc" : "full";    // calculations and explanations (default) / calculations only
  // the way chosen by the student for the part that has several (method.ways; owner, 2026-11-30: the student chooses the method)
  let way = method.ways ? (method.ways.includes(params?.get("way")) ? params.get("way") : method.ways[0]) : undefined;
  let history = [];                        // [{ id, frame }], the way so far (Back walks it back)
  let path = [];                           // the links taken: [from, to, choiceKey]
  let playing = false, timer = null, busy = Promise.resolve(), revealed = false;
  const ms = () => (matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : BASE_MS * 100 / speed);

  /* ---------- the animation (stage) ---------- */
  const stage = document.createElement("div");
  stage.className = "mp-stage";
  stage.innerHTML = `<div class="mp-caption"><span class="mp-step"></span><span class="mp-title"></span></div>
    <div class="mp-text"></div>
    <div class="mp-formula plot-eq" aria-live="polite"></div>
    <div class="mp-ask"><div class="mp-question"></div><div class="mp-choices" role="group"></div><div class="mp-feedback" aria-live="polite"></div></div>`;
  layout.stage.append(stage);
  const $ = (s) => stage.querySelector(s);
  const formula = $(".mp-formula");

  /* ---------- controls: Back / Next / Play, speed, example, restart ---------- */
  const ctl = document.createElement("div");
  ctl.innerHTML = `<div class="mp-nav">
      <button type="button" class="btn" data-mp="back">‹ ${P.back}</button>
      <button type="button" class="btn mp-play" data-mp="play">▶ ${P.play}</button>
      <button type="button" class="btn btn-primary" data-mp="next">${P.next} ›</button>
    </div>
    ${sliderHTML({ id: "mp-speed", text: P.speed, min: 25, max: 400, step: 25, value: 100 })}
    <div class="mp-ex"></div>
    <button type="button" class="btn mp-restart" data-mp="restart">↺ ${P.restart}</button>`;
  layout.controls.append(ctl);
  const btn = (k) => ctl.querySelector(`[data-mp="${k}"]`);
  const speedIn = ctl.querySelector("#mp-speed");
  speedIn.addEventListener("input", (e) => { speed = Math.max(25, Math.min(400, +e.target.value)); readouts(); });
  btn("back").addEventListener("click", () => { stop(); back(); });
  btn("next").addEventListener("click", () => { stop(); next(); });
  btn("play").addEventListener("click", () => (playing ? stop() : play()));
  btn("restart").addEventListener("click", () => { stop(); restart(); });

  // the example: 2 to 4 short names → buttons side by side (rule 32)
  const exEl = ctl.querySelector(".mp-ex");
  exEl.innerHTML = `<div class="control-row"><span class="control-label">${P.example}</span><div class="segmented" role="group">${
    Object.keys(examples).map((id) => `<button type="button" data-ex="${id}" data-text="${exampleNames[id]}">${exampleNames[id]}</button>`).join("")}</div></div>`;
  exEl.querySelectorAll("[data-ex]").forEach((b) => b.addEventListener("click", () => { stop(); setExample(b.dataset.ex); }));

  /* ---------- the flowchart (the drawing of the scene: zoom, Image, labels) ---------- */
  const flowBox = document.createElement("section");
  flowBox.className = "stage mp-flow";
  const ids = Object.keys(method.nodes);
  const cols = Math.max(...ids.map((i) => method.nodes[i].at[0])) + 1, rows = Math.max(...ids.map((i) => method.nodes[i].at[1])) + 1;
  const W = cols * COL_W + 2 * PAD, H = rows * ROW_H + PAD + TOP;
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": Lb.flowAria || "" }, flowBox);
  const gEdges = el("g", {}, svg), gNodes = el("g", {}, svg);
  const flowTitle = document.createElement("h4");
  flowTitle.className = "mp-flow-title";
  flowTitle.textContent = P.flowchart;
  layout.formulas.append(flowTitle, flowBox);
  // the way (a method menu goes with the calculation: at the top of the formulas box; long names → a drop-down, rule 32)
  if (method.ways) {
    const w = selectRow({ id: "mp-way", label: Lb.ways?.label || "", value: way,
      options: method.ways.map((v) => ({ value: v, text: Lb.ways?.[v] || v })),
      onChange: (v) => { way = v; stop(); drawFlow(); restart(); } });
    w.el.classList.add("mp-way");
    layout.formulas.prepend(w.el);
  }
  makeZoomable(svg, { stage: flowBox, labels: ui });

  // display box: labels of the flowchart (names = titles, values = the example's values, both)
  const labelsCtl = labelsChoice(ui, { value: mode, onChange: (v) => { mode = v; drawFlow(); summary(); } });
  layout.presentation.append(labelsCtl.el);
  const detailCtl = segmented({ label: P.detail, value: detail, stacked: true,
    options: [{ value: "full", text: P.detailFull }, { value: "calc", text: P.detailCalc }],
    onChange: (v) => { detail = v; stage.classList.toggle("is-calc", v === "calc"); summary(); restart(); } });
  stage.classList.toggle("is-calc", detail === "calc");
  layout.presentation.append(detailCtl.el ?? detailCtl);
  layout.onDisplay(() => { drawFlow(); sizeBoard(); render(0); });
  // the board's room changes (an answer's explanation appears under the buttons, on a phone): its newest line stays in sight
  if (typeof ResizeObserver === "function") new ResizeObserver(() => keepInView()).observe(formula);
  // a new width (a phone turned, a window resized): the board measured again
  let boardW = 0;
  window.addEventListener("resize", () => { if (formula.clientWidth && formula.clientWidth !== boardW) { boardW = formula.clientWidth; sizeBoard(); render(0); } });
  const summary = () => layout.setSummary(`${ui.labels} : ${labelsName(ui, mode)} ; ${detail === "calc" ? P.detailCalc : P.detailFull}`);

  const center = (id) => { const [c, r] = method.nodes[id].at; return { x: PAD + c * COL_W + COL_W / 2, y: TOP + r * ROW_H + ROW_H / 2 }; };
  const links = () => ids.flatMap((id) => {
    const n = method.nodes[id];
    if (n.next) return [[id, n.next, null]];
    if (n.choices) return Object.entries(n.choices).map(([key, to]) => [id, to, key]);
    return [];
  });

  function drawFlow() {
    gEdges.replaceChildren(); gNodes.replaceChildren();
    const cur = history.at(-1)?.id, seen = new Set(history.map((h) => h.id));
    const taken = new Set(path.map(([a, b]) => `${a}>${b}`));
    for (const [a, b, key] of links()) {
      const A = center(a), B = center(b), on = taken.has(`${a}>${b}`);
      const y1 = A.y + BOX_H / 2, y2 = B.y - BOX_H / 2;
      const d = A.x === B.x ? `M${A.x},${y1} V${y2}` : `M${A.x},${y1} V${(y1 + y2) / 2} H${B.x} V${y2}`;
      el("path", { class: `mp-edge${on ? " is-on" : ""}`, d, "marker-end": "url(#mp-head)" }, gEdges);
      if (key) {
        // the word beside the last part of its link, just above the node it leads to: several links from one question never
        // put their words on top of each other (4 answers: owner, 2026-11-30)
        const t = el("text", { class: `mp-edge-label${on ? " is-on" : ""}`, x: B.x + 6, y: y2 - 8, "text-anchor": "start" }, gEdges);
        t.textContent = T(a).edges?.[key] || T(a).choices?.[key] || key;   // a short word on the link (edges), else the answer
      }
    }
    const defs = el("defs", {}, gEdges);
    const m = el("marker", { id: "mp-head", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
    el("path", { d: "M0,0 L10,5 L0,10 z", class: "mp-head" }, m);
    for (const id of ids) {
      const n = method.nodes[id], C = center(id);
      const cls = ["mp-node", `mp-${n.kind}`, id === cur ? "is-current" : seen.has(id) ? "is-seen" : ""].join(" ");
      const g = el("g", { class: cls, "data-node": id }, gNodes);
      el("rect", { x: C.x - BOX_W / 2, y: C.y - BOX_H / 2, width: BOX_W, height: BOX_H, rx: n.kind === "question" ? BOX_H / 2 : 8 }, g);
      const detail = method.detail?.(id, examples[exId], num, way) || "";
      // a title on up to 2 lines (cut at a space), the example's values under it (labels: values / both)
      const wrap = (s, cls) => {
        const words = String(s || "").split(" "), out = [""];
        for (const w of words) { const l = out.length - 1; if ((out[l] + " " + w).trim().length > 19 && out[l]) out.push(w); else out[l] = (out[l] + " " + w).trim(); }
        return out.slice(0, 2).map((t) => [t, cls]);
      };
      const lines = mode === "names" || !detail ? wrap(T(id).title, "mp-node-title") : mode === "values" ? wrap(detail, "mp-node-detail")
        : [...wrap(T(id).title, "mp-node-title").slice(0, 1), ...wrap(detail, "mp-node-detail").slice(0, 1)];
      lines.forEach(([s, cls], i) => {
        const t = el("text", { x: C.x, y: C.y + (i - (lines.length - 1) / 2) * 21 + 6, "text-anchor": "middle", class: cls }, g);
        t.textContent = s;
      });
      if (n.kind === "later") el("title", {}, g).textContent = P.later;
    }
  }

  /* ---------- playing ---------- */
  // "calculations only" (owner, 2026-11-30): the lines of the calculation, as a teacher solving it for himself writes them; the
  // explanations go (sentences, questions, "because" lines, the explanation steps), each line that is explained shows at once
  // as it ends up (a line moved down after its explanations takes its final form in its first place)
  const explanatory = (h) => h.includes("mh-say") || h.includes(BECAUSE) || h.includes("mh-word");
  function calcOnly(list) {
    const out = [], at = new Map();
    for (const f of list) {
      const h = String(f);
      if (f?.swap) { for (const l of f.add || []) if (!explanatory(String(l))) out.push(String(l)); continue; }
      if (f?.take) {
        if (at.has(f.take)) out[at.get(f.take)] = Object.assign(new String(h), { line: f.take });
        else out.push(f);
        continue;
      }
      if (explanatory(h)) continue;
      if (f?.line) at.set(f.line, out.length);
      out.push(f);
    }
    return out.length ? out : [list.find((f) => !explanatory(String(f))) ?? list[0]];
  }
  const frames = (id) => {
    const f = method.frames(id, examples[exId], num, way);
    return detail === "calc" ? calcOnly(f) : f.filter((x) => !String(x).includes("mh-cue"));   // the full method: its sentences say the cues
  };
  const node = () => method.nodes[history.at(-1).id];
  /** the question asked by the frame shown (lib/mathhtml.js quiz), with its texts; null when none */
  const curQuiz = () => {
    const { id, frame } = history.at(-1), q = frames(id)[frame]?.quiz;
    return q ? { ...q, t: T(id).quiz?.[q.id] || T(method.nodes[id].words).quiz?.[q.id] || {} } : null;   // words: another node's texts
  };

  /** the lines on the board at the current place: walk the way from the start, a node with clear: true wipes the board */
  function board(hist = history) {
    let lines = [], ids = [];
    hist.forEach(({ id, frame }, i) => {
      if (i === 0 || (frame === 0 && method.nodes[id].clear)) { lines = []; ids = []; }
      const f = frames(id), line = f[Math.min(frame, f.length - 1)];
      // a line written again further down (lib/mathhtml.js moveDown): it leaves its old place
      if (line?.swap && ids.includes(line.swap)) {                         // explain(): in its place, and its "because" lines
        lines[ids.lastIndexOf(line.swap)] = String(line);
        for (const l of line.add || []) { lines.push(String(l)); ids.push(null); }
        return;
      }
      const k = line?.take ? ids.lastIndexOf(line.take) : -1;
      if (k >= 0) { lines.splice(k, 1); ids.splice(k, 1); }
      lines.push(String(line ?? ""));
      ids.push(line?.line ?? line?.take ?? null);
    });
    return lines;
  }

  /** the board's HTML for a list of lines: colours on the newest ones only, the words of the content in place */
  function boardHTML(lines) {
    // colours only on the line being written and the one just above (owner, 2026-11-30): older lines are written plain, so the
    // colours never pile up, and the student reads the steps already understood without them (every mark: class mh-mark)
    // a justified line (whyRow) keeps its colours while its "because" lines are written under it (owner, 2026-11-30)
    // and, once it has come back under them (moveDown), with them
    // a line being explained (whyRow) keeps its colours, with every line written under it, while its explanation goes on
    let keep = 2;
    const why = lines.findLastIndex((l) => l.includes("mh-why-row"));
    if (why >= 0) keep = Math.max(2, lines.length - why);
    // the explanation is over (the line written plain again under its "because" lines): those lines are plain too
    else if (lines.length > 1 && lines.at(-2).includes(BECAUSE)) keep = 1;
    // a substitution keeps its highlight on all its lines while it is used (the chosen value, the line with it put in, the result)
    while (keep < lines.length && lines[lines.length - keep].includes("mh-sub") && lines[lines.length - keep - 1].includes("mh-sub")) keep++;
    // so does a run of lines whose colours follow one another (the powers of x, pl-p: the whole system stays coloured while written)
    // (a sentence between two such lines does not break the run: the colours go on from the identity to the system)
    // (the same for the parts of a division, mh-part: N, D, Q, R keep their colours from F = N / D to F = Q + R / D)
    for (const cls of ["pl-p", "mh-part", "mh-known"]) if (lines.at(-1)?.includes(cls)) {
      let j = lines.length - 1;
      while (j > 0 && (lines[j - 1].includes(cls) || (lines[j - 1].includes("mh-say") && lines[j - 2]?.includes(cls)))) j--;
      keep = Math.max(keep, lines.length - j);
    }
    const old = lines.slice(0, Math.max(0, lines.length - keep)), prev = lines.slice(Math.max(0, lines.length - keep), -1).join("");
    const html = `<div class="mp-board"><div class="mp-old">${old.join("")}</div>${prev}</div><div class="mp-new">${lines.at(-1) || ""}</div>`;
    // the word that opens a justification line, in the language of the page (lib/mathhtml.js whyRow)
    const words = html.replaceAll(BECAUSE, `<span class="mh-because">${P.because}</span>`)
      .replace(/\{w:([\w-]+)\.([\w-]+)((?:\|[^|}]*)*)\}/g, (_, nd, key, ps) => {           // say(): words of the content
        const params = ps.split("|").slice(1);
        return rich((T(nd).board?.[key] || "").replace(/\{(\d)\}/g, (m, i) => params[i - 1] ?? m));
      });
    return words;
  }

  /** what must be seen: the newest line, and the line being explained (whyRow) with everything under it when it fits; the board
   * scrolls to the newest line but never past the line being explained (owner, 2026-11-30: the fractions went out of sight) */
  function keepInView() {
    const bottom = formula.scrollHeight - formula.clientHeight;
    // the line being explained is pinned (CSS sticky): the board can always go down to its newest line
    formula.scrollTop = Math.max(0, bottom);
  }

  /** the board scrolls as little as possible (owner, 2026-11-30: the fractions went out of sight): its height is the tallest board of the whole
   * way of this example, measured once (example, language, display settings, width), so nothing moves from step to step */
  /** on a phone (controls under the frame): the frame keeps ONE height, the screen's minus the room down to the bottom of Back /
   * Play / Next, so the buttons are always visible under it (owner, 2026-11-30); the board takes what is left and scrolls */
  function fitFrame() {
    const frame = stage.parentElement, nav = ctl.querySelector(".mp-nav");
    frame.classList.remove("mp-fit");
    frame.style.removeProperty("--mp-under");
    const f = frame.getBoundingClientRect(), n = nav.getBoundingClientRect();
    if (!(n.top >= f.bottom - 1) || !f.height) return false;       // the controls beside the frame (a computer): nothing to do
    frame.style.setProperty("--mp-under", `${Math.ceil(n.bottom - f.bottom + 12)}px`);
    frame.classList.add("mp-fit");
    return true;
  }

  function sizeBoard() {
    if (fitFrame()) { formula.style.height = ""; return; }   // a phone: the frame decides, the board fills it
    const ex = examples[exId], walk = [];
    for (let id = method.start, guard = 0; id && guard < 50; guard++) {
      const n = method.nodes[id];
      if (n.kind === "later") break;
      frames(id).forEach((_, frame) => walk.push({ id, frame }));
      id = n.kind === "question" ? n.choices[n.answer(ex)] : n.next;
    }
    const m = formula.cloneNode(false);
    Object.assign(m.style, { position: "absolute", visibility: "hidden", height: "auto", overflow: "visible", width: `${formula.clientWidth}px`, left: "0", top: "0" });
    formula.parentElement.append(m);
    let tallest = 0;
    for (let k = 1; k <= walk.length; k++) {
      m.innerHTML = boardHTML(board(walk.slice(0, k)));
      fitFormula(m);
      tallest = Math.max(tallest, m.scrollHeight);
    }
    m.remove();
    // never taller than ~60 % of the screen (the buttons stay in reach on a phone); a longer board scrolls (keepInView)
    const em = parseFloat(getComputedStyle(formula).fontSize) || 16, cap = Math.max(15 * em, 0.6 * window.innerHeight);
    formula.style.height = tallest ? `${Math.ceil(Math.min(tallest + 2, cap))}px` : "";
  }

  function render(duration) {
    revealed = false;                       // a new place: its answer not shown yet
    const { id, frame } = history.at(-1), n = method.nodes[id], f = frames(id);
    const text = T(id);
    $(".mp-step").textContent = `${history.filter((h, i) => i === 0 || h.id !== history[i - 1].id).length}`;
    stage.dataset.node = id;                  // a method's CSS may style a step (e.g. the parts of a division in its texts)
    $(".mp-title").innerHTML = rich(text.title || "");
    $(".mp-text").innerHTML = detail === "calc" ? "" : rich(text.text || "");   // calculations only: no explanation
    // the board: every line written since the last node that starts a new board (clear: true), the newest at the bottom; the
    // lines above stay, only the new one is animated (owner, 2026-11-29)
    const words = boardHTML(board());
    // REAL ROOM on a phone (owner, 2026-12-01; Playbook): the frame has one height, so the step's text gives its room to the board
    // once the step has begun; it is read on the step's first line, and shown again on its last line only if the board still fits
    const fit = stage.parentElement?.classList.contains("mp-fit"), textEl = $(".mp-text");
    const last = frame >= f.length - 1 && f.length > 1;
    textEl.classList.toggle("is-folded", !!fit && frame > 0 && !last);
    busy = morph(formula, words, duration, { fit: (b) => { fitFormula(b); drawWhy(b); }, only: ".mp-new", reveal: keepInView }).then(() => {
      // the step's last line: the text again only if the whole board still fits
      if (fit && last && formula.scrollHeight > formula.clientHeight + 1) textEl.classList.add("is-folded");
      keepInView();
    });
    // a question: its buttons, once the last frame of the node is shown (always laid out: nothing moves, rule 4); or a question
    // asked by the frame itself (quiz), its buttons at once
    const qz = detail === "calc" ? null : curQuiz(), isQ = detail !== "calc" && (n.kind === "question" || !!qz);
    const ask = !!qz || (n.kind === "question" && frame >= f.length - 1);
    const keys = qz ? qz.choices : n.kind === "question" ? Object.keys(n.choices) : [];
    const label = (key) => (qz ? qz.labels?.[key] ?? qz.t.choices?.[key] : text.choices?.[key]) || key;
    // a question asked on the board is written there already: not again above its buttons
    $(".mp-question").innerHTML = isQ && !qz ? rich(text.question || "") : "";
    const btnText = (key) => (qz?.labels?.[key] ? `<span class="mh-inline">${label(key)}</span>` : rich(label(key)));
    $(".mp-choices").innerHTML = keys.map((key) => `<button type="button" class="btn mp-choice" data-choice="${key}" ${ask ? "" : "disabled"}>${btnText(key)}</button>`).join("");
    $(".mp-ask").classList.toggle("is-empty", !isQ);
    // no real room for the board with the text and the answers (under 30 % of the frame; on a phone the board's height does not
    // depend on its lines): the text folded at once
    if (fit && formula.clientHeight < 0.3 * (stage.parentElement?.clientHeight || 0)) textEl.classList.add("is-folded");
    const rightKey = () => (qz ? qz.answer : n.answer(examples[exId]));
    // a click on the right answer shows it too (green, red, what it means), and Next goes on, as with Next (owner, 2026-11-30)
    $(".mp-choices").querySelectorAll("[data-choice]").forEach((b) => b.addEventListener("click", () => {
      if (revealed) { if (b.dataset.choice === rightKey()) next(); return; }
      if (b.dataset.choice === rightKey()) { reveal(b.dataset.choice); revealed = true; } else choose(b.dataset.choice);
    }));
    $(".mp-feedback").textContent = "";
    $(".mp-feedback").classList.remove("is-then", "is-wrong");
    btn("back").disabled = history.length <= 1;
    const atEnd = n.kind === "end" && frame >= f.length - 1;   // an end node may have several lines too
    btn("next").disabled = atEnd;     // Next always goes on, a question included
    drawFlow();
    onState?.({ node: id, frame, done: atEnd, example: exId, path: path.map(([a, b]) => `${a}>${b}`) });
    // the question block is now laid out (on a phone it takes room from the board): scroll the board again
    busy = busy.then(keepInView);
  }

  /** the formula never wider than its box: a smaller font, never cut (rule 18b) */
  function fitFormula(box) {
    box.style.fontSize = "";
    const w = box.clientWidth, sw = box.scrollWidth;     // the widest line of the board
    if (sw > w && w > 0) box.style.fontSize = `${(parseFloat(getComputedStyle(box).fontSize) * w / sw * 0.97).toFixed(1)}px`;
  }

  function next() {
    const { id, frame } = history.at(-1), n = method.nodes[id], f = frames(id);
    const qz = detail === "calc" ? null : curQuiz();
    if (qz && !revealed) { reveal(qz.answer); revealed = true; return true; }   // a question on the board: its answer shown first
    if (frame < f.length - 1) history.push({ id, frame: frame + 1 });
    else if (n.kind === "step" && n.next) { path.push([id, n.next, null]); history.push({ id: n.next, frame: 0 }); }
    // a question: a first Next (or Play) SHOWS the answer: the right button bright green (✓), the others faded red (✗); it stays
    // until the next Next, which takes that way (owner, 2026-11-30); the student may answer with the buttons instead
    else if (n.kind === "question") {
      const key = n.answer(examples[exId]);
      if (detail !== "calc" && !revealed) { reveal(key); revealed = true; return true; }   // calculations only: no question shown
      choose(key);
      return true;
    }
    else return false;
    render(ms());
    return true;
  }

  function back() {
    if (history.length <= 1) return;
    const gone = history.pop(), prev = history.at(-1);
    if (gone.id !== prev.id) path.pop();
    render(ms() * 0.6);
  }

  /** show which answer is right: that button bright green (✓), the others faded red (✗), and under them what it means (the
   * conclusion, content "then", even if it repeats: owner, 2026-11-30) */
  function reveal(right) {
    const fb = $(".mp-feedback");
    fb.classList.remove("is-wrong");
    fb.classList.add("is-then");
    const qz = curQuiz();
    const then = qz ? qz.t.then : T(history.at(-1).id).then;
    fb.innerHTML = rich(then?.[right] ?? then?.["*"] ?? "");                // "*": the same text for every answer key
    $(".mp-choices").querySelectorAll("[data-choice]").forEach((b) => {
      b.disabled = false;
      b.classList.toggle("is-right", b.dataset.choice === right);
      b.classList.toggle("is-wrong", b.dataset.choice !== right);
    });
    keepInView();                                   // the explanation under the buttons took room from the board (a phone)
  }

  function choose(key) {
    const { id } = history.at(-1), n = method.nodes[id], ex = examples[exId];
    const qz = curQuiz();
    if (qz) {                                                                // a question on the board: a wrong answer, why
      if (key === qz.answer) return;
      $(".mp-choices").querySelector(`[data-choice="${key}"]`)?.classList.add("is-wrong");
      $(".mp-feedback").innerHTML = rich(qz.t.wrong?.[key] || qz.t.wrong?.["*"] || P.wrong);
      $(".mp-feedback").classList.add("is-wrong");
      return;
    }
    const right = n.answer(ex);
    if (key !== right) {
      $(".mp-choices").querySelector(`[data-choice="${key}"]`)?.classList.add("is-wrong");
      // a wrong answer: why, and the student tries again (the way never goes down a wrong branch)
      $(".mp-feedback").innerHTML = rich(T(id).wrong?.[key] || T(id).wrong?.["*"] || P.wrong);
      $(".mp-feedback").classList.add("is-wrong");
      return;
    }
    $(".mp-feedback").classList.remove("is-wrong");
    path.push([id, n.choices[key], key]);
    history.push({ id: n.choices[key], frame: 0 });
    render(ms());
  }

  function play() {
    playing = true;
    btn("play").textContent = `⏸ ${P.pause}`;
    const tick = () => {
      if (!playing) return;
      busy.then(() => {
        if (!playing) return;
        timer = setTimeout(() => { if (playing && !next()) stop(); else tick(); }, ms() * 1.6 + 1750);   // slowly, the questions answered too
      });
    };
    if (!next()) stop(); else tick();
  }
  function stop() {
    playing = false;
    clearTimeout(timer);
    btn("play").textContent = `▶ ${P.play}`;
  }

  function restart() { history = [{ id: method.start, frame: 0 }]; path = []; sizeBoard(); render(0); }
  function setExample(id) {
    exId = id;
    exEl.querySelectorAll("[data-ex]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.ex === id));
    restart();
  }
  function readouts() { ctl.querySelector("#mp-speed").value = speed; ctl.querySelector("#mp-speed-out").textContent = `${P.speedName} = ${num(speed)} [%]`; }

  readouts();
  summary();
  setExample(exId);
  return { setExample, restart, next, choose, get state() { return { history: [...history], path: [...path], exId }; } };
}
