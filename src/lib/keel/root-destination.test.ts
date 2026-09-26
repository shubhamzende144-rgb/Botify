import assert from "node:assert/strict";
import test from "node:test";
import { rootDestination } from "./root-destination.ts";

test("signed-out visitors go to login", () => {
  assert.equal(rootDestination({ authConfigured: true, signedIn: false }), "/login");
});

test("signed-in visitors go to the dashboard", () => {
  assert.equal(rootDestination({ authConfigured: true, signedIn: true }), "/app");
});

test("auth-off preview goes to the dashboard", () => {
  assert.equal(rootDestination({ authConfigured: false, signedIn: false }), "/app");
});
