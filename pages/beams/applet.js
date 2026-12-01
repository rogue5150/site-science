// A page: several applets shown as tabs (the list is in courses.json; a test checks they match).
import { startPage } from "../../lib/page.js";
import beamScene from "../../applets/beam/scene.js";
import fibresScene from "../../applets/fibres/scene.js";
import integralsScene from "../../applets/integrals/scene.js";
import hookeScene from "../../applets/hooke/scene.js";

startPage(import.meta.url, { beam: beamScene, fibres: fibresScene, integrals: integralsScene, hooke: hookeScene }, { page: true });
