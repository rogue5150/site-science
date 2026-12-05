// The welcome page (index.html): every course, its lessons (pages) and their parts (applets), from courses.json (the only
// list); texts in home.texts.json. A live projectile simulation in the hero (two real sliders), neon sine waves under the
// title, a small drawing for each lesson. Colours: the house tokens (theme/tokens.css); light or dark like the device (rule 35).
import { brand } from "./theme/brand.js";
import { savedLang, rememberLang, startTheme, toggleTheme } from "./lib/applet.js";

startTheme();                                                   // first, before anything is drawn (rule 35)
document.getElementById("theme").addEventListener("click", toggleTheme);

const NS = "http://www.w3.org/2000/svg";
const c = (t) => `var(--c-${t})`;

/* ---------------- small drawings, one per lesson (viewBox 0 0 200 170) ---------------- */
function arrow(x1, y1, x2, y2, col, w = 3, head = 9) {
  const a = Math.atan2(y2 - y1, x2 - x1), hx = x2 - head * Math.cos(a), hy = y2 - head * Math.sin(a);
  const lx = hx - head * 0.55 * Math.sin(a), ly = hy + head * 0.55 * Math.cos(a), rx = hx + head * 0.55 * Math.sin(a), ry = hy - head * 0.55 * Math.cos(a);
  return `<line x1="${x1}" y1="${y1}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" style="stroke:${col}" stroke-width="${w}" stroke-linecap="round"/>` +
    `<path d="M${x2},${y2} L${lx.toFixed(1)},${ly.toFixed(1)} L${rx.toFixed(1)},${ry.toFixed(1)}Z" style="fill:${col}"/>`;
}
const poly = (f, x0, x1, step = 4) => { const p = []; for (let x = x0; x <= x1; x += step) p.push(`${x},${f(x).toFixed(1)}`); return p.join(" "); };
const ART = {
  beams: () => `<rect x="20" y="70" width="160" height="10" rx="2" style="fill:${c("object")}"/>
    <path d="M30 80 l-10 16 h20z M170 80 l-10 16 h20z" style="fill:${c("object")}" opacity=".8"/>
    ${arrow(70, 22, 70, 66, c("force"))}${arrow(130, 30, 130, 66, c("force"))}${arrow(30, 128, 30, 100, c("reaction"))}${arrow(170, 128, 170, 100, c("reaction"))}
    <path d="M30 140 Q100 175 170 140" style="fill:${c("bending")};stroke:${c("bending")}" fill-opacity=".25" stroke-width="2.5"/>`,
  moments: () => `<rect x="40" y="86" width="130" height="12" rx="6" style="fill:${c("object")}" transform="rotate(-14 50 92)"/>
    <circle cx="50" cy="92" r="9" fill="none" style="stroke:${c("pivot")}" stroke-width="3"/>${arrow(160, 20, 160, 66, c("force"), 3.5)}
    <path d="M86 132 A48 48 0 0 1 22 70" fill="none" style="stroke:${c("moment")}" stroke-width="3"/><path d="M16 78 L22 62 L32 76Z" style="fill:${c("moment")}"/>
    <line x1="50" y1="92" x2="158" y2="66" style="stroke:${c("distance")}" stroke-width="2" stroke-dasharray="5 5"/>`,
  projectile: () => `<path d="M20 150 Q100 -30 185 150" fill="none" style="stroke:${c("guide")}" stroke-width="2" stroke-dasharray="4 6"/>
    <circle cx="60" cy="72" r="7" style="fill:${c("pivot")}"/>${arrow(60, 72, 100, 40, c("velocity"))}${arrow(60, 72, 60, 112, c("weight"))}
    <line x1="10" y1="150" x2="195" y2="150" style="stroke:${c("guide")}" stroke-width="2"/>`,
  energy: () => `<path d="M15 30 C60 30 70 150 110 150 S160 70 190 70" fill="none" style="stroke:${c("object")}" stroke-width="4"/>
    <circle cx="40" cy="38" r="9" style="fill:${c("spring")}"/>
    ${[[60, "moment"], [35, "spring"], [95, "total"]].map(([h, k], i) => `<rect x="${130 + i * 18}" y="${150 - h}" width="12" height="${h}" rx="2" style="fill:${c(k)}" opacity=".85"/>`).join("")}`,
  integration: () => {
    const f = (x) => 120 - 60 * Math.sin((x - 20) / 50) - (x - 20) * 0.15;
    let s = "";
    for (let i = 0; i < 8; i++) { const x = 30 + i * 18, y = f(x + 9); s += `<rect x="${x}" y="${y.toFixed(0)}" width="16" height="${(150 - y).toFixed(0)}" style="fill:${c("area")};stroke:${c("area")}" fill-opacity=".35" stroke-width="1"/>`; }
    return s + `<polyline points="${poly(f, 15, 185, 5)}" fill="none" style="stroke:${c("func")}" stroke-width="3"/><line x1="10" y1="150" x2="195" y2="150" style="stroke:${c("guide")}" stroke-width="2"/>`;
  },
  factorisation: () => `<line x1="10" y1="90" x2="195" y2="90" style="stroke:${c("guide")}" stroke-width="2"/>
    <polyline points="${poly((x) => 90 - 0.00012 * (x - 40) * (x - 100) * (x - 165), 20, 184)}" fill="none" style="stroke:${c("func")}" stroke-width="3"/>
    ${[[40, "ring-1"], [100, "ring-2"], [165, "track-x"]].map(([x, k]) => `<circle cx="${x}" cy="90" r="7" fill="none" style="stroke:${c(k)}" stroke-width="3"/>`).join("")}`,
  methods: () => [[150, "num"], [110, "pivot"], [130, "moment"], [80, "force"]].map(([w, k], i) =>
    `<rect x="25" y="${30 + i * 32}" width="${w}" height="12" rx="6" style="fill:${c(k)}" opacity="${i === 3 ? 1 : 0.55}"/>`).join("") +
    `<path d="M175 40 v80" style="stroke:${c("moment")}" stroke-width="2.5"/><path d="M168 112 L175 126 L182 112Z" style="fill:${c("moment")}"/>`,
};
const art = (p) => `<svg viewBox="0 0 200 170" aria-hidden="true">${(ART[p] || (() => ""))()}</svg>`;

