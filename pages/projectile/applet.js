// A page: several applets shown as tabs (the list is in courses.json; a test checks they match).
import { startPage } from "../../lib/page.js";
import throwScene from "../../applets/throw/scene.js";

startPage(import.meta.url, { throw: throwScene }, { page: true });
