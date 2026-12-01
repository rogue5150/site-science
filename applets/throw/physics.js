// Projectile motion (SI units, y up, no air resistance).
//   horizontal: no force (F_x = 0)        → a_x = 0  → v_x constant,  x = v_x · t
//   vertical:   the weight m · g pulls down → a_y = −g → v_y = v_0y − g · t,  y = v_0y · t − g · t² / 2
// The velocity v⃗ = (v_x ; v_y) is always tangent to the trajectory.

export const G = 9.81;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/**
 * A throw from O (0 ; 0).
 *   mode "parabolic":  speed v0 at angle alpha [°] above the horizontal
 *   mode "horizontal": v0 along the ground (the ground holds the ball up: R⃗ cancels m · g⃗, nothing else acts)
 *   mode "vertical":   v0 straight up
 * xMax: right edge of the view [m], where a ball sliding on the ground stops being followed.
 */
export function makeThrow({ v0, alpha = 45, mode = "parabolic", xMax = 24 }) {
  const a = mode === "horizontal" ? 0 : mode === "vertical" ? 90 : alpha;
  const vx = mode === "vertical" ? 0 : v0 * Math.cos(rad(a));
  const vy0 = mode === "horizontal" ? 0 : mode === "vertical" ? v0 : v0 * Math.sin(rad(a));
  const onGround = mode === "horizontal";
  const T = onGround ? (vx > 0 ? xMax / vx : 0) : (2 * vy0) / G;
  return {
    mode, v0, alpha: a, vx, vy0, onGround, T,
    range: vx * T,                            // where it lands (x at t = T)
    height: onGround ? 0 : (vy0 * vy0) / (2 * G),
    tTop: onGround ? null : vy0 / G,
  };
}

/** Position and velocity at time t (clamped to the flight: after landing, the ball stays where it landed). */
export function stateAt(th, t) {
  const tt = Math.min(Math.max(t, 0), th.T);
  const landed = t >= th.T - 1e-9 && !th.onGround;
  const vy = th.onGround ? 0 : th.vy0 - G * tt;
  const y = th.onGround ? 0 : Math.max(0, th.vy0 * tt - (G * tt * tt) / 2);
  return {
    t: tt, landed,
    x: th.vx * tt, y,
    vx: th.vx, vy,
    v: Math.hypot(th.vx, vy),
    beta: deg(Math.atan2(vy, th.vx)),        // direction of v⃗ from the horizontal [°], −90 … 90
  };
}

/** Range on flat ground: R = v0² · sin(2α) / g (the same for α and 90° − α). */
export const rangeOf = (v0, alpha) => (v0 * v0 * Math.sin(rad(2 * alpha))) / G;

/** Slope of the trajectory y(x) at x: dy/dx = tan α − g · x / (v0 · cos α)² (equals v_y / v_x). */
export function slopeAt(v0, alpha, x) {
  const c = v0 * Math.cos(rad(alpha));
  return Math.tan(rad(alpha)) - (G * x) / (c * c);
}