/* ---------------- neon sine waves under the title ---------------- */
function waves() {
  const lines = [["bending", 70, 0, 0.9], ["shear", 50, 1.3, 0.9], ["reaction", 85, 2.4, 0.85], ["force", 36, 3.5, 0.75], ["normal", 60, 4.6, 0.6]];
  return `<svg viewBox="0 0 2000 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><filter id="glow" x="-5%" y="-50%" width="110%" height="200%">
    <feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    ${lines.map(([k, amp, ph, op]) => `<polyline points="${poly((x) => 160 + amp * Math.sin(x / 160 + ph) + 30 * Math.sin(x / 53 + ph * 2), 0, 2000, 10)}"
      fill="none" style="stroke:${c(k)}" stroke-width="3" filter="url(#glow)" opacity="${op}"/>`).join("")}</svg>`;
}

/* ---------------- the live projectile in the hero ---------------- */
const G = 9.81, X0 = 40, Y0 = 290, S = 15;              // ground [px], scale [px/m]
const fmt = (v, d = 1) => v.toFixed(d).replace(".", ",");
function simulation(box, t) {
  box.innerHTML = `
    <div class="gh"><span>${t.sim}</span><b>● ${t.live}</b></div>
    <svg class="sim" viewBox="0 0 520 330" aria-hidden="true">
      <g class="grid">${Array.from({ length: 14 }, (_, i) => `<line x1="${i * 40}" y1="0" x2="${i * 40}" y2="330"/>`).join("")}${Array.from({ length: 9 }, (_, i) => `<line x1="0" y1="${10 + i * 40}" x2="520" y2="${10 + i * 40}"/>`).join("")}</g>
      <path class="path" fill="none" stroke-width="4"/>
      <g class="dots"></g>
      <line x1="20" y1="${Y0}" x2="500" y2="${Y0}" style="stroke:${c("guide")}" stroke-width="2"/>
      <g class="vec"></g><circle class="ball" r="11" style="fill:${c("pivot")}"/>
    </svg>
    <div class="ctrl">
      <label><span>v₀ = <b data-v></b></span><input type="range" min="6" max="16" step="0.5" value="14" data-in="v" aria-label="v₀"></label>
      <label><span>α = <b data-a></b></span><input type="range" min="20" max="75" step="1" value="55" data-in="a" aria-label="α"></label>
      <label class="ro"><span>t = <b data-t></b></span></label>
    </div>`;
  const $ = (s) => box.querySelector(s);
  let v = 14, a = 55, time = 0, last = performance.now();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pos = (tt) => {
    const r = (a * Math.PI) / 180;
    return [X0 + S * v * Math.cos(r) * tt, Y0 - S * (v * Math.sin(r) * tt - (G * tt * tt) / 2)];
  };
  const flight = () => (2 * v * Math.sin((a * Math.PI) / 180)) / G;
  // a vector: shaft and head, and its name with a small arrow above it (rule 21)
  const vec = (x, y, dx, dy, k, name, nx, ny) => `${arrow(x, y, x + dx, y + dy, c(k), 3.5, 12)}
    <text x="${nx}" y="${ny}" style="fill:${c(k)}" font-size="17" font-weight="700">${name}</text>
    <path d="M${nx} ${ny - 16} h${name.length * 8} m-4 -3 l4 3 l-4 3" fill="none" style="stroke:${c(k)}" stroke-width="1.6"/>`;
  function draw() {
    const T = flight(), pts = [];
    for (let i = 0; i <= 40; i++) pts.push(pos((T * i) / 40).map((n) => n.toFixed(1)).join(","));
    $(".path").setAttribute("d", `M${pts.join(" L")}`);
    $(".dots").innerHTML = Array.from({ length: 9 }, (_, i) => { const [x, y] = pos((T * (i + 1)) / 10); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`; }).join("");
    const tt = Math.min(time, T), [x, y] = pos(tt), r = (a * Math.PI) / 180;
    const vx = v * Math.cos(r), vy = v * Math.sin(r) - G * tt, k = 4.2;
    $(".ball").setAttribute("cx", x); $(".ball").setAttribute("cy", y);
    $(".vec").innerHTML = vec(x, y, vx * k, -vy * k, "velocity", "v", x + vx * k + 6, y - vy * k - 4) + vec(x, y, 0, 52, "weight", "m·g", x + 8, y + 62);
    $("[data-v]").textContent = `${fmt(v)} [m/s]`; $("[data-a]").textContent = `${fmt(a, 0)} [°]`; $("[data-t]").textContent = `${fmt(tt, 2)} [s]`;
  }
  box.querySelectorAll("input").forEach((i) => i.addEventListener("input", () => {
    if (i.dataset.in === "v") v = +i.value; else a = +i.value;
    time = 0; draw();
  }));
  if (still) { time = flight() * 0.4; draw(); return; }
  const tick = (now) => {
    time += Math.min(0.05, (now - last) / 1000) * 0.9; last = now;
    if (time > flight() + 0.8) time = 0;                     // lands, waits a moment, starts again
    draw(); requestAnimationFrame(tick);
  };
  draw(); requestAnimationFrame(tick);
}

/* ---------------- the page ---------------- */
const courses = await (await fetch("courses.json")).json();
const texts = await (await fetch("home.texts.json")).json();
const params = new URLSearchParams(location.search);
const codes = brand.languages.map((l) => l.code);
let lang = [params.get("lang"), savedLang(), brand.defaultLang].find((l) => codes.includes(l));

const select = document.getElementById("lang");
select.innerHTML = brand.languages.map((l) => `<option value="${l.code}">${l.label}</option>`).join("");
select.addEventListener("change", () => { lang = select.value; rememberLang(lang); render(); });
const [first, ...rest] = brand.siteName.split(" ");
document.getElementById("wordmark").innerHTML = `${first}${rest.length ? `<span>${rest.join(" ")}</span>` : ""}`;
document.getElementById("waves").innerHTML = waves();

// a lesson's address: on the site, its page; in a preview published on claude.ai (globalThis.__HOME_PUBLISHED__), its published link
const lessonUrl = (p, scene) => (globalThis.__HOME_PUBLISHED__ ? courses.pages[p]?.published || "#"
  : `pages/${p}/?lang=${lang}${scene ? `&scene=${scene}` : ""}`);

function render() {
  const t = { ...texts.en, ...texts[lang] }, tr = (o) => o?.[lang] || o?.en || "";
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const $ = (id) => document.getElementById(id);
  document.documentElement.lang = lang;
  document.title = t.title;
  select.value = lang; select.setAttribute("aria-label", t.language);
  $("tag").textContent = t.tag;
  $("title").innerHTML = t.words.map((w, i) => `<span class="w${i}">${w}</span>`).join("");
  $("lead").textContent = t.lead;
  $("try").textContent = `${t.try} →`; $("try").href = lessonUrl("projectile");
  $("see").textContent = `${t.courses} ↓`;
  $("lessons-title").innerHTML = `${t.lessonsA} <span>${t.lessonsB}</span>`;
  simulation($("sim"), { ...t, sim: tr(courses.applets.throw?.title) });
  $("courses").innerHTML = courses.courses.map((co) => `
    <section class="course">
      <div class="course-head"><h3>${tr(co.title)}</h3><small>${plural(co.pages.length, t.lesson, t.lessons)}</small></div>
      <div class="grid">${co.pages.map((p) => {
        const page = courses.pages[p], n = page.applets.length;
        return `<a class="card" href="${lessonUrl(p)}">${art(p)}
          <div><h4>${tr(page.title)}</h4><span>${plural(n, t.part, t.parts)} →</span></div><b>${String(n).padStart(2, "0")}</b></a>`;
      }).join("")}</div>
    </section>`).join("");
  $("tips-title").textContent = t.tipsTitle;
  $("tips").innerHTML = t.tips.map((p) => `<li>${p}</li>`).join("");
  $("footer").textContent = brand.footerNote;
  if (globalThis.__HOME_PUBLISHED__) for (const a of document.querySelectorAll('a[href^="http"]')) { a.target = "_blank"; a.rel = "noopener"; }
}
render();
