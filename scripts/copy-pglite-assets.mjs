import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const destDir = ".vercel/output/functions/__server.func/_libs";
const srcDir = "node_modules/@electric-sql/pglite/dist";
const files = ["pglite.data", "pglite.wasm", "initdb.wasm"];

if (!existsSync(destDir)) {
  console.log("[pglite] server bundle not present, skipping asset copy");
  process.exit(0);
}

for (const file of files) {
  const from = join(srcDir, file);
  if (!existsSync(from)) {
    console.error(`[pglite] missing ${from}`);
    process.exit(1);
  }
  copyFileSync(from, join(destDir, file));
}
console.log("[pglite] copied runtime assets into the server bundle");
