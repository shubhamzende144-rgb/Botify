import assert from "node:assert/strict";
import test from "node:test";
import { retrieve, retrieveForBot, type Retrievable } from "./retrieve.ts";

const chunks: Retrievable[] = [
  {
    id: "1",
    title: "Shipping",
    sourceUrl: "https://example.com/shipping",
    documentId: "d1",
    sourceId: "s1",
    content: "Standard shipping takes three business days inside the country. Express shipping arrives the next business day.",
  },
  {
    id: "2",
    title: "Returns",
    sourceUrl: null,
    documentId: "d2",
    sourceId: "s1",
    content: "Items can be returned within thirty days if they are unused and in the original packaging.",
  },
];

test("retrieve ranks the passage that matches the question", () => {
  const hits = retrieve("How long does shipping take?", chunks, 3, 0.3);
  assert.equal(hits[0]?.id, "1");
  assert.ok((hits[0]?.score ?? 0) > 0);
});

test("retrieve stays empty when nothing matches", () => {
  const hits = retrieve("quantum lattice embroidery", chunks, 3, 0.3);
  assert.equal(hits.length, 0);
});

test("retrieveForBot keeps BM25 when chroma is off", async () => {
  delete process.env.VECTOR_STORE;
  const hits = await retrieveForBot({
    question: "How long does shipping take?",
    chunks,
    organizationId: "org",
    botId: "bot",
    topK: 3,
    threshold: 0.3,
  });
  assert.equal(hits[0]?.id, "1");
});
