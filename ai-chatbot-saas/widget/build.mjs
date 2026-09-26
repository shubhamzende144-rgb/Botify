import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const css = readFileSync(new URL("./src/styles.css", import.meta.url), "utf8");
const source = readFileSync(new URL("./src/widget.iife.js", import.meta.url), "utf8");
mkdirSync(new URL("./dist/", import.meta.url), { recursive: true });
writeFileSync(new URL("./dist/widget.js", import.meta.url), source.replace("/*__CSS__*/", JSON.stringify(css)));
console.log("wrote dist/widget.js");
