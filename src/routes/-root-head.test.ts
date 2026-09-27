import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("root document head contains the Google Search Console verification tag", () => {
  const source = readFileSync(new URL("./__root.tsx", import.meta.url), "utf8");
  assert.match(
    source,
    /name: "google-site-verification", content: "psQVmOJqn8Q8S69LzFoG7M5FloM0IKpge3FW_wGxn40"/,
  );
});
