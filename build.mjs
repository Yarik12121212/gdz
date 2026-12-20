// Publish only the site. Keep the Worker and tests out of the assets directory.
import { mkdirSync, copyFileSync } from "node:fs";
mkdirSync("public", { recursive: true });
for (const file of ["index.html", "reader.css", "reader.js", "notes.js", "novel.js"]) {
    copyFileSync(file, "public/" + file);
}
