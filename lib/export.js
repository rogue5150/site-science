// Export the WHOLE drawing (whatever is zoomed or panned on the screen; current settings and theme) to a PNG or JPG image,
// for every applet (the button sits in the zoom bar, lib/zoom.js; CLAUDE.md rule 34).
//
// The drawing is styled by CSS (classes and theme variables), which an image file cannot read: each element's computed
// style is copied onto a clone first, then the clone is drawn on a canvas at twice the screen size (sharp in a document).
// Saving: inside claude.ai the page asks the viewer through the `downloads` capability (they confirm); elsewhere (local
// server, single-file build) a normal browser download.

const PROPS = [
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset",
  "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "opacity", "display", "visibility", "paint-order",
  "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "color",
];

// ask early: the namespace arrives later (null outside claude.ai or when the viewer cannot save)
const downloads = (() => {
  try { return typeof window !== "undefined" && window.claude?.use ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null); }
  catch { return Promise.resolve(null); }
})();

/**
 * The drawing → a Blob ("png" or "jpg"): the WHOLE frame, as in its normal view (what ⤢ shows), whatever is zoomed or panned
 * on the screen, at `scale` · its size on the screen (twice: sharp in a document). `base`: the normal view (lib/zoom.js).
 */
export async function figureBlob(svg, format = "png", scale = 2, base = null) {
  const r = svg.getBoundingClientRect(), vb0 = svg.viewBox.baseVal;
  base ??= { x: vb0.x, y: vb0.y, w: vb0.width, h: vb0.height };
  const area = base;
  const pxPerUnit = (r.width / base.w) * scale;             // the svg keeps its width on the screen, whatever the zoom
  const w = Math.max(1, Math.round(area.w * pxPerUnit)), h = Math.max(1, Math.round(area.h * pxPerUnit));
  const clone = svg.cloneNode(true);
  clone.setAttribute("viewBox", `${area.x} ${area.y} ${area.w} ${area.h}`);
  const src = [svg, ...svg.querySelectorAll("*")], dst = [clone, ...clone.querySelectorAll("*")];
  src.forEach((el, i) => {
    const cs = getComputedStyle(el), d = dst[i];
    if (!d?.style) return;
    for (const p of PROPS) d.style.setProperty(p, cs.getPropertyValue(p));
  });
  // what belongs to the screen, not to the figure (e.g. the gesture help written in a 3D view): class "no-export"
  for (const n of clone.querySelectorAll(".no-export")) n.remove();
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", w);
  clone.setAttribute("height", h);
  clone.style.setProperty("background", "none");
  // the drawing's background (the stage colour of the theme): an image has no page behind it
  const bg = getComputedStyle(svg.closest(".stage") || svg).backgroundColor || "#ffffff";
  const back = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  for (const [k, v] of Object.entries({ x: area.x, y: area.y, width: area.w, height: area.h, fill: bg })) back.setAttribute(k, v);
  clone.prepend(back);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext("2d");
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    return await new Promise((ok) => canvas.toBlob(ok, format === "jpg" ? "image/jpeg" : "image/png", 0.92));
  } finally { URL.revokeObjectURL(url); }
}

/** A file name from the page title and the time: "moments-the-turning-effect-2026-11-23-1432.png". */
export function figureName(format) {
  const slug = (document.title.split(" — ")[0] || "figure").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "figure";
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${slug}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.${format}`;
}

/** Export the drawing and offer the file. Resolves "saved", "declined" or "failed". */
export async function exportFigure(svg, format, base) {
  let blob;
  try { blob = await figureBlob(svg, format, 2, base); } catch { return "failed"; }
  if (!blob) return "failed";
  const filename = figureName(format);
  const dl = await downloads;
  if (dl) {
    try { await dl.save({ filename, data: blob }); return "saved"; }
    catch (e) { if (e?.code === "declined" || e?.code === "rate_limited") return "declined"; /* else: try the browser */ }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "saved";
}
