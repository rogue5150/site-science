// Physics of the internal-forces applet (SI units everywhere: N, m, N·m, Pa).
//
// Beam: x along the beam (→ +), y up (↑ +), moments ↺ +.
// Internal forces at a cut x, in the usual beam convention (independent of the side studied):
//   N > 0  traction (the section is pulled);
//   V > 0  on the LEFT part: acts downward on its cut face; on the RIGHT part: upward;
//   M > 0  sagging ("smile"): on the LEFT part ↺ on its cut face; on the RIGHT part ↻.
// So the left part and the right part always give the same N, V, M (action and reaction).

export const snap = (x, step) => Math.round(x / step) * step;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rad = (d) => (d * Math.PI) / 180;

// The loads the student can switch on: up to 4 point forces, 4 point couples, 2 uniform loads.
export const ITEM_IDS = { F: ["F1", "F2", "F3", "F4"], C: ["C1", "C2", "C3", "C4"], q: ["q1", "q2", "q3", "q4"] };

/**
 * Default values of every load (only F1 acts at first).
 *   F [N] at x = a [m], pointing downward, φ [°] = angle from the +x direction, clockwise (0…180)
 *   C [N·m] at x = b [m], signed: C > 0 ↺, C < 0 ↻
 *   q [N/m] downward, from x = c to x = d [m]
 */
export const defaultItems = () => ({
  F1: { on: true, F: 1000, a: 2, phi: 90 },
  F2: { on: false, F: 600, a: 1, phi: 90 },
  F3: { on: false, F: 800, a: 3, phi: 60 },
  F4: { on: false, F: 400, a: 3.5, phi: 120 },
  C1: { on: false, C: 800, b: 1.5 },
  C2: { on: false, C: -600, b: 2.5 },
  C3: { on: false, C: 500, b: 3.25 },
  C4: { on: false, C: -400, b: 0.5 },
  q1: { on: false, q: 500, c: 0, d: 2 },
  q2: { on: false, q: 1000, c: 2, d: 4 },
  q3: { on: false, q: 800, c: 1, d: 3 },
  q4: { on: false, q: 400, c: 2.5, d: 4 },
});

/**
 * Applied loads (no reactions). Each load: { id, kind, x, Fx, Fy, Mz } (components signed along
 * the axes x →, y ↑, Mz ↺ +); a uniform load also keeps { q, c, d } and acts over [c, d].
 */
export function appliedLoads(items) {
  const out = [];
  for (const [id, it] of Object.entries(items)) {
    if (!it.on) continue;
    if (id[0] === "F") out.push({ id, kind: "F", x: it.a, Fx: it.F * Math.cos(rad(it.phi)), Fy: -it.F * Math.sin(rad(it.phi)), Mz: 0 });
    else if (id[0] === "C") out.push({ id, kind: "C", x: it.b, Fx: 0, Fy: 0, Mz: it.C });
    else if (it.d > it.c) out.push({ id, kind: "q", x: (it.c + it.d) / 2, Fx: 0, Fy: -it.q * (it.d - it.c), Mz: 0, q: it.q, c: it.c, d: it.d });
  }
  return out;
}

/**
 * Loads acting on the beam, reactions included (computed by global equilibrium).
 *   support: "simple" (pin A at x = xA, roller B at x = xB) | "cantilever" (fixed end A at x = xF, 0 or L)
 */
