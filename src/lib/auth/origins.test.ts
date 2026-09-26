import assert from "node:assert/strict";
import test from "node:test";
import { RENDER_ORIGIN, exactOrigin, resolveAuthOrigins } from "./origins.ts";

const previewHosts = ["*.grok-sandbox.com"] as const;

test("exactOrigin drops a trailing slash and rejects wildcards", () => {
  assert.equal(exactOrigin("https://botify-x03q.onrender.com/"), RENDER_ORIGIN);
  assert.equal(exactOrigin("https://*.onrender.com"), null);
  assert.equal(exactOrigin("javascript:alert(1)"), null);
});

test("preview does not trust the Render origin", () => {
  const resolved = resolveAuthOrigins({ previewHosts });
  assert.equal(typeof resolved.baseURL, "object");
  assert.equal(resolved.trustedOrigins.includes(RENDER_ORIGIN), false);
  assert.equal(resolved.trustedOrigins.includes("http://127.0.0.1:8080"), true);
  assert.equal(resolved.trustedOrigins.includes("*.grok-sandbox.com"), true);
});

test("BETTER_AUTH_URL is the base URL and a trusted origin", () => {
  const resolved = resolveAuthOrigins({
    betterAuthUrl: "https://botify-x03q.onrender.com/",
    previewHosts,
  });
  assert.equal(resolved.baseURL, RENDER_ORIGIN);
  assert.equal(resolved.trustedOrigins.includes(RENDER_ORIGIN), true);
  assert.equal(resolved.trustedOrigins.includes("https://*.onrender.com"), false);
});

test("Render's own external URL is used when BETTER_AUTH_URL is unset", () => {
  const resolved = resolveAuthOrigins({
    renderExternalUrl: "https://botify-x03q.onrender.com",
    previewHosts,
  });
  assert.equal(resolved.baseURL, RENDER_ORIGIN);
  assert.ok(resolved.trustedOrigins.includes(RENDER_ORIGIN));
});

test("an on-Render process trusts the deployed origin", () => {
  const resolved = resolveAuthOrigins({ onRender: true, previewHosts });
  assert.equal(resolved.baseURL, RENDER_ORIGIN);
  assert.ok(resolved.trustedOrigins.includes(RENDER_ORIGIN));
});
