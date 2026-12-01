// Conservation of energy: one engine for three situations (track, pendulum, launcher).
// The motion is simulated once per set of parameters (physics.js); two instants A and B can be put anywhere
// (sliders t_A, t_B, or drag the object / its ghost on the drawing); ▶ Play moves B.
// Under the drawing, a CASCADE shows the equation K_B + U_GB + U_DB = K_A + U_GA + U_DA + W_AB(F_mot) + W_AB(F_frott):
// the stacked bar "at A", the work of the motor (up), the work of friction (down), the stacked bar "at B".

import { el, arrow, label, anchor, autoScaleLabels } from "../../lib/svg.js";
import { animation } from "../../lib/anim.js";
import { segmented, sliderHTML, labelsChoice, labelsName, definitionsBox } from "../../lib/controls.js";
import { makeZoomable } from "../../lib/zoom.js";
import { makeTag } from "../../lib/labels.js";
import { draggable, toLocal } from "../../lib/drag.js";
import { createLesson } from "../../lib/lesson.js";
import { G, balance } from "./physics.js";

export const W = 800;
const CH = 270;                       // height of the cascade
const KV = 12;                        // velocity arrows [px per m/s]
const COLORS = { K: "c-velocity", UG: "c-weight", UD: "c-spring", Wm: "c-force", Wf: "c-bending", E: "c-total" };

// the text size (1.5 · the slider "Text size"): gaps between a label and its thing follow it
export const ts = () => 1.5 * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--text-k")) || 1);

