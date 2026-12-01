// What the drawing's labels show (a display choice):
//   "both"   → F = 40 [N], but a vector is never equal to a number: vec(F) : 40 [N]
//              (read "has the magnitude / value"; the owner's convention)
//   "names"  → F
//   "values" → 40 [N]
// Labels that are only a name (points O, A…) are not affected.

export const LABEL_MODES = ["names", "values", "both"];

export function makeTag(mode = "both") {
  return (name, value) => (mode === "names" ? name : mode === "values" ? value : `${name} ${name.includes("vec(") ? ":" : "="} ${value}`);
}
