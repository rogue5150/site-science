// A page: several applets shown as tabs (the list is in courses.json; a test checks they match).
import { startPage } from "../../lib/page.js";
import expandScene from "../../applets/expand/scene.js";
import rootsScene from "../../applets/roots/scene.js";
import hornerScene from "../../applets/horner/scene.js";
import candidatesScene from "../../applets/candidates/scene.js";
import complexScene from "../../applets/complex/scene.js";

startPage(import.meta.url, { "expand": expandScene, "roots": rootsScene, "horner": hornerScene, "candidates": candidatesScene, "complex": complexScene }, { page: true });
