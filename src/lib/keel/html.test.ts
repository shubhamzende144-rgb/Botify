import assert from "node:assert/strict";
import test from "node:test";
import { htmlToText, isPathDisallowed, sitemapLocs } from "./html.ts";

test("htmlToText drops scripts and keeps the title", () => {
  const parsed = htmlToText(
    "<html><head><title>Hours</title><style>body{}</style></head><body><script>secret()</script><p>Open 9 to 5.</p><a href='/about'>About</a></body></html>",
  );
  assert.equal(parsed.title, "Hours");
  assert.match(parsed.text, /Open 9 to 5/);
  assert.equal(parsed.text.includes("secret"), false);
  assert.ok(parsed.links.includes("/about"));
});

test("robots.txt disallow is honored for the star agent", () => {
  const robots = "User-agent: *\nDisallow: /private\nAllow: /private/press\n";
  assert.equal(isPathDisallowed(robots, "/private/secrets"), true);
  assert.equal(isPathDisallowed(robots, "/private/press"), false);
  assert.equal(isPathDisallowed(robots, "/pricing"), false);
});

test("sitemap locs are extracted", () => {
  assert.deepEqual(sitemapLocs("<urlset><url><loc>https://ex.com/a</loc></url></urlset>"), [
    "https://ex.com/a",
  ]);
});
