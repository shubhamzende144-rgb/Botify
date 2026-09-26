import assert from "node:assert/strict";
import test from "node:test";
import { assertPublicUrl, isBlockedIp } from "./ssrf.ts";

test("blocks private and metadata addresses", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.1.9", "169.254.169.254", "172.16.0.1", "::1"]) {
    assert.equal(isBlockedIp(ip), true, ip);
  }
  assert.equal(isBlockedIp("8.8.8.8"), false);
});

test("rejects localhost, credentials, and odd ports", () => {
  assert.throws(() => assertPublicUrl("http://127.0.0.1/admin"));
  assert.throws(() => assertPublicUrl("http://localhost/secret"));
  assert.throws(() => assertPublicUrl("http://user:pass@example.com/"));
  assert.throws(() => assertPublicUrl("http://example.com:8080/"));
  assert.throws(() => assertPublicUrl("file:///etc/passwd"));
  const ok = assertPublicUrl("https://example.com/docs");
  assert.equal(ok.hostname, "example.com");
});
