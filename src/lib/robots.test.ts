import assert from "node:assert/strict";
import test from "node:test";
import { robotsResponse } from "./robots.ts";

test("robots allows public crawling, blocks private areas, and advertises the sitemap", async () => {
  const response = robotsResponse();
  const text = await response.text();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.match(text, /^User-agent: \*\nAllow: \/\n/m);
  assert.match(text, /^Disallow: \/app\/$/m);
  assert.match(text, /^Disallow: \/api\/$/m);
  assert.match(text, /^Disallow: \/login$/m);
  assert.match(text, /^Sitemap: https:\/\/botify-x03q\.onrender\.com\/sitemap\.xml$/m);
});
