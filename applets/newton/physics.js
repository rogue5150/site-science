// Newton's second law along a straight line (SI units, x to the right, the object never goes backwards: v ≥ 0).
//   driving force F (along +x), friction f (constant, against the motion; at rest it adapts: static friction, up to f),
//   air resistance F_air = c · v² (against the motion).   ΣF = F − F_frott − F_air ;  a = ΣF / m.
// Simulated step by step (dt = 1 ms), sampled every 20 ms.

export const DT = 1e-3, SAMPLE = 0.02;

// the three objects: [default, min, max, step] of every slider, the duration shown, the arrow scales of the drawing
export const OBJECTS = {
  block: { m: [10, 1, 50, 1], F: [60, 0, 200, 5], f: [20, 0, 100, 5], c: [0, 0, 2, 0.05], v0: [0, 0, 10, 0.5], T: 10, vRef: 20, FRef: 100, aRef: 5 },
  car: { m: [1000, 600, 2500, 50], F: [1200, 0, 5000, 10], f: [200, 0, 1000, 10], c: [0.8, 0, 1.5, 0.05], v0: [0, 0, 50, 1], T: 120, vRef: 40, FRef: 1500, aRef: 1.5 },
  bike: { m: [80, 50, 120, 1], F: [60, 0, 400, 5], f: [8, 0, 50, 1], c: [0.25, 0, 0.8, 0.01], v0: [0, 0, 15, 0.5], T: 60, vRef: 15, FRef: 100, aRef: 1.5 },
};

/** Forces and acceleration for a given speed (v ≥ 0). At rest, friction holds the object while F ≤ f. */
export function forcesAt({ m, F, f, c }, v) {
  const air = c * v * v;
  const still = v <= 1e-9 && F <= f;
  const fr = still ? F : f;                 // static friction equals the push; kinetic friction is f
  const sum = F - fr - air;
  return { air, fr, sum, a: sum / m, still };
}

export function simulate(p) {
  const T = p.T ?? OBJECTS.block.T;
  let x = 0, v = p.v0, t = 0, next = 0;
  const out = [];
  while (t <= T + 1e-9) {
    const k = forcesAt(p, v);
    if (t >= next - 1e-9) { out.push({ t, x, v, ...k, F: p.F }); next += SAMPLE; }
    let vNew = v + k.a * DT;
    if (v > 0 && vNew < 0) vNew = 0;          // friction and air stop the object, they never push it back
    if (k.still) vNew = 0;
    x += ((v + vNew) / 2) * DT;
    v = vNew;
    t += DT;
  }
  return out;
}

/** What kind of motion at this sample: rest, MRU (a = 0, v > 0), MRUA (a constant ≠ 0), or an acceleration that changes. */
export function motionKind(s, p) {
  const aEps = 0.005;
  if (s.v < 1e-6 && Math.abs(s.a) < 1e-9) return "rest";
  if (Math.abs(s.a) < aEps) return "mru";
  const changing = p.c > 0 && s.v > 0.01 && p.c * s.v * s.v > aEps * p.m;   // the air makes a change with v
  if (changing) return s.a > 0 ? "varyUp" : "varyDown";
  return s.a > 0 ? "mruaUp" : "mruaDown";
}
