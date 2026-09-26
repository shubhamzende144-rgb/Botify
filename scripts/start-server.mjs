#!/usr/bin/env node
/**
 * Start the Nitro Node server produced by `npm run build:render`.
 * Listens on 0.0.0.0 and Render's PORT (Nitro reads PORT; default 3000).
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const entry = join(root, ".output", "server", "index.mjs");

if (!existsSync(entry)) {
  console.error(
    "[start] Missing .output/server/index.mjs. Build with: npm run build:render",
  );
  process.exit(1);
}

const host = "0.0.0.0";
const child = spawn(process.execPath, [entry], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, HOST: host, NITRO_HOST: host },
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => child.kill(signal));
}

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
