import assert from "node:assert/strict";
import test from "node:test";
import { nitroPreset } from "./nitro-preset.mjs";

test("vercel stays the default nitro preset", () => {
  assert.equal(nitroPreset({}), "vercel");
  assert.equal(nitroPreset({ NITRO_PRESET: "" }), "vercel");
  assert.equal(nitroPreset({ NITRO_PRESET: "unknown" }), "vercel");
});

test("render and node-server presets are explicit", () => {
  assert.equal(nitroPreset({ NITRO_PRESET: "render-com" }), "render-com");
  assert.equal(nitroPreset({ NITRO_PRESET: "node-server" }), "node-server");
});