export function createEnergyScene(args, cfg) {
  const { layout, scene, rich, names, num, units: U, ui, params, startStep, onStep } = args;
  const L = scene.labels, C = args.common;
  const p = Object.fromEntries(cfg.sliders.map((s) => [s.key, s.def]));
  const show = { v: true, forces: true, heights: true, cascade: true, ...Object.fromEntries(cfg.sliders.filter((s) => s.check).map((s) => [s.key, true])) };
  let labelMode = params?.get("labels") || "names";
  let tag = makeTag(labelMode);
  // a scalar (energy, work) with a value is a plain equality: K_A = 4,0 [J] (never ":", which is for vectors)
  const stag = (name, value) => (labelMode === "names" ? name : labelMode === "values" ? value : `${name} = ${value}`);
  let samples = [], iA = 0, iB = 0, speed = 1, world = null;
  // ▶ / ⏸ (lib/anim.js): the time runs at the chosen speed until the end
  const anim = animation((dt) => {
    iB = idx(samples[iB].t + dt * speed);
    if (iB >= samples.length - 1) anim.halt();
    update();
  });

  /* ---------- SVG ---------- */
  const H = () => cfg.sceneH + (show.cascade ? CH : 0);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H()}`, role: "img", "aria-label": scene.ariaLabel || "" }, layout.stage);
  autoScaleLabels(svg, { max: 1.2 });   // the labels are already 1.5 · the house size (--text-base)
  const worldG = el("g", {}, svg);
  const vecG = el("g", {}, svg);
  const handleG = el("g", {}, svg);
  const cascadeG = el("g", {}, svg);
  const legend = el("g", {}, svg);
  // the legend sits where each drawing has room (never under the zoom buttons, top right)
  const [lx, ly] = cfg.legend;
  arrow(legend, "c-velocity", { head: 12, width: 11 }).update(lx, ly, lx + 46, ly);
  anchor(label(legend, "small c-velocity"), "start").update(lx + 56, ly, C.legendVelocity);
  arrow(legend, "c-force", { head: 12, width: 15, open: true }).update(lx, ly + 26, lx + 46, ly + 26);
  anchor(label(legend, "small c-force"), "start").update(lx + 56, ly + 26, C.legendForce);

  // A and B can be dragged along the motion (the nearest instant, close to the current one)
  const handles = {};
  for (const which of ["A", "B"]) {
    const h = el("circle", { r: 22, fill: "transparent", class: "en-handle" }, handleG);
    draggable(h, {
      frame: svg,
      onStart: () => stop(),
      onMove: (pt) => { const i = nearest(pt, which === "A" ? iA : iB); if (which === "A") iA = i; else iB = i; update(); },
    });
    handles[which] = h;
  }
  function nearest(pt, cur) {
    let best = cur, score = Infinity;
    for (let i = 0; i < samples.length; i += 1) {
      const [x, y] = cfg.anchorPx(samples[i], world, p);
      const s = (x - pt.x) ** 2 + (y - pt.y) ** 2 + (Math.abs(i - cur) * 0.4) ** 2;
      if (s < score) { score = s; best = i; }
    }
    return best;
  }

  /* ---------- display choices ---------- */
  const check = (id, text, on) => `<label class="pj-check"><input type="checkbox" id="en-${cfg.id}-${id}" ${on ? "checked" : ""}><span>${text}</span></label>`;
  const showRow = document.createElement("div");
  showRow.className = "control-row";
  showRow.innerHTML = `<div class="control-label"><span>${C.show}</span></div>
    <div class="pj-checks">${check("v", `<span class="c-velocity">${names("vec(v)")}</span>`, true)}${check("forces", C.forces, true)}${check("heights", C.heights, true)}</div>`;
  for (const k of ["v", "forces", "heights"]) showRow.querySelector(`#en-${cfg.id}-${k}`).addEventListener("change", (e) => { show[k] = e.target.checked; update(); });
  const cascadeCtl = segmented({
    label: C.cascade,
    options: [{ value: "on", text: C.shown }, { value: "off", text: C.hidden }],
    value: "on",
    onChange: (v) => { show.cascade = v === "on"; zoom.resize(W, H()); update(); },
  });
  const labelsCtl = labelsChoice(ui, {
    value: labelMode,
    onChange: (v) => { labelMode = v; tag = makeTag(v); update(); },
  });
  layout.presentation.append(showRow, cascadeCtl.el, labelsCtl.el);
  layout.onDisplay(() => update());   // the common display settings (text, formulas, lines, width) redraw the scene

  /* ---------- controls ---------- */
  const playRow = document.createElement("div");
  playRow.className = "control-row pj-play";
  playRow.innerHTML = `<button class="btn btn-primary pj-play-btn" type="button" id="en-${cfg.id}-play"></button>`;
  const speedCtl = segmented({
    label: C.speed,
    options: C.speeds.map((text, i) => ({ value: String([1, 0.5, 0.25][i]), text })),
    value: "1",
    onChange: (v) => { speed = +v; },
  });
  playRow.append(speedCtl.el.querySelector(".segmented"));
  const slider = (key, text, min, max, step, show, factor = 1) => sliderHTML({ id: `en-${cfg.id}-${key}`, text, min, max, step, show, factor });
  const box = document.createElement("div");
  box.innerHTML = `${slider("tA", C.tA, 0, 1, 0.01, null)}${slider("tB", C.tB, 0, 1, 0.01, null)}
    ${cfg.sliders.map((s) => slider(s.key, names(L.sliders[s.key]), s.min, s.max, s.step, s.check ? ui.showOnDrawing : null, U.v(1, s.dim))).join("")}`;
  layout.controls.append(playRow, box);
  const $ = (s) => layout.controls.querySelector(s);
  $(`#en-${cfg.id}-play`).addEventListener("click", () => (anim.playing ? stop() : play()));
  $(`#en-${cfg.id}-tA`).addEventListener("input", (e) => { stop(); iA = idx(+e.target.value); update(); });
  $(`#en-${cfg.id}-tB`).addEventListener("input", (e) => { stop(); iB = idx(+e.target.value); update(); });
  for (const s of cfg.sliders) {
    $(`#en-${cfg.id}-${s.key}`).addEventListener("input", (e) => { p[s.key] = +e.target.value; resimulate(); update(); });
    if (s.check) $(`#en-${cfg.id}-${s.key}-show`).addEventListener("change", (e) => { show[s.key] = e.target.checked; update(); });
  }
  const zoom = makeZoomable(svg, { stage: layout.stage, labels: ui });

  const defsBox = definitionsBox(ui, [...C.defs, ...(L.defs || [])], rich);
  const calc = document.createElement("div");
  layout.formulas.append(defsBox, calc);

  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (step, i) => { onStep?.(i); enter(step); },
  });

  function enter(step) {
    const s = step.setup || {};
    stop();
    for (const sl of cfg.sliders) p[sl.key] = sl.def;
    Object.assign(p, s.params || {});
    resimulate();
    iA = idx(s.tA ?? 0);
    iB = s.tB === "end" ? samples.length - 1 : idx(s.tB ?? 0);
    update();
  }

  /* ---------- time ---------- */
  const idx = (t) => Math.max(0, Math.min(samples.length - 1, Math.round(t / 0.01)));
  function resimulate() {
    const tA = samples[iA]?.t ?? 0, tB = samples[iB]?.t ?? 0;
    samples = cfg.simulate(p);
    world = cfg.world(p, samples);
    iA = idx(tA); iB = idx(tB);
  }
  function play() {
    if (iB >= samples.length - 1) iB = iA;
    anim.start();
    update();
  }
  function stop() { if (anim.playing) { anim.halt(); update(); } }

  // the zero level of U_G is a choice (slider y_0): h = y − y_0, U_G = m · g · h; K, U_D and the works do not change,
  // nor do the differences, so the equation still holds
  const view = (s) => ({ ...s, h: s.h - p.yRef, UG: s.UG - p.m * G * p.yRef });

  /* ---------- update ---------- */
  function update() {
    const A = view(samples[iA]), B = view(samples[iB]), b = balance(A, B);
    const T = samples.at(-1).t;
    $(`#en-${cfg.id}-play`).textContent = anim.playing ? C.pause : C.play;
    for (const [k, i] of [["tA", iA], ["tB", iB]]) {
      const r = $(`#en-${cfg.id}-${k}`);
      r.max = String(T); r.value = String(samples[i].t);
      $(`#en-${cfg.id}-${k}-out`).innerHTML = names(`${k === "tA" ? "t_A" : "t_B"} = ${U.q(samples[i].t, "time", 2)}`);
    }
    for (const s of cfg.sliders) {
      $(`#en-${cfg.id}-${s.key}`).value = p[s.key];
      $(`#en-${cfg.id}-${s.key}-out`).innerHTML = names(`${s.name} = ${U.q(p[s.key], s.dim, s.dec)}`);
    }
    cascadeCtl.set(show.cascade ? "on" : "off");
    layout.setSummary([
      `${C.cascade} : ${show.cascade ? C.shown : C.hidden}`,
      `${ui.labels} : ${labelsName(ui, labelMode)}`,
    ].join(" ; "));

    const ctx = { A, B, samples, p, world, show, tag, U, num, L, C, ts: ts() };
    worldG.replaceChildren();
    cfg.draw(worldG, ctx);
    drawVectors(ctx);
    for (const [w, s] of [["A", A], ["B", B]]) { const [x, y] = cfg.anchorPx(s, world, p); handles[w].setAttribute("cx", x); handles[w].setAttribute("cy", y); }
    cascadeG.replaceChildren();
    if (show.cascade) drawCascade(A, B, b);
    formulas(A, B, b);

    const E = (s) => s.K + s.UG + s.UD;
    lesson.update({
      tA: A.t, tB: B.t, hA: A.h, hB: B.h, cB: B.c, absVB: B.v, absVA: A.v,
      kShareB: B.K / (E(B) || 1), udShareB: B.UD / (E(B) || 1), ugShareB: B.UG / (E(B) || 1),
      WmAB: b.Wm, WfAB: b.Wf, maxC: Math.max(...samples.map((s) => s.c)), hMax: Math.max(...samples.map((s) => s.h)),
      ...p,
    });
  }

  // the velocity at A (faint) and at B; the forces that do work (open heads, rule 10b) at B
  function drawVectors(ctx) {
    vecG.replaceChildren();
    let forces = 0;
    for (const [s, name, faint] of [[ctx.A, "A", true], [ctx.B, "B", false]]) {
      const [x, y] = cfg.anchorPx(s, world, p);
      if (show.v && s.v > 0.05) {
        const ex = x + s.vx * KV, ey = y - s.vy * KV;
        arrow(vecG, `c-velocity${faint ? " pj-faint" : ""}`, { head: 13, width: 12 }).update(x, y, ex, ey);
        const ux = s.vx / s.v, uy = -s.vy / s.v;
        anchor(label(vecG, "small c-velocity"), ux >= 0 ? "start" : "end").update(ex + ux * 8 + (ux >= 0 ? 4 : -4), ey + uy * 8 - 4, tag(`vec(v_${name})`, U.q(s.v, "velocity", 2)));
      }
      if (faint || !show.forces) continue;
      for (const f of cfg.forces(s, p)) {
        if (show[f.key] === false) continue;
        forces++;
        const len = Math.min(80, 26 + 0.6 * f.mag);
        const ox = x + f.ox, oy = y + f.oy;
        arrow(vecG, f.cls, { head: 13, width: 17, open: true }).update(ox, oy, ox + f.dx * len, oy + f.dy * len);
        el("circle", { class: `solid ${f.cls}`, cx: ox, cy: oy, r: 2 }, vecG);
        // a vertical force is named on the side it is drawn on (away from the object); others beyond their tip
        const side = Math.abs(f.dx) < 0.3 ? Math.sign(f.ox || 1) : Math.sign(f.dx);
        const lx = Math.abs(f.dx) < 0.3 ? ox + side * 8 : ox + f.dx * (len + 8);
        const ly = Math.abs(f.dx) < 0.3 ? oy + (f.dy * len) / 2 : oy + f.dy * len - 6 * ctx.ts;
        anchor(label(vecG, `small ${f.cls}`), side >= 0 ? "start" : "end").update(lx, ly, tag(f.name, U.q(f.mag, "force", 1)));
      }
    }
    legend.style.display = show.v && forces ? "" : "none";
  }

  // the equation as bars: at A (stacked), + W(F_mot) (up), + W(F_frott) (down), at B (stacked)
  function drawCascade(A, B, b) {
    const top = cfg.sceneH + 46, bottom = cfg.sceneH + CH - 34;
    // the scale covers every instant, also below zero (U_G < 0 when the object is under the zero level)
    const vs = samples.map(view);
    const lo = Math.min(0, ...vs.map((s) => Math.min(s.UG, s.K + s.UG + s.UD)));
    const hi = Math.max(1e-6, ...vs.map((s) => s.K + Math.max(0, s.UG) + s.UD)) + Math.max(0, samples.at(-1).Wm);
    const k = (bottom - top) / (hi - lo);
    const y = (e) => bottom - (e - lo) * k;
    const g = cascadeG, k15 = 15 * ts() * 0.67;
    el("line", { class: "line-thin c-guide", x1: 70, y1: y(0), x2: 780, y2: y(0) }, g);
    if (lo < 0) anchor(label(g, "small c-muted"), "end").update(64, y(0), "0");
    el("line", { class: "line-thin c-guide", x1: 70, y1: bottom, x2: 70, y2: top - 20 }, g);
    anchor(label(g, "small c-muted"), "end").update(64, top - 20, `E ${U.u("energy")}`);
    const BW = 110, X = { A: 110, Wm: 270, Wf: 410, B: 550 };
    const stack = (x, s, sub) => {
      let e = 0, sideY = Infinity;   // names beside thin bars go up one above the other, never on top of each other
      const neg = Math.min(0, s.UG);   // U_G below the zero level: drawn under the 0 line
      const yTot = y(s.K + s.UG + s.UD);
      // a name inside a bar never sits on the green line of the total
      const mid = (y0, y1) => {
        const c = (y0 + y1) / 2, top = Math.min(y0, y1), bot = Math.max(y0, y1);
        if (neg >= 0 || Math.abs(c - yTot) > 1.6 * k15 || yTot < top || yTot > bot) return c;
        return yTot - top > bot - yTot ? (top + yTot) / 2 : (bot + yTot) / 2;
      };
      for (const key of ["UG", "UD", "K"]) {
        const v = s[key];
        if (Math.abs(v) < 1e-9) continue;
        const [y0, y1] = v < 0 ? [y(0), y(v)] : [y(e), y(e + v)];
        el("rect", { class: `en-bar ${COLORS[key]}`, x, y: Math.min(y0, y1), width: BW, height: Math.abs(y0 - y1) }, g);
        const name = { K: `K_${sub}`, UG: `U_{G${sub}}`, UD: `U_{D${sub}}` }[key];
        const val = U.q(v, "energy", 1);
        // inside the bar: the name and the value on two lines when both are shown; beside it when the bar is thin
        if (labelMode === "both" && Math.abs(y0 - y1) >= 3.2 * k15) {
          label(g, "small en-in").update(x + BW / 2, mid(y0, y1) - 0.65 * k15, name);
          label(g, "small en-in").update(x + BW / 2, mid(y0, y1) + 0.65 * k15, val);
        } else if (labelMode !== "both" && Math.abs(y0 - y1) >= 2 * k15) label(g, "small en-in").update(x + BW / 2, mid(y0, y1), stag(name, val));
        else { sideY = Math.min((y0 + y1) / 2, sideY - 1.3 * k15); anchor(label(g, `small ${COLORS[key]}`), "start").update(x + BW + 9, sideY, stag(name, val)); }
        if (v > 0) e += v;
      }
      const total = e + neg;
      el("rect", { class: "en-total", x: x - 5, y: y(e) - 5, width: BW + 10, height: y(neg) - y(e) + 10, rx: 4 }, g);
      // with a negative part, the total is not the top of the bar: a green line marks it
      if (neg < 0) el("line", { class: "line c-total", x1: x - 8, y1: y(total), x2: x + BW + 8, y2: y(total) }, g);
      label(g, `small ${COLORS.E}`).update(x + BW / 2, y(e) - 5 - k15, stag(`E_${sub}`, U.q(total, "energy", 1)));
      return total;
    };
    const EA = stack(X.A, A, "A");
    // works (zero: a thin line, still named)
    const work = (x, from, w, cls, name, below) => {
      const y0 = y(from), y1 = y(from + w);
      el("line", { class: "line-thin dashed c-guide", x1: x - (x === X.Wm ? X.Wm - X.A - BW : X.Wf - X.Wm - BW), y1: y0, x2: x, y2: y0 }, g);
      if (Math.abs(y1 - y0) >= 1) {
        el("rect", { class: `en-bar ${cls}`, x, y: Math.min(y0, y1), width: BW, height: Math.abs(y1 - y0) }, g);
        if (Math.abs(y1 - y0) > 26) {
          const up = w > 0, cx = x + BW / 2, a = Math.min(y0, y1) + 6, z = Math.max(y0, y1) - 6;
          arrow(g, "thin en-in-arrow", { head: 9, width: 10 }).update(cx, up ? z : a, cx, up ? a : z);
        }
      } else el("line", { class: `line ${cls}`, x1: x, y1: y0, x2: x + BW, y2: y0 }, g);
      const ly = below ? Math.max(y0, y1) + k15 : Math.min(y0, y1) - k15;
      label(g, `small ${cls}`).update(x + BW / 2, ly, stag(`+ W_{AB}(${name})`, U.q(w, "energy", 1)));
      return from + w;
    };
    const afterM = work(X.Wm, EA, b.Wm, COLORS.Wm, "vec(F_mot)", b.Wm < 0);
    const afterF = work(X.Wf, afterM, b.Wf, COLORS.Wf, "vec(F_frott)", b.Wf <= 0);
    el("line", { class: "line-thin dashed c-guide", x1: X.Wf + BW, y1: y(afterF), x2: X.B, y2: y(afterF) }, g);
    stack(X.B, B, "B");
  }

  /* ---------- formulas ---------- */
  function formulas(A, B, b) {
    const sp = (cls, t) => `<span class="${cls}">${names(t)}</span>`;
    const v = (cls, t) => sp(`num ${cls}`, t);
    const E = (x) => U.n(x, "energy", 1);
    const row = (html) => `<span class="formula-row">${names(html)}</span>`;
    const res = (cls, x) => `<span class="result">= ${v(cls, E(x))} <span class="unit">${U.u("energy")}</span></span>`;
    const pr = (x) => (x < -1e-9 ? `(${E(x)})` : E(x));
    const K = (s) => sp(COLORS.K, `K_${s}`), UG = (s) => sp(COLORS.UG, `U_{G${s}}`), UD = (s) => sp(COLORS.UD, `U_{D${s}}`);
    const WM = sp(COLORS.Wm, "W_{AB}(vec(F_mot))"), WF = sp(COLORS.Wf, "W_{AB}(vec(F_frott))");
    const box = (html) => `<span class="en-box">${html}</span>`;
    const g = U.n(G, "accel", 2);
    const terms = (s, n) => [
      row(`${K(n)} = ½ · m · v_${n}² = ½ · ${U.n(p.m, "mass", 1)} · ${U.n(s.v, "velocity", 2)}² ${res(COLORS.K, s.K)}`),
      row(`h_${n} = y_${n} − y_0 = ${U.n(s.h + p.yRef, "length", 2)} − ${U.n(p.yRef, "length", 1)} <span class="result">= ${v("c-distance", U.n(s.h, "length", 2))} <span class="unit">${U.u("length")}</span></span>`),
      row(`${UG(n)} = m · g · h_${n} = ${U.n(p.m, "mass", 1)} · ${g} · ${s.h < -1e-9 ? `(${U.n(s.h, "length", 2)})` : U.n(s.h, "length", 2)} ${res(COLORS.UG, s.UG)}`),
      cfg.spring
        ? row(`${UD(n)} = ½ · k · x_${n}² = ½ · ${U.n(p.k, "stiffness", 0)} · ${U.n(s.c, "length", 3)}² ${res(COLORS.UD, s.UD)}`)
        : row(`${UD(n)} = 0 <span class="formula-note">${rich(C.noSpring)}</span>`),
    ];
    const f = cfg.friction(p);
    calc.innerHTML = `
      <div class="formula en-eq">
        ${row(`${box(`${K("B")} + ${UG("B")} + ${UD("B")}`)} = ${box(`${K("A")} + ${UG("A")} + ${UD("A")}`)}`)}
        ${row(`&emsp;+ ${WM} + ${WF}`)}
        ${row(`${box(`${v(COLORS.K, E(B.K))} + ${v(COLORS.UG, E(B.UG))} + ${v(COLORS.UD, E(B.UD))}`)} = ${box(`${v(COLORS.K, E(A.K))} + ${v(COLORS.UG, E(A.UG))} + ${v(COLORS.UD, E(A.UD))}`)}`)}
        ${row(`&emsp;+ ${v(COLORS.Wm, pr(b.Wm))} + ${v(COLORS.Wf, pr(b.Wf))}`)}
        ${row(`${sp(COLORS.E, "E_B")} = ${v(COLORS.E, E(b.EB))} <span class="unit">${U.u("energy")}</span> ; ${sp(COLORS.E, "E_A")} + W = ${v(COLORS.E, E(b.EA + b.Wm + b.Wf))} <span class="unit">${U.u("energy")}</span> ✓`)}
      </div>
      <div class="formula en-terms">
        ${terms(A, "A").join("")}
        ${terms(B, "B").join("")}
        ${cfg.motor
          ? row(`${WM} = F · d_{mot} = ${U.n(p.F, "force", 0)} · ${b.dMot < 0 ? `(${U.n(b.dMot, "length", 2)})` : U.n(b.dMot, "length", 2)} ${res(COLORS.Wm, b.Wm)}`)
          : row(`${WM} = 0 <span class="formula-note">${rich(C.noMotor)}</span>`)}
        ${f.row ? row(f.row(U, g)) : ""}
        ${row(`${WF} = −f · d = −${U.n(f.f, "force", 2)} · ${b.dFr < 0 ? `(${U.n(b.dFr, "length", 2)})` : U.n(b.dFr, "length", 2)} ${res(COLORS.Wf, b.Wf)}`)}
      </div>`;
  }

  lesson.go(lesson.index);
  return { svg };
}
