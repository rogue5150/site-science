// Units: all physics is computed in SI (metric). This module only changes how
// values are DISPLAYED, so an imperial display can be switched on without
// touching any physics.
//
//   const U = makeUnits("metric", num);
//   U.q(40, "force")      → "40 [N]"        (quantity: value + unit)
//   U.n(0.45, "length")   → "0.45"          (number alone, for inside calculations)
//   U.u("torque")         → "[N·m]"         (unit alone)
//
// Conversions are linear, so formulas stay true in either system:
// M = F · d holds in N·m and in lbf·ft alike.

const SYSTEMS = {
  metric: {
    force:  { u: "N",      f: 1, dec: 0 },
    length: { u: "m",      f: 1, dec: 2 },
    torque: { u: "N·m",    f: 1, dec: 1 },
    mass:   { u: "kg",     f: 1, dec: 1 },
    angle:  { u: "°",      f: 1, dec: 0 },
    none:   { u: "ø",      f: 1, dec: 2 },
    stress: { u: "MPa",    f: 1e-6, dec: 0 },   // physics in Pa
    area:   { u: "mm²",    f: 1e6,  dec: 1 },   // physics in m²
    mm:     { u: "mm",     f: 1e3,  dec: 2 },   // small lengths, physics in m
    lineload: { u: "N/m",  f: 1,    dec: 0 },   // distributed loads
    velocity: { u: "m/s",  f: 1,    dec: 2 },
    drag:   { u: "kg/m",   f: 1,    dec: 2 },   // air: F = c · v²
    accel:  { u: "m/s²",   f: 1,    dec: 2 },
    time:   { u: "s",      f: 1,    dec: 2 },
    energy: { u: "J",      f: 1,    dec: 1 },
    stiffness: { u: "N/m", f: 1,    dec: 0 },
  },
  imperial: {
    force:  { u: "lbf",    f: 0.2248089431, dec: 1 },
    length: { u: "ft",     f: 3.280839895,  dec: 2 },
    torque: { u: "lbf·ft", f: 0.7375621493, dec: 1 },
    mass:   { u: "lb",     f: 2.2046226218, dec: 1 },
    angle:  { u: "°",      f: 1, dec: 0 },
    none:   { u: "ø",      f: 1, dec: 2 },
    stress: { u: "ksi",    f: 1.450377377e-7, dec: 1 },
    area:   { u: "in²",    f: 1550.0031,      dec: 3 },
    mm:     { u: "in",     f: 39.37007874,    dec: 3 },
    lineload: { u: "lbf/ft", f: 0.0685217659, dec: 1 },
    velocity: { u: "ft/s", f: 3.280839895, dec: 1 },
    drag:   { u: "lb/ft",  f: 0.671968975, dec: 3 },
    accel:  { u: "ft/s²",  f: 3.280839895, dec: 1 },
    time:   { u: "s",      f: 1, dec: 2 },
    energy: { u: "ft·lbf", f: 0.7375621493, dec: 1 },
    stiffness: { u: "lbf/ft", f: 0.0685217659, dec: 1 },
  },
};

export const UNIT_SYSTEMS = Object.keys(SYSTEMS);
/** every display factor (value shown = value · factor), for lib/controls.js (typed values, rule 31) */
export const unitFactors = () => [...Object.values(SYSTEMS).flatMap((t) => Object.values(t).map((d) => d.f)), Math.PI / 180];

export const ANGLE_UNITS = ["deg", "rad"];
const RADIANS = { u: "rad", f: Math.PI / 180, dec: 2 };

/** angleUnit: "deg" (default) or "rad" — display only, angles stay in degrees inside. */
export function makeUnits(system, num, angleUnit = "deg") {
  const base = SYSTEMS[system] || SYSTEMS.metric;
  const table = angleUnit === "rad" ? { ...base, angle: RADIANS } : base;
  const spec = (dim) => {
    if (!table[dim]) throw new Error(`Unknown dimension "${dim}"`);
    return table[dim];
  };
  // In metric, the caller's decimals win; in imperial, use the table's (converted values aren't round).
  const decimals = (dim, dec) =>
    (dim === "angle" && angleUnit === "rad") || (system !== "metric" && dim !== "angle" && dim !== "time") || dec === undefined ? spec(dim).dec : dec;
  const v = (x, dim) => x * spec(dim).f;
  const n = (x, dim, dec) => num(v(x, dim), decimals(dim, dec));
  const u = (dim) => `[${spec(dim).u}]`;
  return {
    system, angleUnit, v, n, u,
    q: (x, dim, dec) => `${n(x, dim, dec)} ${u(dim)}`,
    /** the same units with another angle unit */
    withAngle: (a) => makeUnits(system, num, a),
  };
}
