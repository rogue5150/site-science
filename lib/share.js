// The "Share" button, in the header of every page and every applet (owner, 2026-11-25): share the whole page, or only the
// part shown now (its own applet). On a phone or tablet: the device's share sheet; elsewhere (or when it is not allowed,
// e.g. inside an embedded frame): the link is copied, and always shown selected so it can be copied by hand.
// The links come from courses.json: embedded by scripts/build.js (window.__APPLET_LINKS__), else read from courses.json
// (local site; on the public site, courses.json "site": the site's own addresses); an applet with no published link yet shares the page's link opened on that part (?scene=<id>).

const ICON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6h14v-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export async function loadLinks(base, applets) {
  if (globalThis.__APPLET_LINKS__) return globalThis.__APPLET_LINKS__;
  try {
    const courses = await (await fetch(new URL("../../courses.json", base))).json();
    const m = new URL(base).pathname.match(/\/(pages|applets)\/([\w-]+)\//);
    if (!m) return { self: "", applets: {} };
    // on the public site (courses.json "site", GitHub Pages): links to the site itself, so students stay there; elsewhere the
    // published claude.ai links
    const site = courses.site && location.href.startsWith(courses.site) ? courses.site : "";
    const link = (kind, id, v) => (site ? `${site}${kind}/${id}/` : v.published || "");
    const self = m[1] === "pages" ? (courses.pages[m[2]] ? link("pages", m[2], courses.pages[m[2]]) : "")
      : courses.applets[m[2]] ? link("applets", m[2], courses.applets[m[2]]) : "";
    return { self, applets: Object.fromEntries(Object.entries(courses.applets).map(([k, v]) => [k, link("applets", k, v)])),
      pages: Object.fromEntries(Object.entries(courses.pages).map(([k, v]) => [k, link("pages", k, v)])) };
  } catch { return { self: "", applets: {} }; }
}

export function shareButton(ui) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn share-btn";
  b.innerHTML = `${ICON}<span class="share-word">${ui.share}</span>`;
  b.title = ui.share;
  b.setAttribute("aria-label", ui.share);
  return b;
}

/** opens the menu under the button. ctx(): { title, links, scene: { id, name } | null, several } */
export function openShare(button, ui, ctx) {
  document.querySelector(".share-menu")?.remove();
  const { title, links, scene, several } = ctx();
  const here = () => { const u = new URL(location.href); return u.href; };
  const pageUrl = links.self || here();
  const partUrl = scene && (links.applets[scene.id] || (() => { const u = new URL(pageUrl, location.href); u.searchParams.set("scene", scene.id); return u.href; })());
  const menu = document.createElement("div");
  menu.className = "share-menu";
  menu.setAttribute("role", "dialog");
  menu.innerHTML = `
    <button type="button" class="btn" data-share="page">${ui.shareWhole}<small>${title}</small></button>
    ${several && scene ? `<button type="button" class="btn" data-share="part">${ui.shareOnly}<small>${scene.name}</small></button>` : ""}
    <input class="share-link" type="text" readonly hidden aria-label="${ui.shareLink}">
    <p class="share-done" hidden></p>`;
  button.after(menu);
  const field = menu.querySelector(".share-link"), done = menu.querySelector(".share-done");
  const share = async (url, name) => {
    field.hidden = false; field.value = url; field.focus(); field.select();
    const phone = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.share) {
      try { await navigator.share({ title: name, url }); return; } catch { /* closed or not allowed: copy */ }
    }
    try { await navigator.clipboard.writeText(url); done.textContent = ui.linkCopied; } catch { done.textContent = ui.copyThisLink; }
    done.hidden = false;
  };
  menu.querySelector('[data-share="page"]').addEventListener("click", () => share(pageUrl, title));
  menu.querySelector('[data-share="part"]')?.addEventListener("click", () => share(partUrl, scene.name));
  const close = (e) => { if (!menu.contains(e.target) && e.target !== button && !button.contains(e.target)) { menu.remove(); document.removeEventListener("pointerdown", close); } };
  setTimeout(() => document.addEventListener("pointerdown", close));
  menu.addEventListener("keydown", (e) => { if (e.key === "Escape") { menu.remove(); button.focus(); } });
}
