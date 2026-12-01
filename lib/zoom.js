// Zoom, pan (and, for a 3D view, turning) of a drawing, with the SAME gestures in every applet
// (CLAUDE.md, rule 26: "the gesture that scrolls the page everywhere scrolls it on the drawing too;
// the drawing is handled with the other gesture"):
//
//                              iPhone / iPad                 Mac trackpad                 mouse
//   scroll the page            1 finger                      2-finger swipe               wheel
//   move the drawing           2 fingers                     click-drag (2D background)   drag (2D background)
//                                                            shift + click-drag (3D)      right or shift + drag (3D)
//   zoom the drawing           pinch                         pinch                        ctrl + wheel
//   turn the 3D view           hold ~0.3 s, then drag        click-drag                   drag
//   drag a handle              1 finger on it (at once)      click-drag on it             drag on it
//   back to the whole view     double tap                    double click                 double click
//   2D drawings never turn; the two-finger twist does nothing.
//
// A grey line under the drawing tells the gestures of the device in use, and a short message reminds
// "two fingers" when one finger scrolls the page over a zoomed-in drawing.
// Draggable handles (lib/drag.js) stop their own pointer events and keep touch-action: none.

import { exportFigure } from "./export.js";

const HOLD_MS = 300, SLOP = 8, TAP_MS = 300;

