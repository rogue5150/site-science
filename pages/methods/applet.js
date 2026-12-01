// A page: several applets shown as tabs (the list is in courses.json; a test checks they match).
import { startPage } from "../../lib/page.js";
import partialFractionsScene from "../../applets/partial-fractions/scene.js";

startPage(import.meta.url, { "partial-fractions": partialFractionsScene }, { page: true });
