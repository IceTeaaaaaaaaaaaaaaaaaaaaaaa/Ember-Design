// Copies the shared Ember look from Ember Music (styles, themes, backgrounds, shared bits) into
// src/ember, so UI changes made there show up here too. Run: npm run sync-ui [path-to-Ember-Music]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(process.argv[2] || path.join(here, "../../Ember-Music"));
const files = {
  "src/renderer/src/styles/app.css": "src/ember/styles/app.css",
  "src/renderer/src/styles/ember-ui.css": "src/ember/styles/ember-ui.css",
  "src/renderer/src/lib/liquid.ts": "src/ember/lib/liquid.ts",
  "src/renderer/src/lib/scenes.ts": "src/ember/lib/scenes.ts",
  "src/renderer/src/lib/theme.ts": "src/ember/lib/theme.ts",
  "src/renderer/src/components/bits.tsx": "src/ember/components/bits.tsx",
  "src/renderer/src/components/raindrops.tsx": "src/ember/components/raindrops.tsx",
};
let n = 0;
for (const [from, to] of Object.entries(files)) {
  const a = path.join(src, from);
  if (!fs.existsSync(a)) {
    console.warn("missing", a);
    continue;
  }
  fs.copyFileSync(a, path.join(here, "..", to));
  n++;
  console.log("synced", to);
}
console.log(`${n} files from ${src}. Run npm run typecheck to see if anything shared changed shape.`);
