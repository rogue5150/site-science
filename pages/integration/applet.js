// A page: several applets shown as tabs (the list is in courses.json; a test checks they match).
import { startPage } from "../../lib/page.js";
import areaScene from "../../applets/area/scene.js";
import accumulateScene from "../../applets/accumulate/scene.js";
import betweenScene from "../../applets/between/scene.js";

startPage(import.meta.url, { area: areaScene, accumulate: accumulateScene, between: betweenScene }, { page: true });
