// Two ways to show directions of forces and moments (chosen per step with
// "signs" in content, and switchable by students):
//
//   "magnitude" — every value positive; the ARROW shows the direction.
//   "axes"      — positive directions are fixed by axes (x →, y ↑, rotation ↺+);
//                 values carry a sign relative to them.
//
// Teaching rule used in all applets:
//   • known data (given forces, distances, angles): arrows in their real direction,
//     values positive;
//   • unknowns being calculated: draw an ASSUMED direction (dashed, the positive one),
//     compute a signed result relative to it, then optionally show the REAL direction
//     with a positive value ("direction": "assumed" | "real").

import { el, arrow, arcArrow, label } from "./svg.js";

export const SIGN_MODES = ["magnitude", "axes"];

/** "+600", "−600", "0" from a number and its formatted text (formatted text already has "−"). */
export const signed = (x, text) => (x > 1e-9 ? `+${text}` : text);

/** Negative numbers inside a calculation get brackets: 600 + (−600). */
export const paren = (x, text) => (x < -1e-9 ? `(${text})` : text);

/** Axes glyph: x →, y ↑ and the positive rotation ↺+. Returns a <g> (hide with style.display). */
export function drawAxes(parent, x, y, { size = 42, rotation = true } = {}) {
  const g = el("g", { class: "axes c-guide" }, parent);
  arrow(g, "thin", { head: 9, width: 8 }).update(x, y, x + size, y);
  arrow(g, "thin", { head: 9, width: 8 }).update(x, y, x, y - size);
  label(g, "small").update(x + size + 10, y, "x");
  label(g, "small").update(x, y - size - 10, "y");
  if (rotation) {
    arcArrow(g, "thin", { head: 9 }).update(x + size + 34, y - size / 2, 14, -60, 260);
    label(g, "small").update(x + size + 34, y - size / 2, "+");
  }
  return g;
}
