// Animated transitions between two formulas, like the videos made with Manim, but in the page and interactive.
// A formula is HTML in which the pieces that should travel carry a key: <span data-k="D">x² − x − 2</span> (lib/mathhtml.js: k()).
// morph(box, html, ms): the new formula replaces the old one; every piece whose key is in both slides from its old place to
// its new one, pieces that are new fade in, pieces that are gone fade out where they were. A key used twice in the new formula
// (a factor that is distributed) makes both copies start from the one old piece. ms = 0: no animation (reduced motion, Back).
// A calculation written line under line (owner, 2026-11-29): the lines above stay still (option `only`: the new lines), and a
// piece of the new line starts from its LAST place above, like a copy that comes down.
// Shared by every applet (methods step by step, and any formula that changes); nothing here knows about mathematics.

const EASE = "cubic-bezier(.45, 0, .2, 1)";

/** The keyed pieces of a box, with their place on the screen. */
function places(box) {
  const out = new Map();
  // the LAST place of each key: a piece written on several lines travels from the latest one (the line just above)
  for (const e of box.querySelectorAll("[data-k]")) out.set(e.dataset.k, { rect: e.getBoundingClientRect(), html: e.outerHTML, color: getComputedStyle(e).color });
  return out;
}

/**
 * Replace the content of `box` by `html`, animated over `ms` milliseconds. `fit(box)` (optional) is called after the new content
 * is in place and before anything is measured (e.g. to shrink a formula that is too wide). Returns a promise that resolves when
 * the animation is over.
 */
export function morph(box, html, ms, { fit, only = null, reveal = null } = {}) {
  // only: a selector; just the pieces inside it move or fade in (the lines kept from before stay still)
  // reveal(box): scrolls the box to what must be seen (the new line). FIRST the board scrolls (a short glide), THEN the new line is
  // written (owner, 2026-12-01; Playbook: the student must see what happens; scrolling after the animation hid it)
  const before = ms > 0 ? places(box) : new Map();
  const s0 = box.scrollTop;
  const boxRect = box.getBoundingClientRect();
  // the pieces that disappear: ghosts at their old place, fading out (on top of the new content)
  const ghosts = [];
  box.innerHTML = html;
  fit?.(box);
  box.scrollTop = s0;
  reveal?.(box);
  if (!(ms > 0) || typeof Element.prototype.animate !== "function") return Promise.resolve();
  // how far the board scrolled: the old places move up by as much, and the board glides there before the writing starts
  const dy = box.scrollTop - s0, lead = Math.abs(dy) > 1 ? Math.min(450, ms * 0.4) : 0;
  if (dy) for (const o of before.values()) o.rect = { left: o.rect.left, top: o.rect.top - dy, width: o.rect.width, height: o.rect.height };
  const now = box.getBoundingClientRect();
  const kept = new Set();
  const runs = [];
  const scope = only ? [...box.querySelectorAll(only)] : [box];
  const inScope = (e) => scope.some((s) => s.contains(e));
  for (const e of box.querySelectorAll("[data-k]")) {
    if (!inScope(e)) { kept.add(e.dataset.k); continue; }
    const old = before.get(e.dataset.k);
    if (old) {
      kept.add(e.dataset.k);
      const r = e.getBoundingClientRect();
      const dx = old.rect.left - r.left, dy = old.rect.top - r.top;
      const sx = r.width ? old.rect.width / r.width : 1;
      const ty = old.rect.top - r.top;
      runs.push(e.animate([
        { transform: `translate(${dx}px, ${ty}px) scale(${Math.min(2, Math.max(0.5, sx))})`, transformOrigin: "left top" },
        { transform: "none", transformOrigin: "left top" },
      ], { duration: ms, delay: lead, easing: EASE, fill: "backwards" }));
    } else {
      runs.push(e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms * 0.6, delay: lead + ms * 0.4, easing: "ease-out", fill: "backwards" }));
    }
  }
  // the text without key (signs, brackets) fades in, so nothing jumps
  // (after a glide: from nothing, the line was not there while the board moved)
  for (const t of [...box.querySelectorAll(".mh-row")].filter(inScope)) runs.push(t.animate([{ opacity: lead ? 0 : 0.25 }, { opacity: 1 }], { duration: ms * 0.7, delay: lead, easing: "ease-out", fill: "backwards" }));
  for (const [key, old] of before) {
    if (kept.has(key)) continue;
    const g = document.createElement("div");
    g.className = "mh-ghost";
    g.innerHTML = old.html;
    Object.assign(g.style, { left: `${old.rect.left - now.left}px`, top: `${old.rect.top - now.top}px`, color: old.color });
    box.append(g);
    ghosts.push(g);
    runs.push(g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.5, delay: lead, easing: "ease-in", fill: "both" }));
  }
  // the glide: everything on the board starts where it was before the scroll and slides up to its place, then the writing starts
  if (lead) for (const c of box.children) runs.push(c.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: lead, easing: EASE }));
  void boxRect;
  return Promise.all(runs.map((a) => a.finished.catch(() => {}))).then(() => ghosts.forEach((g) => g.remove()));
}
