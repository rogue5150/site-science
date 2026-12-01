// The beam as a bundle of fibres: section shapes, their fibres, and a QUALITATIVE deformation
// (exaggerated, no units) under N, V, M given as intensities between −1 and +1.
//
// Section coordinates (z, y): y up, z to the right, height about 1. Beam axis x along the fibres.
// Kinematics (Bernoulli / Navier): a section stays plane and perpendicular to the deformed fibres
// under N and M. Under V the fibres slide on each other: in the simple model the sections stay
// plane (but are no longer perpendicular to the fibres); in reality they warp slightly ("S").

const rect = (z0, z1, y0, y1) => ({ type: "rect", z0, z1, y0, y1 });
const ring = (r0, r1) => ({ type: "ring", r0, r1 });
// mirror in z: the section view looks from the right (z to the left), so U, C and L are defined
// opening towards −z to read as "C", "U" (weak axis) and "L" on screen
const mirror = (parts) => parts.map((p) => rect(-p.z1, -p.z0, p.y0, p.y1));

/** Section shapes: parts (non-overlapping, for the area, G and the fibres) and the outline to draw. */
export const SHAPES = {
  I: (() => { const b = 0.55, tf = 0.09, tw = 0.06; return [rect(-b / 2, b / 2, 0.5 - tf, 0.5), rect(-b / 2, b / 2, -0.5, -0.5 + tf), rect(-tw / 2, tw / 2, -0.5 + tf, 0.5 - tf)]; })(),
  H: (() => { const b = 0.95, tf = 0.1, tw = 0.07; return [rect(-b / 2, b / 2, 0.5 - tf, 0.5), rect(-b / 2, b / 2, -0.5, -0.5 + tf), rect(-tw / 2, tw / 2, -0.5 + tf, 0.5 - tf)]; })(),
  U: mirror((() => { const b = 0.45, tf = 0.1, tw = 0.09; return [rect(-b / 2, -b / 2 + tw, -0.5, 0.5), rect(-b / 2 + tw, b / 2, 0.5 - tf, 0.5), rect(-b / 2 + tw, b / 2, -0.5, -0.5 + tf)]; })()),
  C: mirror((() => { const b = 0.5, t = 0.07, lip = 0.18; return [rect(-b / 2, -b / 2 + t, -0.5, 0.5), rect(-b / 2 + t, b / 2, 0.5 - t, 0.5), rect(-b / 2 + t, b / 2, -0.5, -0.5 + t), rect(b / 2 - t, b / 2, 0.5 - t - lip, 0.5 - t), rect(b / 2 - t, b / 2, -0.5 + t, -0.5 + t + lip)]; })()),
  L: mirror((() => { const a = 0.8, t = 0.1; return [rect(-a / 2, -a / 2 + t, -a / 2, a / 2), rect(-a / 2 + t, a / 2, -a / 2, -a / 2 + t)]; })()),
  // unequal angle: long leg vertical (strong axis)
  Lu: mirror((() => { const h = 1, b = 0.6, t = 0.1; return [rect(-b / 2, -b / 2 + t, -h / 2, h / 2), rect(-b / 2 + t, b / 2, -h / 2, -h / 2 + t)]; })()),
  T: (() => { const b = 0.8, tf = 0.12, tw = 0.1; return [rect(-b / 2, b / 2, 0.5 - tf, 0.5), rect(-tw / 2, tw / 2, -0.5, 0.5 - tf)]; })(),
  square: [rect(-0.4, 0.4, -0.4, 0.4)],
  squareHollow: (() => { const a = 0.4, t = 0.09; return [rect(-a, a, a - t, a), rect(-a, a, -a, -a + t), rect(-a, -a + t, -a + t, a - t), rect(a - t, a, -a + t, a - t)]; })(),
  rect: [rect(-0.25, 0.25, -0.5, 0.5)],
  rectHollow: (() => { const b = 0.275, h = 0.5, t = 0.08; return [rect(-b, b, h - t, h), rect(-b, b, -h, -h + t), rect(-b, -b + t, -h + t, h - t), rect(b - t, b, -h + t, h - t)]; })(),
  round: [ring(0, 0.45)],
  roundHollow: [ring(0.36, 0.45)],
};
export const SHAPE_IDS = Object.keys(SHAPES);

const area = (p) => (p.type === "rect" ? (p.z1 - p.z0) * (p.y1 - p.y0) : Math.PI * (p.r1 * p.r1 - p.r0 * p.r0));
const centre = (p) => (p.type === "rect" ? [(p.z0 + p.z1) / 2, (p.y0 + p.y1) / 2] : [0, 0]);

