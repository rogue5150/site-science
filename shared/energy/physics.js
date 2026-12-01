// Conservation of energy (SI units). Three situations are simulated step by step (dt = 0.1 ms) and sampled
// every 10 ms. Each sample carries the energies and the works done since t = 0:
//   K = ½ · m · v²   U_G = m · g · h   U_D = ½ · k · x²   W_mot = F · d_mot (≥ 0)   W_frott = −f · d_frott (≤ 0)
// Between any two instants A and B:  K_B + U_GB + U_DB = K_A + U_GA + U_DA + W_AB(F_mot) + W_AB(F_frott).
// K is taken from that balance (energy method), so the equation holds exactly; the speed used to move the
// object comes from Newton's law and agrees with √(2K/m) to a tiny numerical error (checked by the tests).

export const G = 9.81;
const DT = 1e-4, SAMPLE = 0.01;

/* ---------------- track: a ramp, a motor zone, a rough zone, a spring against a wall ---------------- */
export const TRACK = { x0: 0.5, x1: 4, hLow: 0.5, motor: [4.4, 5.9], rough: [6.3, 8.8], springFree: 9.4, wall: 11, half: 0.3, start: 0.65 };

export function trackHeight(x, hTop) {
  const { x0, x1, hLow } = TRACK;
  if (x <= x0) return hTop;
  if (x >= x1) return hLow;
  return hLow + ((hTop - hLow) * (1 + Math.cos((Math.PI * (x - x0)) / (x1 - x0)))) / 2;
}
const trackSlope = (x, hTop) => {
  const { x0, x1, hLow } = TRACK;
  if (x <= x0 || x >= x1) return 0;
  return (-(hTop - hLow) * Math.PI * Math.sin((Math.PI * (x - x0)) / (x1 - x0))) / (2 * (x1 - x0));
};

export function simulateTrack({ m = 2, hTop = 3, v0 = 0, F = 0, mu = 0, k = 800, tMax = 15 }) {
  const T = TRACK;
  // arc length ↔ x table
  const N = 6000, xs = [], ss = [0];
  for (let i = 0; i <= N; i++) xs.push(T.x0 + ((T.wall - T.x0) * i) / N);
  for (let i = 1; i <= N; i++) {
    const dx = xs[i] - xs[i - 1], dy = trackHeight(xs[i], hTop) - trackHeight(xs[i - 1], hTop);
    ss.push(ss[i - 1] + Math.hypot(dx, dy));
  }
  const xOf = (s) => {
    if (s <= 0) return xs[0];
    let lo = 0, hi = N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ss[mid] < s) lo = mid; else hi = mid; }
    return xs[lo] + ((s - ss[lo]) / (ss[hi] - ss[lo] || 1)) * (xs[hi] - xs[lo]);
  };
  let lo = 0; while (xs[lo] < T.start) lo++;
  let s = ss[lo], v = v0, t = 0, Wm = 0, Wf = 0, dMot = 0, dFr = 0, rest = false;
  const comp = (x) => Math.max(0, x + T.half - T.springFree);
  const inZone = (x, [a, b]) => x >= a && x <= b;
  const x0 = xOf(s);
  const E0 = 0.5 * m * v * v + m * G * trackHeight(x0, hTop);
  const out = [];
  let next = 0;
  const push = (x) => {
    const h = trackHeight(x, hTop), c = comp(x), UG = m * G * h, UD = 0.5 * k * c * c;
    const K = Math.max(0, E0 + Wm + Wf - UG - UD);
    const sl = trackSlope(x, hTop), cos = 1 / Math.hypot(1, sl), sin = sl * cos;
    const sp = Math.sqrt((2 * K) / m) * (rest ? 0 : Math.sign(v) || 1);
    out.push({ t, x, y: h, h, c, K, UG, UD, Wm, Wf, dMot, dFr, v: Math.abs(sp), vx: sp * cos, vy: sp * sin,
      motor: F > 0 && inZone(x, T.motor), rough: mu > 0 && inZone(x, T.rough), dir: Math.sign(v) });
  };
  while (t <= tMax + 1e-9) {
    const x = xOf(s);
    if (t >= next - 1e-9) { push(x); next += SAMPLE; }
    if (rest) { t += DT; if (t > out.at(-1).t + 0.5) break; continue; }
    const sl = trackSlope(x, hTop), cos = 1 / Math.hypot(1, sl), sin = sl * cos;
    const fSpring = -k * comp(x) * cos;
    const fGrav = -m * G * sin;
    const motor = F > 0 && inZone(x, T.motor), rough = mu > 0 && inZone(x, T.rough);
    const fr = rough ? mu * m * G * cos : 0;
    // at rest in the rough zone: static friction holds it if the other forces are not larger
    if (rough && Math.abs(v) < 1e-3 && Math.abs(fSpring + fGrav) <= fr) { v = 0; rest = true; continue; }
    const dir = Math.sign(v) || Math.sign(fSpring + fGrav) || 1;
    const acc = (xx) => {
      const sl2 = trackSlope(xx, hTop), c2 = 1 / Math.hypot(1, sl2);
      return (-k * comp(xx) * c2 - m * G * sl2 * c2 + (F > 0 && inZone(xx, T.motor) ? F * dir : 0) - (mu > 0 && inZone(xx, T.rough) ? mu * m * G * c2 : 0) * dir) / m;
    };
    // velocity Verlet (keeps the energy right over long runs); motor and friction take the direction at the step start
    const a = acc(x);
    const vHalf = v + (a * DT) / 2;
    // friction cannot reverse the motion by itself: stop where v changes sign in the rough zone
    if (rough && v !== 0 && Math.sign(vHalf) !== Math.sign(v) && Math.abs(fSpring + fGrav) <= fr) { v = 0; rest = true; t += DT; continue; }
    const ds = vHalf * DT;
    s += ds;
    v = vHalf + (acc(xOf(s)) * DT) / 2;
    t += DT;
    if (motor) { Wm += F * Math.abs(ds); dMot += Math.abs(ds); }
    if (rough) { Wf -= fr * Math.abs(ds); dFr += Math.abs(ds); }
    if (s <= 0) break;                         // back over the top: no longer followed
  }
  return out;
}

