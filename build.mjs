// Publish only the site. Keep the Worker and tests out of the assets directory.
import { mkdirSync, copyFileSync, cpSync } from "node:fs";
mkdirSync("public", { recursive: true });
for (const file of ["index.html", "themes.css", "themes.js", "reader.css", "reader.js", "notes.js", "novel.js", "library.js", "editions.js", "online.js", "characters.js"]) {
    copyFileSync(file, "public/" + file);
}
cpSync("texts", "public/texts", { recursive: true });
cpSync("social", "public/social", { recursive: true });
cpSync("fonts", "public/fonts", { recursive: true });
cpSync("diary", "public/diary", { recursive: true });
cpSync("russian", "public/russian", { recursive: true });
