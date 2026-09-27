import assert from "node:assert/strict";
import test from "node:test";
import { sitemapResponse } from "./sitemap.ts";

test("sitemap serves a successful, well-formed XML document with public URLs only", async () => {
  const response = sitemapResponse();
  const xml = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^application\/xml/);
  assert.match(
    xml,
    /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n  <url><loc>https:\/\/botify-x03q\.onrender\.com\/docs<\/loc><\/url>\n<\/urlset>\n$/,
  );
  assert.doesNotMatch(xml, /\/(?:login|app|api|health|c)\b/);
});
