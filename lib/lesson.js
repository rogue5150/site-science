// Step-by-step guidance shared by all applets.
//
// A scene's steps come from the content file. Each step may have:
//   title, text      — the explanation (bottom of the page, read once)
//   goal             — the task (also shown in the note above the drawing)
//   success          — shown once the goal is reached
//   check            — the goal, as ranges on the applet's live state:
//                      { "F": [30, null], "M": [-0.05, 0.05] }
//                      [min, max], null = unbounded; any other value = equality
//   setup, show      — interpreted by the applet itself (initial state, what to reveal)
//
// Checks are pure data, so new exercises can be written without code.

export function checkPasses(check, state) {
  if (!check) return false;
  return Object.entries(check).every(([key, rule]) => {
    const v = state[key];
    if (Array.isArray(rule)) {
      const [min, max] = rule;
      return (min === null || v >= min - 1e-9) && (max === null || v <= max + 1e-9);
    }
    return v === rule;
  });
}

/**
 * note:      element above the drawing — step arrows, current task, link to instructions
 * container: element at the bottom — full explanation, progress, Back/Next
 */
export function createLesson({ note, container, steps, rich, ui, start = 0, onEnter, onSuccess }) {
  let index = Math.min(Math.max(start, 0), steps.length - 1);
  const solved = new Set();

  note.innerHTML = `
    <button class="note-arrow" type="button" data-prev aria-label="${ui.back || "Back"}">‹</button>
    <div class="note-main">
      <div class="note-task"></div>
      <a class="note-link" href="#">${ui.instructionsBelow || "Instructions and explanations below"} ↓</a>
    </div>
    <button class="note-arrow" type="button" data-next aria-label="${ui.next || "Next"}">›</button>`;
  note.querySelector(".note-link").addEventListener("click", (e) => {
    e.preventDefault();
    container.closest("section")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  container.classList.add("lesson");
  container.innerHTML = `
    <div class="lesson-progress"></div>
    <h2 class="lesson-title"></h2>
    <div class="lesson-text"></div>
    <div class="lesson-goal"></div>
    <div class="lesson-success" aria-live="polite"></div>
    <div class="lesson-nav">
      <button class="btn" type="button" data-prev>${ui.back || "Back"}</button>
      <button class="btn btn-primary" type="button" data-next>${ui.next || "Next"}</button>
    </div>`;
  const $ = (s) => container.querySelector(s);
  const progress = $(".lesson-progress");

  steps.forEach((s, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "lesson-dot";
    dot.title = s.title;
    dot.setAttribute("aria-label", `${i + 1}. ${s.title}`);
    dot.addEventListener("click", () => go(i));
    progress.append(dot);
  });
  for (const root of [note, container]) {
    root.querySelector("[data-prev]").addEventListener("click", () => go(index - 1));
    root.querySelector("[data-next]").addEventListener("click", () => go(index + 1));
  }

  function render() {
    const s = steps[index];
    $(".lesson-title").innerHTML = `<span class="lesson-count">${index + 1}/${steps.length}</span> ${rich(s.title)}`;
    $(".lesson-text").innerHTML = rich(s.text);
    $(".lesson-goal").innerHTML = s.goal ? rich(s.goal) : "";
    $(".lesson-goal").hidden = !s.goal;
    for (const root of [note, container]) {
      root.querySelector("[data-prev]").disabled = index === 0;
      root.querySelector("[data-next]").disabled = index === steps.length - 1;
    }
    [...progress.children].forEach((d, i) => d.classList.toggle("is-current", i === index));
    renderState();
  }

  function renderState() {
    const s = steps[index];
    const ok = solved.has(index);
    const showSuccess = ok && s.success;
    $(".lesson-success").innerHTML = showSuccess ? `✓ ${rich(s.success)}` : "";
    $(".lesson-success").hidden = !showSuccess;
    $(".lesson-goal").classList.toggle("is-done", ok);
    [...progress.children].forEach((d, i) => d.classList.toggle("is-solved", solved.has(i)));

    // The note always says what to do now: the task, or ✓ the result.
    const count = `<span class="note-count">${index + 1}/${steps.length}</span>`;
    const task = showSuccess ? `✓ ${rich(s.success)}` : rich(s.goal || s.title);
    note.querySelector(".note-task").innerHTML = `${count} ${task}`;
    note.classList.toggle("is-done", ok);
    const last = index === steps.length - 1;
    for (const root of [note, container]) {
      root.querySelector("[data-next]").classList.toggle("is-pulsing", ok && !last);
    }
  }

  function go(i) {
    if (i < 0 || i >= steps.length) return;
    index = i;
    render();
    onEnter?.(steps[index], index);
  }

  /** Call whenever the applet's state changes. */
  function update(state) {
    const s = steps[index];
    if (!solved.has(index) && checkPasses(s.check, state)) {
      solved.add(index);
      renderState();
      onSuccess?.(s, index);
    }
  }

  render();
  return { go, update, get index() { return index; }, get step() { return steps[index]; } };
}
