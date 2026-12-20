// Publish only the site. Keep the Worker and tests out of the assets directory.
import { mkdirSync, copyFileSync } from "node:fs";
mkdirSync("public", { recursive: true });
copyFileSync("index.html", "public/index.html");