export function makeZoomable(svg, { stage, labels = {}, extra = [], orbit = null, hint: hintBelow = true }) {
  const b = svg.viewBox.baseVal;
  let base = { x: b.x, y: b.y, w: b.width, h: b.height };
  let ratio = base.h / base.w;
  let vb = { ...base };
  const apply = () => svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);

  function zoomAt(factor, cx, cy) {
    const w = Math.min(base.w * 3, Math.max(base.w / 6, vb.w * factor));
    const k = w / vb.w;
    vb = { x: cx - (cx - vb.x) * k, y: cy - (cy - vb.y) * k, w, h: w * ratio };
    apply();
  }
  const zoomCenter = (f) => zoomAt(f, vb.x + vb.w / 2, vb.y + vb.h / 2);
  const fit = () => { vb = { ...base }; apply(); };
  const unitsPerPx = () => vb.w / svg.getBoundingClientRect().width;
  const toSvg = (clientX, clientY) => {
    const r = svg.getBoundingClientRect();
    return [vb.x + (clientX - r.left) * unitsPerPx(), vb.y + (clientY - r.top) * unitsPerPx()];
  };
  const panBy = (dxPx, dyPx) => { const u = unitsPerPx(); vb.x -= dxPx * u; vb.y -= dyPx * u; apply(); };
  const zoomed = () => Math.abs(vb.w - base.w) > 1e-6 || Math.abs(vb.x - base.x) > 1e-6 || Math.abs(vb.y - base.y) > 1e-6;
  const onHandle = (t) => !!t?.closest?.(".draggable");
  const inOrbit = (t) => !!orbit && (orbit.area === t || orbit.area.contains?.(t));

  // buttons
  const bar = document.createElement("div");
  bar.className = "zoom-bar";
  bar.innerHTML = `
    <button type="button" data-z="in" aria-label="${labels.zoomIn || "Zoom in"}" title="${labels.zoomIn || "Zoom in"}">+</button>
    <button type="button" data-z="out" aria-label="${labels.zoomOut || "Zoom out"}" title="${labels.zoomOut || "Zoom out"}">−</button>
    <button type="button" data-z="fit" aria-label="${labels.fit || "Fit"}" title="${labels.fit || "Fit"}">⤢</button>`;
  bar.querySelector('[data-z="in"]').addEventListener("click", () => zoomCenter(1 / 1.3));
  bar.querySelector('[data-z="out"]').addEventListener("click", () => zoomCenter(1.3));
  bar.querySelector('[data-z="fit"]').addEventListener("click", fit);
  // extra buttons an applet adds beside + / − / fit: { text, title, onClick }
  for (const b of extra) {
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "zoom-extra"; btn.textContent = b.text;
    btn.title = b.title; btn.setAttribute("aria-label", b.title);
    btn.addEventListener("click", b.onClick);
    bar.prepend(btn);
  }
  // export the drawing as an image (rule 34): the first button of the bar, a small menu PNG / JPG under it
  const exp = document.createElement("div");
  exp.className = "zoom-export";
  const expTitle = labels.exportTitle || "Save the drawing as an image";
  exp.innerHTML = `<button type="button" class="zoom-extra zoom-export-btn" aria-haspopup="true" aria-expanded="false" title="${expTitle}" aria-label="${expTitle}">
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span class="zoom-export-word">${labels.exportImage || "Image"}</span></button>
    <div class="zoom-export-menu" role="menu" hidden>
      <button type="button" role="menuitem" data-format="png">PNG</button>
      <button type="button" role="menuitem" data-format="jpg">JPG</button>
    </div>`;
  const expBtn = exp.querySelector(".zoom-export-btn"), expMenu = exp.querySelector(".zoom-export-menu");
  const showMenu = (on) => { expMenu.hidden = !on; expBtn.setAttribute("aria-expanded", String(on)); };
  expBtn.addEventListener("click", (e) => { e.stopPropagation(); showMenu(expMenu.hidden); });
  expMenu.addEventListener("click", async (e) => {
    const f = e.target.closest("[data-format]")?.dataset.format;
    if (!f) return;
    showMenu(false);
    expBtn.disabled = true;
    try { await exportFigure(svg, f, base); } finally { expBtn.disabled = false; }
  });
  document.addEventListener("click", (e) => { if (!exp.contains(e.target)) showMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") showMenu(false); });
  bar.prepend(exp);
  stage.classList.add("is-zoomable");
  stage.append(bar);

  // the gestures of this device, in grey under the drawing (one line, always the same height)
  const touchDevice = typeof matchMedia === "function" && matchMedia("(hover: none) and (pointer: coarse)").matches;
  const hint = document.createElement("p");
  hint.className = "zoom-hint";
  const hintText = (touchDevice ? (orbit ? labels.gestureTouch3d : labels.gestureTouch) : (orbit ? labels.gestureMouse3d : labels.gestureMouse)) || "";
  hint.textContent = hintText;
  // an applet may write it itself where it is most needed (hint: false), e.g. at the top of a 3D view
  if (hintBelow) stage.append(hint);
  const toast = document.createElement("div");
  toast.className = "zoom-toast";
  toast.textContent = labels.gestureTwoFingers || "";
  stage.append(toast);
  let toastTimer = 0;
  const remind = () => {
    if (!toast.textContent) return;
    toast.classList.add("is-shown");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-shown"), 1600);
  };

  /* ---------- mouse, pen, trackpad (pointer events; touch is handled below) ---------- */
  let drag = null;                     // { mode: "pan" | "orbit", x, y }
  svg.addEventListener("contextmenu", (e) => { if (!onHandle(e.target)) e.preventDefault(); });   // right-drag moves
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || onHandle(e.target)) return;
    if (e.button !== 0 && e.button !== 2) return;
    const turn = inOrbit(e.target) && e.button === 0 && !e.shiftKey;
    drag = { mode: turn ? "orbit" : "pan", x: e.clientX, y: e.clientY };
    svg.setPointerCapture(e.pointerId);
    if (turn) orbit.onStart?.(e);
    stage.classList.add(turn ? "is-turning" : "is-panning");
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerType === "touch") return;
    if (drag.mode === "orbit") orbit.onMove?.(e.clientX - drag.x, e.clientY - drag.y, e);
    else { panBy(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; }
  });
  const endDrag = (e) => {
    if (!drag || e.pointerType === "touch") return;
    if (drag.mode === "orbit") orbit.onEnd?.(e);
    drag = null;
    stage.classList.remove("is-turning", "is-panning");
  };
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);
  svg.addEventListener("dblclick", (e) => { if (!onHandle(e.target) && Date.now() - lastTouch > 800) fit(); });

  // wheel: the two-finger swipe of a trackpad (or the mouse wheel) always scrolls the page; ctrl + wheel
  // (and the trackpad pinch, which Chrome and Firefox send as ctrl + wheel) zooms around the pointer
  svg.addEventListener("wheel", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const [cx, cy] = toSvg(e.clientX, e.clientY);
    zoomAt(Math.exp(e.deltaY * 0.01), cx, cy);
  }, { passive: false });
  // Safari on a Mac trackpad: the pinch comes as gesture events (on iPhone the touches below do it)
  let gScale = 1;
  svg.addEventListener("gesturestart", (e) => { e.preventDefault(); gScale = 1; });
  svg.addEventListener("gesturechange", (e) => {
    e.preventDefault();
    if (touches.n) return;                     // touch screen: handled by the touches
    const [cx, cy] = toSvg(e.clientX, e.clientY);
    zoomAt(gScale / e.scale, cx, cy);
    gScale = e.scale;
  });
  svg.addEventListener("gestureend", (e) => e.preventDefault());

  /* ---------- touch screens (touch events: the page keeps its own one-finger scroll) ---------- */
  // CSS: touch-action pan-x pan-y on the drawing, none on the handles
  const touches = { n: 0, last: null, hold: 0, armed: false, start: null, moved: false, handle: false, warned: false };
  let lastTouch = 0, lastTap = 0;
  const two = (tl) => {
    const [p, q] = [tl[0], tl[1]];
    return { mx: (p.clientX + q.clientX) / 2, my: (p.clientY + q.clientY) / 2, dist: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY) };
  };
  const cancelHold = () => { clearTimeout(touches.hold); touches.hold = 0; };
  svg.addEventListener("touchstart", (e) => {
    lastTouch = Date.now();
    touches.n = e.touches.length;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      touches.start = [t.clientX, t.clientY];
      touches.moved = false;
      touches.armed = false;
      touches.warned = false;
      touches.handle = onHandle(e.target);
      // the 3D view: a finger held still for a moment, then moved, turns it
      if (!touches.handle && inOrbit(e.target)) {
        touches.hold = setTimeout(() => {
          touches.hold = 0;
          if (touches.moved) return;
          touches.armed = true;
          stage.classList.add("is-turning");
          orbit.onStart?.(t);
        }, HOLD_MS);
      }
    } else {
      cancelHold();
      if (touches.armed) { touches.armed = false; stage.classList.remove("is-turning"); orbit.onEnd?.(); }
      if (e.touches.length === 2) { e.preventDefault(); touches.last = two(e.touches); }   // two fingers: the drawing
    }
  }, { passive: false });
  svg.addEventListener("touchmove", (e) => {
    if (e.touches.length >= 2) {
      e.preventDefault();                              // no page scroll, no page zoom under two fingers
      const now = two(e.touches), last = touches.last;
      if (last && last.dist > 0) {
        const [cx, cy] = toSvg(now.mx, now.my);
        zoomAt(last.dist / now.dist, cx, cy);
        panBy(now.mx - last.mx, now.my - last.my);
      }
      touches.last = now;
      return;
    }
    const t = e.touches[0];
    if (!t || !touches.start) return;
    const dx = t.clientX - touches.start[0], dy = t.clientY - touches.start[1];
    if (Math.hypot(dx, dy) > SLOP) touches.moved = true;
    if (touches.handle) { e.preventDefault(); return; }            // the handle moves, not the page
    if (touches.armed) { e.preventDefault(); orbit.onMove?.(dx, dy, t); return; }
    if (touches.moved) {
      cancelHold();                                    // a quick swipe: the page scrolls (natively)
      if (zoomed() && !touches.warned) { touches.warned = true; remind(); }
    }
  }, { passive: false });
  svg.addEventListener("touchend", (e) => {
    lastTouch = Date.now();
    touches.n = e.touches.length;
    if (e.touches.length === 1) { touches.last = null; touches.start = null; return; }   // from 2 to 1 finger: stop there
    if (e.touches.length) return;
    cancelHold();
    if (touches.armed) { touches.armed = false; stage.classList.remove("is-turning"); orbit.onEnd?.(); }
    // a double tap on the drawing (not on a handle): back to the whole view
    else if (!touches.moved && !touches.handle && touches.start) {
      if (Date.now() - lastTap < TAP_MS) { e.preventDefault(); fit(); lastTap = 0; } else lastTap = Date.now();
    }
    touches.last = null;
    touches.start = null;
  }, { passive: false });
  svg.addEventListener("touchcancel", () => {
    cancelHold();
    touches.n = 0; touches.last = null; touches.start = null;
    if (touches.armed) { touches.armed = false; stage.classList.remove("is-turning"); orbit.onEnd?.(); }
  });

  /** The designed view changed size (e.g. taller diagrams): new base, back to the fitted view */
  const resize = (w, h) => { base = { x: 0, y: 0, w, h }; ratio = h / w; fit(); };
  return { fit, resize, zoomIn: () => zoomCenter(1 / 1.3), zoomOut: () => zoomCenter(1.3), hintText };
}
