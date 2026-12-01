// Pure physics for the moments applet — no DOM, unit-tested in tests/.
// Convention: x to the right, y up, angles in degrees, ANTICLOCKWISE POSITIVE.

const rad = (deg) => (deg * Math.PI) / 180;

/** Round v to the nearest multiple of step, without float dust (0.30000000004). */
export function snap(v, step) {
  return Number((Math.round(v / step) * step).toFixed(6));
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** z-component of r × F: the moment about the origin of force (fx, fy) applied at (px, py). */
export function momentAbout(px, py, fx, fy) {
  return px * fy - py * fx;
}

/**
 * Spanner pivoted at the origin O. The handle makes an angle `alpha` with the
 * x axis; the force F is applied at A, at distance r along the handle, at
 * `angle` θ measured anticlockwise from the handle direction.
 *
 * Returns the moment and everything the four calculation methods need:
 *   direct     M = ±F · d          (d: lever arm, perpendicular to the line of action)
 *   cartesian  M = x_A · F_y − y_A · F_x
 *   polar      M = r · F_θ          (F_r is along OA: no moment)
 *   vector     M = (OA ∧ F)_z      (same numbers as cartesian)
 */
export function spanner({ r, F, angle, alpha = 0 }) {
  const a = rad(alpha), t = rad(alpha + angle);
  const xA = r * Math.cos(a), yA = r * Math.sin(a);
  const Fx = F * Math.cos(t), Fy = F * Math.sin(t);
  const M = momentAbout(xA, yA, Fx, Fy);
  // In the handle's own frame (handle along +x): foot of the perpendicular from O
  // to the line of action, Q = A − (A·û)û with A = (r, 0).
  const ux = Math.cos(rad(angle)), uy = Math.sin(rad(angle));
  const along = r * ux;
  const foot = [r - along * ux, -along * uy];
  const Fr = F * ux, Ftheta = F * uy;
  return {
    M: clean(M),
    absM: clean(Math.abs(M)),
    d: clean(Math.hypot(foot[0], foot[1])),
    foot,
    xA: clean(xA), yA: clean(yA), Fx: clean(Fx), Fy: clean(Fy),
    Fr: clean(Fr),           // radial component, along OA (does nothing)
    Ftheta: clean(Ftheta),   // angular component, perpendicular to OA (does the turning)
    Fpar: clean(Fr), Fperp: clean(Ftheta), absFpar: clean(Math.abs(Fr)), // older names, used by exercises
    sense: senseOf(M),
  };
}

/**
 * Seesaw (beam pivoted at its middle). Each block: { w: weight in N, x: position in m,
 * negative = left }. A weight on the right turns the beam clockwise.
 * Moments use positions along the level beam; tilting scales every arm by
 * the same cos θ, so it never changes whether the beam balances.
 */
export function seesaw(blocks) {
  let ccw = 0, cw = 0;
  const moments = blocks.map((b) => {
    const M = clean(-b.w * b.x);
    if (M > 0) ccw += M; else cw -= M;
    return { ...b, M, sense: senseOf(M) };
  });
  const net = clean(ccw - cw);
  return { moments, ccw: clean(ccw), cw: clean(cw), net, absNet: Math.abs(net), sense: senseOf(net) };
}

export function senseOf(M) {
  if (Math.abs(M) < 1e-9) return "none";
  return M > 0 ? "ccw" : "cw";
}

function clean(v) {
  const r = Number(v.toFixed(9));
  return Object.is(r, -0) ? 0 : r;
}
