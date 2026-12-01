// Two ways to show angles (chosen per step with "angles" in content, switchable):
//
//   "absolute" — measured from a reference direction, signed: anticlockwise (+),
//                clockwise (−), values in (−180, +180] [°]. Signs come out of the
//                trigonometry: sin(−90°) = −1.
//   "acute"    — the acute angle (0…90 [°]) between the line and the reference LINE.
//                Easier to read on the drawing; signs are then decided by looking
//                at the drawing (does it turn ↺ or ↻? does F_x point to +x or −x?).

export const ANGLE_MODES = ["absolute", "acute"];

/** Angle in (−180, 180]. */
export function norm180(deg) {
  let a = ((deg % 360) + 360) % 360;
  if (a > 180) a -= 360;
  return a;
}

/**
 * The angle of direction `dir` relative to reference direction `ref` (degrees),
 * in the chosen mode. Returns { value, from, to } where from → to is the arc to draw
 * (anticlockwise if to > from).
 *   absolute: from ref, signed value in (−180, 180]
 *   acute:    from ref or ref + 180 (whichever line half is closer), value in [0, 90]
 */
export function angleBetween(dir, ref, mode) {
  const d = norm180(dir - ref);
  if (mode === "absolute") return { value: d, from: ref, to: ref + d };
  if (Math.abs(d) <= 90) return { value: Math.abs(d), from: ref, to: ref + d };
  const d2 = norm180(dir - ref - 180);
  return { value: Math.abs(d2), from: ref + 180, to: ref + 180 + d2 };
}

/**
 * A typed angle (rule 31) back to a direction: in the "absolute" convention the typed value IS the direction; in the
 * "acute" convention (0 … 90 [°], the side read on the drawing) the direction keeps the side the slider is on now:
 * among ±a and 180 ∓ a, the one closest to the current direction, kept inside the slider's min … max.
 */
export function typedDirection(a, current, mode, min = -180, max = 180) {
  // (a signed value outside the slider's range, −30 on a 0 … 355 slider, is the same direction: 330)
  const cands = (mode === "absolute" ? [a] : [a, -a, 180 - a, a - 180]).flatMap((c) => [c, c + 360, c - 360]).filter((c) => c >= min - 1e-9 && c <= max + 1e-9);
  const dist = (c) => Math.abs(norm180(c - current));
  return cands.reduce((best, c) => (dist(c) < dist(best) ? c : best), cands[0] ?? a);
}
