// The texts of an applet or of a page, assembled from the files where each text lives ONCE:
//   applets/<id>/content.<lang>.json   the applet's own texts (its title, its scene); "topic": "<t>" adds
//   shared/<t>/content.<lang>.json     the texts its topic shares with the other scenes of the topic (subtitle, ui, common)
//   pages/<p>/content.<lang>.json      a page's title and subtitle; its scenes come from its applets (courses.json)
// read(dir) gives the content file of a folder given RELATIVE to the applet or page folder ("" = itself), or null.
// Used by lib/applet.js in the browser (fetch) and by scripts/build.js (files); tests use it too.

async function withTopic(dir, read) {
  const c = await read(dir);
  if (!c?.topic) return c;
  const t = (await read(`${dir}../../shared/${c.topic}/`)) || {};
  const out = { ...t, ...c, ui: { ...(t.ui || {}), ...(c.ui || {}) } };
  if (t.common || c.common) out.common = { ...(t.common || {}), ...(c.common || {}) };
  delete out.topic;
  return out;
}

/** applets: the ids of the applets of a page (null for an applet on its own) */
export async function assembleContent(read, applets = null) {
  if (!applets) return withTopic("", read);
  const own = await read("");
  if (!own) return null;
  const out = { ...own, ui: { ...(own.ui || {}) }, scenes: {} };
  for (const id of applets) {
    const c = await withTopic(`../../applets/${id}/`, read);
    if (!c) throw new Error(`No content for applet ${id}`);
    Object.assign(out.ui, c.ui || {});
    Object.assign(out.scenes, c.scenes || {});
    if (c.common) out.common = { ...(out.common || {}), ...c.common };
  }
  return out;
}
