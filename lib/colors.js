// Two ways to colour the same diagram, chosen per step (content "colors") or by the student:
//
//   "role"  — by type: every given force green, every distance blue, every moment yellow
//             (reactions magenta; internal forces N blue, V violet, M orange: theme/tokens.css).
//             Best to learn WHAT each thing is.
//   "group" — by pair: things that work together share a colour (this weight, its
//             distance and its moment). Best to learn HOW they combine.
//
// colorOf(role, group) returns a CSS class; texts can use the same colours with
// {force:…} (by type) or {g1:…}, {g2:…} (by pair).

export const GROUP_COUNT = 6;

export function makeColorizer(mode = "role") {
  return (role, group) =>
    mode === "group" && group ? `c-g${((group - 1) % GROUP_COUNT) + 1}` : `c-${role}`;
}

/** Unicode subscript for naming: sub(2) → "₂" (W₂, d₂, M₂). */
export const sub = (n) => String(n).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d]);
