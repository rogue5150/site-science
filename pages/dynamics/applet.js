// A page: several applets shown as tabs (the list is in courses.json; a test checks they match).
import { startPage } from "../../lib/page.js";
import newtonScene from "../../applets/newton/scene.js";

startPage(import.meta.url, { "newton": newtonScene }, { page: true });