/* ---------------- pendulum: θ from the vertical, h = 0 at the lowest point, constant friction f ---------------- */
export function simulatePendulum({ m = 1, L = 2, theta0 = 60, f = 0, tMax = 15 }) {
  let th = (theta0 * Math.PI) / 180, w = 0, t = 0, Wf = 0, dFr = 0, rest = false, next = 0;
  const E0 = m * G * L * (1 - Math.cos(th));
  const out = [];
  const push = () => {
    const h = L * (1 - Math.cos(th)), UG = m * G * h;
    const K = Math.max(0, E0 + Wf - UG), sp = Math.sqrt((2 * K) / m) * (rest ? 0 : Math.sign(w) || 1);
    out.push({ t, th, x: L * Math.sin(th), y: -L * Math.cos(th), h, c: 0, K, UG, UD: 0, Wm: 0, Wf, dMot: 0, dFr,
      v: Math.abs(sp), vx: sp * Math.cos(th), vy: sp * Math.sin(th), motor: false, rough: f > 0 && !rest, dir: Math.sign(w) });
  };
  while (t <= tMax + 1e-9) {
    if (t >= next - 1e-9) { push(); next += SAMPLE; }
    if (rest) { t += DT; if (t > out.at(-1).t + 0.5) break; continue; }
    const fg = -m * G * Math.sin(th);                        // tangential weight
    if (Math.abs(w) < 1e-6 && Math.abs(fg) <= f) { rest = true; continue; }
    const dir = Math.sign(w) || Math.sign(fg) || 1;
    const acc = (tt) => (-m * G * Math.sin(tt) - f * dir) / m / L;
    const wHalf = w + (acc(th) * DT) / 2;
    if (f > 0 && w !== 0 && Math.sign(wHalf) !== Math.sign(w) && Math.abs(fg) <= f) { w = 0; rest = true; t += DT; continue; }
    const dth = wHalf * DT;
    th += dth; w = wHalf + (acc(th) * DT) / 2; t += DT;
    Wf -= f * L * Math.abs(dth); dFr += L * Math.abs(dth);
  }
  return out;
}

/* ---------------- vertical launcher: a ball on a compressed spring, h = height of the ball's bottom ---------------- */
export const LAUNCHER = { rest: 0.5 };
export function simulateLauncher({ m = 0.5, k = 300, x0 = 0.15, f = 0, tMax = 8 }) {
  let y = LAUNCHER.rest - x0, v = 0, t = 0, Wf = 0, dFr = 0, rest = false, next = 0;
  const comp = (yy) => Math.max(0, LAUNCHER.rest - yy);
  const E0 = m * G * y + 0.5 * k * x0 * x0;
  const out = [];
  const push = () => {
    const c = comp(y), UG = m * G * y, UD = 0.5 * k * c * c;
    const K = Math.max(0, E0 + Wf - UG - UD), sp = Math.sqrt((2 * K) / m) * (rest ? 0 : Math.sign(v) || 1);
    out.push({ t, x: 0, y, h: y, c, K, UG, UD, Wm: 0, Wf, dMot: 0, dFr, v: Math.abs(sp), vx: 0, vy: sp,
      motor: false, rough: f > 0 && !rest, dir: Math.sign(v) });
  };
  while (t <= tMax + 1e-9) {
    if (t >= next - 1e-9) { push(); next += SAMPLE; }
    if (rest) { t += DT; if (t > out.at(-1).t + 0.5) break; continue; }
    const fo = k * comp(y) - m * G;
    if (Math.abs(v) < 1e-4 && Math.abs(fo) <= f) { rest = true; continue; }
    const dir = Math.sign(v) || Math.sign(fo) || 1;
    const acc = (yy) => (k * comp(yy) - m * G - f * dir) / m;
    const vHalf = v + (acc(y) * DT) / 2;
    if (f > 0 && v !== 0 && Math.sign(vHalf) !== Math.sign(v) && Math.abs(fo) <= f) { v = 0; rest = true; t += DT; continue; }
    const dy = vHalf * DT;
    y += dy; v = vHalf + (acc(y) * DT) / 2; t += DT;
    Wf -= f * Math.abs(dy); dFr += Math.abs(dy);
  }
  return out;
}

/** The balance between two samples A and B (works = differences of the running totals). */
export function balance(A, B) {
  const EA = A.K + A.UG + A.UD, EB = B.K + B.UG + B.UD;
  const Wm = B.Wm - A.Wm, Wf = B.Wf - A.Wf;
  return { EA, EB, Wm, Wf, dMot: B.dMot - A.dMot, dFr: B.dFr - A.dFr, error: EB - (EA + Wm + Wf) };
}
