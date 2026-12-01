// Scene "partial-fractions": the method "decompose N(x) / D(x) into partial fractions", step by step, with the method player
// (lib/method.js): questions that choose the way (degree of N < degree of D? which factors?), Manim-like animations of each
// step (speed adjustable), and the flowchart of the method beside it. The method itself is data: ./method.js.
import { definitionsBox } from "../../lib/controls.js";
import { createLesson } from "../../lib/lesson.js";
import { methodPlayer } from "../../lib/method.js";
import { METHOD, EXAMPLES } from "./method.js";

export function createPartialFractionsScene({ layout, scene, common, rich, num, ui, params, startStep, onStep }) {
  const Lb = { ...common, ...scene.labels };
  let player = null;
  const lesson = createLesson({
    note: layout.note, container: layout.instructions, steps: scene.steps, rich, ui, start: startStep,
    onEnter: (s, i) => { onStep?.(i); if (player && s.setup?.example) player.setExample(s.setup.example); },
  });
  player = methodPlayer({
    layout, ui, Lb, rich, num, params, method: METHOD, examples: EXAMPLES, exampleNames: Lb.examples,
    onState: (st) => lesson.update(st),
  });
  layout.formulas.append(definitionsBox(ui, Lb.defs, rich));   // no colour key: the coefficients are plain here
  lesson.go(lesson.index);
}

export default { create: createPartialFractionsScene };
