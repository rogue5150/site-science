// A page: several applets shown as tabs (the list is in courses.json; a test checks they match).
import { startPage } from "../../lib/page.js";
import trackScene from "../../applets/track/scene.js";
import pendulumScene from "../../applets/pendulum/scene.js";
import launcherScene from "../../applets/launcher/scene.js";

startPage(import.meta.url, { track: trackScene, pendulum: pendulumScene, launcher: launcherScene }, { page: true });
