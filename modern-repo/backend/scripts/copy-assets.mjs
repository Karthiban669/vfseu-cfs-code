// Copies JSON data files under src/ to dist/ after tsc (tsc does not emit files read via fs),
// e.g. the pii-guard lexicon (DEC-024).
import { cpSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const src = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const dist = new URL("../dist/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith(".json")) cpSync(p, join(dist, relative(src, p)));
  }
}
walk(src);
