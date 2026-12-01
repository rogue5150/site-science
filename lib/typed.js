// Values typed by the student (rule 31): a typed value may lie between the slider's steps (1 254,78) and must then be
// SHOWN as typed, not rounded to the readout's usual decimals (1 255). lib/controls.js valueEntry remembers each typed
// value (as displayed, with its number of decimals); lib/applet.js num() shows that value with at least those decimals,
// wherever it appears (readout, drawing, formulas).

const typed = [];   // { v, dec }, the last few typed values

export function rememberTyped(v, dec) {
  if (!dec) return;
  const i = typed.findIndex((t) => t.v === v);
  if (i >= 0) typed.splice(i, 1);
  typed.unshift({ v, dec });
  typed.length = Math.min(typed.length, 24);
}

/** the decimals a number needs to be shown as it was typed (0 when it was not typed) */
export function typedDecimals(x) {
  for (const t of typed) if (Math.abs(x - t.v) <= 1e-9 * Math.max(1, Math.abs(t.v))) return t.dec;
  return 0;
}
