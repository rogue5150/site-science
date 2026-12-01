// Every applet and every page starts here. An applet = ONE scene (applets/<id>/scene.js exports { create, cls });
// a page = several applets, one at a time, chosen in a drop-down (pages/<p>/applet.js; which ones: courses.json, checked by a test).
//   startPage(import.meta.url, { beam: scene })                          an applet on its own
//   startPage(import.meta.url, { beam, hooke }, { page: true })          a page
// ?scene=<id> opens a tab, ?step=<n> a step of it; a language change keeps the tab and the step.
import { startApplet, sceneLayout } from "./applet.js";

export function startPage(base, scenes, { page = false } = {}) {
  return startApplet({ contentBase: base, applets: page ? Object.keys(scenes) : null, render: (app) => renderTabs(app, scenes) });
}

function renderTabs(app, SCENES) {
  const { content, params, session, mount } = app;
  const ids = Object.keys(content.scenes).filter((id) => SCENES[id]);
  session.scene ??= ids.includes(params.get("scene")) ? params.get("scene") : ids[0];
  session.steps ??= { [session.scene]: Math.max(0, (parseInt(params.get("step"), 10) || 1) - 1) };
  // the parts of a page: ONE drop-down, everywhere (owner, 2026-11-25: their number will grow; buttons would fill a phone
  // screen), numbered in the page's order (never in the texts: an applet can sit in any page). Only when there are several.
  mount.innerHTML = `
    ${ids.length > 1 ? `<div class="scene-select"><select aria-label="${app.ui.sceneChoice}">
      ${ids.map((id, i) => `<option value="${id}">${i + 1} · ${content.scenes[id].tab}</option>`).join("")}
    </select></div>` : ""}
    ${ids.map((id) => `<div class="scene ${SCENES[id].cls || ""}" data-body="${id}" hidden></div>`).join("")}`;
  const select = mount.querySelector(".scene-select select");
  const built = new Set();
  function open(id) {
    session.scene = id;
    for (const b of mount.querySelectorAll("[data-body]")) b.hidden = b.dataset.body !== id;
    if (select) select.value = id;
    // the address shows the part (?scene=…), so a link to it can be copied (pages served on their own site)
    try { const u = new URL(location.href); u.searchParams.set("scene", id); history.replaceState(null, "", u); } catch { /* sandboxed */ }
    if (built.has(id)) return;
    built.add(id);
    SCENES[id].create({
      ...app,
      scene: content.scenes[id],
      common: content.common,
      layout: sceneLayout(mount.querySelector(`[data-body="${id}"]`), app.ui),
      startStep: session.steps[id] || 0,
      onStep: (i) => { session.steps[id] = i; },
    });
  }
  select?.addEventListener("change", () => open(select.value));
  open(session.scene);
}