// a part turned by 90° (bending about the weak axis instead of the strong one)
const turn = (p) => (p.type === "rect" ? rect(p.y0, p.y1, -p.z1, -p.z0) : p);

/**
 * Area A, second moment I about the horizontal axis through G, centre of gravity G (zG, yG),
 * height limits, and the fibres (points of the section). weak: the section turned by 90°.
 */
export function sectionInfo(id, weak = false) {
  // turn: the strong-axis profile rotated by 90° counterclockwise as seen in the section view (z to the left)
  const parts = weak ? SHAPES[id].map(turn) : SHAPES[id];
  const A = parts.reduce((s, p) => s + area(p), 0);
  const zG = parts.reduce((s, p) => s + area(p) * centre(p)[0], 0) / A;
  const yG = parts.reduce((s, p) => s + area(p) * centre(p)[1], 0) / A;
  const ys = parts.flatMap((p) => (p.type === "rect" ? [p.y0, p.y1] : [-p.r1, p.r1]));
  const zs = parts.flatMap((p) => (p.type === "rect" ? [p.z0, p.z1] : [-p.r1, p.r1]));
  const s = 0.11, fibres = [];
  for (const p of parts) {
    if (p.type === "rect") {
      const nz = Math.max(1, Math.round((p.z1 - p.z0) / s)), ny = Math.max(1, Math.round((p.y1 - p.y0) / s));
      for (let i = 0; i < nz; i++) for (let j = 0; j < ny; j++) fibres.push([p.z0 + (i + 0.5) * (p.z1 - p.z0) / nz, p.y0 + (j + 0.5) * (p.y1 - p.y0) / ny]);
    } else {
      const nr = Math.max(1, Math.round((p.r1 - p.r0) / s));
      for (let i = 0; i < nr; i++) {
        const r = p.r0 + (i + 0.5) * (p.r1 - p.r0) / nr, n = Math.max(1, Math.round((2 * Math.PI * r) / s));
        for (let k = 0; k < n; k++) fibres.push([r * Math.cos((2 * Math.PI * k) / n + i * 0.3), r * Math.sin((2 * Math.PI * k) / n + i * 0.3)]);
      }
    }
  }
  const I = parts.reduce((sum, p) => sum + (p.type === "rect"
    ? ((p.z1 - p.z0) * (p.y1 - p.y0) ** 3) / 12 + area(p) * (centre(p)[1] - yG) ** 2
    : (Math.PI * (p.r1 ** 4 - p.r0 ** 4)) / 4), 0);
  const Iy = parts.reduce((sum, p) => sum + (p.type === "rect"
    ? ((p.y1 - p.y0) * (p.z1 - p.z0) ** 3) / 12 + area(p) * (centre(p)[0] - zG) ** 2
    : (Math.PI * (p.r1 ** 4 - p.r0 ** 4)) / 4), 0);
  return { id, weak, parts, A, I, Iy, zG, yG, ymin: Math.min(...ys), ymax: Math.max(...ys), zmin: Math.min(...zs), zmax: Math.max(...zs), fibres };
}

// Exaggeration factors (qualitative drawing)
export const K = { N: 0.12, M: 0.15, V: 0.18, T: 0.15 };
export const BEAM_LENGTH = 4;
const WARP = 6;                 // the warping is tiny: drawn 6 times larger than the sliding model gives
const clampK = (k) => Math.max(-0.6, Math.min(0.6, k));

/**
 * The deformation for intensities ∈ [−1, 1] (same sign conventions as the internal-forces applet:
 * N > 0 tension, M > 0 sagging "smile" (M_z), V > 0 down on the right face of the piece).
 * Out of the plane (3D): Vz along +z, My about +y, T = M_x about +x, on the right face.
 * The middle section stays where it is (symmetric drawing). warp: real warping of the sections under V.
 */
