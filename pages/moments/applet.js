// A page: several applets shown as tabs (the list is in courses.json; a test checks they match).
import { startPage } from "../../lib/page.js";
import spannerScene from "../../applets/spanner/scene.js";
import seesawScene from "../../applets/seesaw/scene.js";
import pointScene from "../../applets/point/scene.js";

startPage(import.meta.url, { spanner: spannerScene, seesaw: seesawScene, point: pointScene }, { page: true });