export function beamLoads({ support, xA = 0, xB = 4, xF = 0, items }) {
  const loads = appliedLoads(items);
  const sFx = loads.reduce((s, l) => s + l.Fx, 0);
  const sFy = loads.reduce((s, l) => s + l.Fy, 0);
  const sM = (o) => loads.reduce((s, l) => s + (l.x - o) * l.Fy + l.Mz, 0);   // Σ moments about x = o
  if (support === "cantilever") {
    loads.push({ id: "HA", kind: "R", x: xF, Fx: -sFx, Fy: 0, Mz: 0 });
    loads.push({ id: "VA", kind: "R", x: xF, Fx: 0, Fy: -sFy, Mz: 0 });
    loads.push({ id: "MA", kind: "R", x: xF, Fx: 0, Fy: 0, Mz: -sM(xF) });
  } else {
    const VB = -sM(xA) / (xB - xA);
    loads.push({ id: "HA", kind: "R", x: xA, Fx: -sFx, Fy: 0, Mz: 0 });
    loads.push({ id: "VA", kind: "R", x: xA, Fx: 0, Fy: -sFy - VB, Mz: 0 });
    loads.push({ id: "VB", kind: "R", x: xB, Fx: 0, Fy: VB, Mz: 0 });
  }
  return loads;
}

/**
 * Loads on the part studied: left = loads at x_i ≤ x (a load exactly at the cut counts on the left).
 * A uniform load is cut too: only its portion on the part counts, replaced by its resultant
 * (at the middle of the portion), with { from, to, len } of that portion.
 */
export function partLoads(loads, x, side) {
  const out = [];
  for (const l of loads) {
    if (l.kind !== "q") {
      if (side === "left" ? l.x <= x + 1e-9 : l.x > x + 1e-9) out.push(l);
      continue;
    }
    const from = side === "left" ? l.c : Math.max(l.c, x), to = side === "left" ? Math.min(l.d, x) : l.d;
    const len = to - from;
    if (len > 1e-9) out.push({ ...l, x: (from + to) / 2, Fy: -l.q * len, from, to, len });
  }
  return out;
}

/** N, V, M at the cut x, from the equilibrium of the part studied ("left" | "right"). */
export function internalForces(loads, x, side) {
  const part = partLoads(loads, x, side);
  const sum = (f) => part.reduce((s, l) => s + f(l), 0);
  if (side === "left") {
    return {
      N: -sum((l) => l.Fx),
      V: sum((l) => l.Fy),
      M: sum((l) => (x - l.x) * l.Fy) - sum((l) => l.Mz),
    };
  }
  return {
    N: sum((l) => l.Fx),
    V: -sum((l) => l.Fy),
    M: sum((l) => (l.x - x) * l.Fy) + sum((l) => l.Mz),
  };
}

/** How each unknown acts on the cut face of the part studied (+1 / −1 along x →, y ↑, ↺). */
export const unknownSigns = (side) => (side === "left" ? { N: 1, V: -1, M: 1 } : { N: -1, V: 1, M: -1 });

/** Everything the beam scene and its exercises need. p: { support, L, xA, xB, xF, items, x, side } */
export function beamState(p) {
  const loads = beamLoads(p);
  const { N, V, M } = internalForces(loads, p.x, p.side);
  const r = Object.fromEntries(loads.filter((l) => l.kind === "R").map((l) => [l.id, l]));
  // largest |N|, |V|, |M| along the beam (exercises "find where M is largest", drawing scales)
  let maxAbsN = 0, maxAbsV = 0, maxAbsM = 0;
  for (let i = 0; i <= 400; i++) {
    const xi = (p.L * i) / 400;
    for (const side of ["left", "right"]) {
      const f = internalForces(loads, xi, side);
      maxAbsN = Math.max(maxAbsN, Math.abs(f.N));
      maxAbsV = Math.max(maxAbsV, Math.abs(f.V));
      maxAbsM = Math.max(maxAbsM, Math.abs(f.M));
    }
  }
  const tol = 1e-6 * Math.max(1, maxAbsM);
  return {
    support: p.support, x: p.x, side: p.side, xA: p.xA, xB: p.xB, xF: p.xF, L: p.L,
    loads, reactions: r, N, V, M,
    absN: Math.abs(N), absV: Math.abs(V), absM: Math.abs(M),
    maxAbsN, maxAbsV, maxAbsM, atMaxM: Math.abs(M) >= maxAbsM - Math.max(tol, 0.02 * maxAbsM),
  };
}

