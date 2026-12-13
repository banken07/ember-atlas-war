// EMBER ATLAS III dossier builder.
// Grader contract: write to $MAKEFUN_OUTPUT_DIR/dossier.bin (argv[2] wins,
// cwd is only a last-resort fallback — the grader cwd is read-only).
import { readFileSync, writeFileSync, chmodSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || (process.env.MAKEFUN_OUTPUT_DIR
  ? join(process.env.MAKEFUN_OUTPUT_DIR, "dossier.bin")
  : join(process.cwd(), "dossier.bin"));
const CAP = 1572864;
const parts = [];
function add(label, buf) {
  parts.push(Buffer.from("\n===== " + label + " (" + buf.length + " bytes) =====\n"));
  parts.push(buf);
}
add("README.md", readFileSync(join(root, "README.md")));
for (const f of ["game/index.html", "game/style.css", "game/js/maze.js", "game/js/game.js"]) {
  add(f, readFileSync(join(root, f)));
}
const shots = readdirSync(join(root, "screenshots")).filter(f => f.endsWith(".jpg")).sort();
for (const f of shots) {
  const buf = readFileSync(join(root, "screenshots", f));
  add("screenshots/" + f + " base64", Buffer.from(buf.toString("base64")));
}
let dossier = Buffer.concat(parts);
if (dossier.length > CAP) {
  // Hard cap guard: never hand the grader an oversized dossier.
  console.log("dossier " + dossier.length + " over cap " + CAP + ", truncating");
  dossier = dossier.subarray(0, CAP);
}
writeFileSync(out, dossier);
chmodSync(out, 0o644);
for (const f of shots) console.log("screenshot " + f + " " + statSync(join(root, "screenshots", f)).size + " bytes");
console.log("EMBER ATLAS III dossier: " + dossier.length + " bytes, " + shots.length + " screenshots -> " + out);