export function deformation(sec, { N = 0, V = 0, M = 0, Vz = 0, My = 0, T = 0, warp = false, amp = 1 }) {
  const { fN, fM, fMy } = stiffness(sec);
  const aN = amp * K.N * fN * N;
  const kz = clampK(amp * K.M * fM * M), ky = clampK(amp * K.M * fMy * My);
  const gy = -amp * K.V * V, gz = amp * K.V * Vz, twist = amp * K.T * T, H = sec.ymax - sec.ymin;
  // bending happens in the plane (x, u), u = direction of the strain gradient in the section (y, z)
  const kap = Math.hypot(kz, ky), u = kap > 1e-9 ? [kz / kap, -ky / kap] : [1, 0], w = [-u[1], u[0]];
  /** Position (X, Y, Z) of the material point (x, y, z): X along the beam, Y and Z from G */
  const point = (x, y, z = sec.zG) => {
    const xc = x - BEAM_LENGTH / 2, phi = twist * xc;
    let yp = y - sec.yG, zp = z - sec.zG;
    [yp, zp] = [yp * Math.cos(phi) - zp * Math.sin(phi), yp * Math.sin(phi) + zp * Math.cos(phi)];
    const eta = u[0] * yp + u[1] * zp, xi = w[0] * yp + w[1] * zp, s = xc * (1 + aN);
    let C = [s, 0], t = [1, 0], n = [0, 1];
    if (kap > 1e-9) {
      const a = kap * s;
      C = [Math.sin(a) / kap, (1 - Math.cos(a)) / kap];
      t = [Math.cos(a), Math.sin(a)];
      n = [-Math.sin(a), Math.cos(a)];
    }
    const e = (y - sec.yG) / H, wv = warp ? WARP * H * gy * (0.5 * e - 2 * e ** 3) : 0;
    const X = C[0] + eta * n[0] + wv * t[0], U = C[1] + eta * n[1] + wv * t[1];
    return [X + BEAM_LENGTH / 2, U * u[0] + xi * w[0] + gy * xc, U * u[1] + xi * w[1] + gz * xc];
  };
  /** Relative lengthening of the fibre at (y, z) (> 0 extension, < 0 shortening) */
  const strain = (y, z = sec.zG) => aN - kz * (y - sec.yG) + ky * (z - sec.zG);
  /** The same, independent of the amplification and normalised to about −1…+1 (for colours) */
  const levelRaw = (y, z) => strain(y, z) / (amp * STRAIN_REF);           // not clipped (diagram of ε)
  const level = (y, z) => Math.max(-1, Math.min(1, levelRaw(y, z)));
  const yn = Math.abs(kz) > 1e-9 ? sec.yG + aN / kz : null;            // neutral axis height at z = zG
  // the neutral axis in the section (where strain = 0), clipped to the section's box
  let neutralLine = null;
  if (kap > 1e-9) {
    const box = [[sec.zmin, sec.ymin], [sec.zmax, sec.ymin], [sec.zmax, sec.ymax], [sec.zmin, sec.ymax]];
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const [p, q] = [box[i], box[(i + 1) % 4]], ep = strain(p[1], p[0]), eq = strain(q[1], q[0]);
      if ((ep < 0) !== (eq < 0)) { const t = ep / (ep - eq); pts.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
    if (pts.length >= 2) neutralLine = [pts[0], pts[1]];
  }
  const eps = outlineEdges(sec).flat().map(([z, y]) => strain(y, z));
  const neutralInside = kap > 1e-9 && Math.min(...eps) < -1e-9 && Math.max(...eps) > 1e-9;
  return { point, strain, level, levelRaw, yn, neutralLine, neutralInside, aN, kz, ky, gamma: gy, twist };
}

const STRAIN_REF = 0.15;
/**
 * A thinner section stretches more under the same N (σ = N / A), a section with a smaller I bends more
 * under the same M (curvature ∝ M / I). Qualitative: the square root keeps the order, not the proportions,
 * so that every section stays readable.
 */
export function stiffness(sec) {
  const c = (x) => Math.max(0.4, Math.min(2.5, Math.sqrt(x)));
  return { fN: c(0.25 / sec.A), fM: c(0.025 / sec.I), fMy: c(0.025 / sec.Iy) };
}

/** What the lesson checks look at */
export function fibreState({ shape, N = 0, V = 0, M = 0, Vz = 0, My = 0, T = 0, warp = false, weak = false }) {
  const sec = sectionInfo(shape, weak), d = deformation(sec, { N, V, M, Vz, My, T, warp });
  return {
    shape, N, V, M, warp, weak, absN: Math.abs(N), absV: Math.abs(V), absM: Math.abs(M),
    absVz: Math.abs(Vz), absMy: Math.abs(My), absT: Math.abs(T),
    neutralInside: d.neutralInside, yn: d.yn, yG: sec.yG,
  };
}

/** The outer edges of the section (no seams between its rectangles), as segments [[z, y], [z, y]]. */
export function outlineEdges(sec, n = 48) {
  const edges = [];
  const rects = sec.parts.filter((p) => p.type === "rect");
  for (const p of sec.parts.filter((q) => q.type === "ring")) {
    for (const r of [p.r1, p.r0]) {
      if (r <= 0) continue;
      for (let k = 0; k < n; k++) {
        const a = (2 * Math.PI * k) / n, b = (2 * Math.PI * (k + 1)) / n;
        edges.push([[r * Math.cos(a), r * Math.sin(a)], [r * Math.cos(b), r * Math.sin(b)]]);
      }
    }
  }
  if (!rects.length) return edges;
  // grid of all rectangle coordinates: an edge of a cell is on the outline if only one side is inside
  const zs = [...new Set(rects.flatMap((p) => [p.z0, p.z1]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((p) => [p.y0, p.y1]))].sort((a, b) => a - b);
  const inside = (i, j) => {
    if (i < 0 || j < 0 || i >= zs.length - 1 || j >= ys.length - 1) return false;
    const z = (zs[i] + zs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2;
    return rects.some((p) => z > p.z0 && z < p.z1 && y > p.y0 && y < p.y1);
  };
  for (let i = 0; i < zs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      if (!inside(i, j)) continue;
      if (!inside(i - 1, j)) edges.push([[zs[i], ys[j]], [zs[i], ys[j + 1]]]);
      if (!inside(i + 1, j)) edges.push([[zs[i + 1], ys[j]], [zs[i + 1], ys[j + 1]]]);
      if (!inside(i, j - 1)) edges.push([[zs[i], ys[j]], [zs[i + 1], ys[j]]]);
      if (!inside(i, j + 1)) edges.push([[zs[i], ys[j + 1]], [zs[i + 1], ys[j + 1]]]);
    }
  }
  return edges;
}

/**
 * Stresses on a section, QUALITATIVE (dimensionless, same intensities N, V, M as the sliders):
 *   σ(y, z): normal, perpendicular to the section (> 0 tension): N uniform, plus M and M_y linear,
 *            ±1 at the farthest fibre (same signs as the lengthening of the fibres);
 *   τ(y):    shear in the plane of the section, from V: mean = V everywhere ("mean"), or the real
 *            distribution τ = V · S(y) / (I · b(y)) scaled so that its mean is V (zero at the top and
 *            bottom edges, largest at G; in an I it lives in the web);
 *   τ_z:     from V_z, mean only.
 */
export function stressField(sec, { N = 0, V = 0, M = 0, Vz = 0, My = 0 }, real = false, strain = null) {
  const cy = Math.max(Math.abs(sec.ymax - sec.yG), Math.abs(sec.ymin - sec.yG)) || 1;
  const cz = Math.max(Math.abs(sec.zmax - sec.zG), Math.abs(sec.zmin - sec.zG)) || 1;
  const sigma0 = (y, z = sec.zG) => N - M * (y - sec.yG) / cy + My * (z - sec.zG) / cz;
  // σ = E · ε: given the strain of the drawing, σ follows it exactly (same shape, zero on the neutral axis),
  // scaled so that its largest value is the one of N / A ± M / I (normalised) for the same loads
  let sigma = sigma0;
  if (strain) {
    const pts = [...sec.fibres, [sec.zmin, sec.ymin], [sec.zmax, sec.ymin], [sec.zmin, sec.ymax], [sec.zmax, sec.ymax]];
    const peak = (f) => Math.max(...pts.map(([z, y]) => Math.abs(f(y, z))));
    const pe = peak(strain), k = pe > 1e-12 ? peak(sigma0) / pe : 0;
    sigma = (y, z = sec.zG) => k * strain(y, z);
  }
  // width of the section at height y, and S(y): first moment (about G) of the area above y
  const width = (y) => sec.parts.reduce((b, p) => {
    if (p.type === "rect") return b + (y > p.y0 && y < p.y1 ? p.z1 - p.z0 : 0);
    const c = (r) => (Math.abs(y) < r ? 2 * Math.sqrt(r * r - y * y) : 0);
    return b + c(p.r1) - c(p.r0);
  }, 0);
  const n = 240, dyy = (sec.ymax - sec.ymin) / n, Sabove = [];
  let acc = 0;
  for (let i = n; i >= 0; i--) {
    const y = sec.ymin + i * dyy;
    Sabove[i] = acc;
    acc += width(y - dyy / 2) * (y - dyy / 2 - sec.yG) * dyy;
  }
  const S = (y) => Sabove[Math.max(0, Math.min(n, Math.round((y - sec.ymin) / dyy)))];
  const ratio = (y) => { const b = width(y); return b > 1e-9 ? (sec.A * S(y)) / (sec.I * b) : 0; };   // τ / mean
  const tauY = (y) => (real ? V * ratio(y) : V);
  const tauZ = () => Vz;
  return { sigma, tauY, tauZ, ratio };
}
