// Looking for roots: the rational root test: ONE scene (scene.js), shown on its own here, and in any page that lists it (pages/*, courses.json).
// Made from templates/applet (npm run new-applet): it already follows every house rule of CLAUDE.md through the shared
// code in lib/ — keep building on lib/, never copy an old applet's code.
import { startPage } from "../../lib/page.js";
import scene from "./scene.js";

startPage(import.meta.url, { "candidates": scene });
