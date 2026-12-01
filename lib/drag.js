// Pointer-based dragging that works with mouse, touch and pen, in any SVG
// coordinate frame (including rotated groups).

/** Convert a pointer event to the local coordinates of `frame` (an SVG element). */
export function toLocal(frame, evt) {
  const svg = frame.ownerSVGElement || frame;
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  return pt.matrixTransform(frame.getScreenCTM().inverse());
}

/**
 * Make `handle` draggable. Callbacks receive points in `frame`'s coordinates.
 * frame may be a function returning the element (useful when it changes).
 */
export function draggable(handle, { frame, onStart, onMove, onEnd }) {
  const getFrame = typeof frame === "function" ? frame : () => frame;
  handle.classList.add("draggable");
  handle.style.touchAction = "none";

  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    handle.setPointerCapture(e.pointerId);
    handle.classList.add("dragging");
    onStart?.(toLocal(getFrame(), e), e);

    const move = (ev) => onMove?.(toLocal(getFrame(), ev), ev);
    const up = (ev) => {
      handle.classList.remove("dragging");
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      onEnd?.(toLocal(getFrame(), ev), ev);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  });
}