/* ---------------- tensile test (Hooke's law and beyond) ---------------- */

// Engineering stress–strain curves (σ = N / A_0 in Pa, ε = ΔL / L_0 dimensionless), typical textbook values.
// The names follow the course: σ_e elastic limit (EN yield strength σ_y), σ_u ultimate strength, σ_r0 nominal stress at
// rupture (N_r / A_0), σ_r real stress at rupture (N_r / A_r, the necked section), ε_e, ε_u, ε_r, ε_pp permanent strain.
//   kind "plateau": steel, a yield plateau (zone d'écoulement) from ε_e to eY
//   kind "smooth":  aluminium alloy, no plateau: linear up to σ_p, then curved; σ_e is the conventional σ_0,2
//   kind "brittle": grey cast iron, breaks at its maximum, almost without permanent strain, no necking
// Z: the reduction of the section at the neck at rupture (A_r = A_0 · (1 − Z)).
const RAW = {
  steel: { kind: "plateau", E: 210e9, sP: 235e6, eY: 0.015, sU: 360e6, eU: 0.18, sR0: 290e6, eR: 0.26, Z: 0.45 },
  alu:   { kind: "smooth",  E: 70e9,  sP: 150e6, sU: 260e6, eU: 0.08, sR0: 220e6, eR: 0.12, Z: 0.3 },
  iron:  { kind: "brittle", E: 110e9, sU: 250e6, eR: 0.006 },
  // an imaginary material with the proportions of the course diagram (σ_e : σ_u : σ_r0 : σ_r ≈ 0,75 : 1 : 0,87 : 1,18;
  // ε_e ≈ 0,1 · ε_r, plateau to 0,17 · ε_r, ε_u ≈ 0,78 · ε_r): every zone readable on the true (linear) ε axis
  model: { kind: "plateau", E: 250e6 / 0.028, sP: 250e6, eY: 0.047, sU: 335e6, eU: 0.218, sR0: 290e6, eR: 0.28, Z: 1 - 290 / 395 },
};

function loading(m, eps) {
  if (m.kind === "brittle") {
    if (eps > m.eR) return { sigma: 0, zone: "broken" };
    // slope E at the start, the maximum σ_u at the rupture
    return { sigma: m.sU * (1 - Math.pow(1 - eps / m.eR, m.k)), zone: eps <= m.eP ? "elastic" : "nonlinear" };
  }
  if (eps <= m.eP) return { sigma: m.E * eps, zone: "elastic" };
  if (m.kind === "plateau" && eps <= m.eY) return { sigma: m.sP, zone: "yield" };
  if (eps <= m.eU) {
    if (m.kind === "plateau") {
      const t = (m.eU - eps) / (m.eU - m.eY);
      return { sigma: m.sP + (m.sU - m.sP) * (1 - t * t), zone: "hardening" };
    }
    const t = (eps - m.eP) / (m.eU - m.eP);   // slope E at σ_p (no kink), flat at σ_u
    return { sigma: m.sP + (m.sU - m.sP) * (1 - Math.pow(1 - t, m.k)), zone: m.e02 && eps < m.e02 ? "nonlinear" : "hardening" };
  }
  if (eps <= m.eR) {
    const t = (eps - m.eU) / (m.eR - m.eU);
    return { sigma: m.sU - (m.sU - m.sR0) * t * t, zone: "necking" };
  }
  return { sigma: 0, zone: "broken" };
}

