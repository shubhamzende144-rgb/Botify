import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const destDirs = [
  ".vercel/output/functions/__server.func/_libs",
  ".output/server/_libs",
];
const srcDir = "node_modules/@electric-sql/pglite/dist";
const files = ["pglite.data", "pglite.wasm", "initdb.wasm"];
const present = destDirs.filter((dir) => existsSync(dir));

if (present.length === 0) {
  console.log("[pglite] server bundle not present, skipping asset copy");
  process.exit(0);
}

for (const file of files) {
  const from = join(srcDir, file);
  if (!existsSync(from)) {
    console.error(`[pglite] missing ${from}`);
    process.exit(1);
  }
  for (const destDir of present) {
    copyFileSync(from, join(destDir, file));
  }
}
console.log(`[pglite] copied runtime assets into ${present.join(", ")}`);
