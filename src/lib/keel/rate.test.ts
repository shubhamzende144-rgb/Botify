import assert from "node:assert/strict";
import test from "node:test";
import { takeToken } from "./rate.server.ts";

test("chat rate limit rejects once the window is full", () => {
  const key = `widget-test-${Date.now()}`;
  assert.equal(takeToken(key, 2, 60_000), true);
  assert.equal(takeToken(key, 2, 60_000), true);
  assert.equal(takeToken(key, 2, 60_000), false);
});
