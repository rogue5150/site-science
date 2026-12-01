// The applet "accumulate" on its own (one scene). Pages that show it with others: pages/*/ (courses.json).
import { startPage } from "../../lib/page.js";
import scene from "./scene.js";

startPage(import.meta.url, { accumulate: scene });
