import assert from "node:assert/strict";
import test from "node:test";
import { classifyIntent, directIntentReply, unrelatedFallback } from "./intent.ts";

test("greetings and casual messages bypass knowledge retrieval", () => {
  assert.equal(classifyIntent("Hello"), "greeting");
  assert.equal(classifyIntent("Hi!"), "greeting");
  assert.equal(classifyIntent("How are you?"), "casual");
  assert.match(directIntentReply("greeting", "Portfolio") ?? "", /Portfolio/);
  assert.match(directIntentReply("casual", "Portfolio") ?? "", /help/i);
});

test("product requests and knowledge questions remain routed distinctly", () => {
  assert.equal(classifyIntent("Recommend a blue shirt under $50"), "product");
  assert.equal(classifyIntent("Which projects use TypeScript?"), "knowledge");
  assert.doesNotMatch(unrelatedFallback, /price|inventory|https?:/i);
});
