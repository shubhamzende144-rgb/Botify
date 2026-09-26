import assert from "node:assert/strict";
import test from "node:test";
import { chunkText } from "./chunk.ts";

test("chunkText splits long text and keeps order", () => {
  const para = "alpha ".repeat(80).trim();
  const chunks = chunkText(`${para}\n\n${para}\n\n${para}`, 400, 40);
  assert.ok(chunks.length >= 3);
  assert.equal(chunks[0]?.index, 0);
  assert.ok((chunks[0]?.content.length ?? 0) <= 400);
});

test("chunkText returns nothing for blank input", () => {
  assert.deepEqual(chunkText("   \n\n  "), []);
});