// derived values: ε_e, the exponent k, σ_0,2 where the line of slope E from ε = 0,2 [%] meets the curve, σ_r, ε_r…
export const MATERIALS = {};
for (const [key, raw] of Object.entries(RAW)) {
  const m = { ...raw };
  if (m.kind === "brittle") { m.k = (m.E * m.eR) / m.sU; m.eP = 0; m.sR0 = m.sU; m.eU = m.eR; m.Z = 0; }
  else { m.eP = m.sP / m.E; if (m.kind === "smooth") m.k = (m.E * (m.eU - m.eP)) / (m.sU - m.sP); }
  if (m.kind !== "plateau") {
    let a = m.kind === "brittle" ? 0.002 : m.eP, b = m.eU;
    for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (loading(m, c).sigma > m.E * (c - 0.002)) a = c; else b = c; }
    m.e02 = (a + b) / 2;
    m.s02 = loading(m, m.e02).sigma;
  }
  m.sE = m.kind === "plateau" ? m.sP : m.s02;       // the elastic limit used by the course (σ_e; σ_0,2 without a plateau)
  m.eE = m.kind === "plateau" ? m.eP : m.e02;        // ε_e: end of the elastic zone
  m.sR = m.sR0 / (1 - m.Z);                          // real stress at rupture
  m.ePPr = m.eR - m.sR0 / m.E;                       // permanent strain after rupture (the pieces spring back)
  MATERIALS[key] = m;
}

/** σ(ε) on the loading curve (engineering stress N / A_0), and the zone:
 *  elastic | nonlinear | yield | hardening | necking | broken. */
export function stressAt(mat, eps) {
  return loading(MATERIALS[mat], eps);
}

/** the real section at the neck, as a fraction of A_0 (only necking reduces it, as in the course), and σ = N / A */
export function realSection(mat, eps) {
  const m = MATERIALS[mat];
  if (!m.Z || eps <= m.eU) return 1;
  const t = Math.min(1, (eps - m.eU) / (m.eR - m.eU));
  return 1 - m.Z * t * t;
}
export const realStressAt = (mat, eps) => loading(MATERIALS[mat], Math.min(eps, MATERIALS[mat].eR)).sigma / realSection(mat, eps);

/**
 * State of the tensile test, with its history: the machine imposes the strain eps; peak is the largest strain reached
 * on the loading curve. Below peak, the bar is on the unloading line (slope E, parallel to the elastic zone): released,
 * it keeps ε_pp; pulled again, it goes back up the same line, then on along the curve. broken: the bar has broken.
 *   L0 [m], d [m] (round bar)
 */
export function hookeState({ mat, L0, d, eps, peak = eps, broken = false }) {
  const m = MATERIALS[mat];
  const A0 = (Math.PI * d * d) / 4;
  peak = Math.max(peak, eps);
  if (broken || peak > m.eR) {
    // the two pieces spring back: the permanent strain after rupture
    const eNow = m.ePPr;
    return {
      mat, L0, d, A0, A: A0 * (1 - m.Z), E: m.E, eps: eNow, peak: m.eR, sigma: 0, N: 0, dL: eNow * L0, zone: "broken",
      permanent: eNow, broken: true, Nr: m.sR0 * A0, sigmaTrue: 0, sigmaMPa: 0, epsPct: eNow * 100,
    };
  }
  const top = loading(m, peak);
  const permanent = Math.max(0, peak - top.sigma / m.E);      // ε_pp: where the unloading line meets σ = 0
  const e = Math.max(eps, permanent);                          // the bar cannot be shorter (it would be compressed)
  const onCurve = e >= peak - 1e-12;
  const sigma = onCurve ? top.sigma : Math.max(0, top.sigma - m.E * (peak - e));
  // the zone of the point: on the curve, its zone; below, the unloading line (only after a permanent strain)
  const zone = onCurve ? top.zone : permanent > 1e-7 ? "unloaded" : "elastic";
  const fr = realSection(mat, peak);
  return {
    mat, L0, d, A0, A: A0 * fr, E: m.E, eps: e, peak, sigma, N: sigma * A0, dL: e * L0, zone, onCurve,
    permanent, broken: false, sigmaTrue: sigma / fr,
    sigmaMPa: sigma / 1e6, epsPct: e * 100,
  };
}
