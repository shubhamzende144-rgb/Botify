import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { dropSourceVectors, queryVectors, replaceSourceVectors } from "./vectors.server.ts";

test("chroma store isolates bots and drops a source", async () => {
  const previousStore = process.env.VECTOR_STORE;
  const previousDir = process.env.CHROMA_PERSIST_DIRECTORY;
  const previousHost = process.env.CHROMA_HOST;
  process.env.VECTOR_STORE = "chroma";
  process.env.CHROMA_PERSIST_DIRECTORY = await mkdtemp(join(tmpdir(), "botify-chroma-"));
  delete process.env.CHROMA_HOST;
  try {
    await replaceSourceVectors({
      organizationId: "org_a",
      botId: "bot_a",
      sourceId: "src_ship",
      chunks: [
        {
          id: "chk_1",
          documentId: "doc_1",
          title: "Shipping",
          sourceUrl: "https://example.com/shipping",
          text: "Standard shipping takes three business days inside the country.",
        },
      ],
    });
    await replaceSourceVectors({
      organizationId: "org_b",
      botId: "bot_b",
      sourceId: "src_other",
      chunks: [
        {
          id: "chk_2",
          documentId: "doc_2",
          title: "Returns",
          sourceUrl: null,
          text: "Items can be returned within thirty days if unused.",
        },
      ],
    });
    const hits = await queryVectors({
      organizationId: "org_a",
      botId: "bot_a",
      question: "How long does shipping take?",
      topK: 3,
      threshold: 0.05,
    });
    assert.equal(hits[0]?.id, "chk_1");
    const other = await queryVectors({
      organizationId: "org_b",
      botId: "bot_b",
      question: "How long does shipping take?",
      topK: 3,
      threshold: 0.05,
    });
    assert.ok(other.every((hit) => hit.botId === "bot_b" && hit.organizationId === "org_b"));
    await dropSourceVectors({ organizationId: "org_a", botId: "bot_a", sourceId: "src_ship" });
    const empty = await queryVectors({
      organizationId: "org_a",
      botId: "bot_a",
      question: "How long does shipping take?",
      topK: 3,
      threshold: 0.05,
    });
    assert.equal(empty.length, 0);
  } finally {
    if (previousStore === undefined) delete process.env.VECTOR_STORE;
    else process.env.VECTOR_STORE = previousStore;
    if (previousDir === undefined) delete process.env.CHROMA_PERSIST_DIRECTORY;
    else process.env.CHROMA_PERSIST_DIRECTORY = previousDir;
    if (previousHost === undefined) delete process.env.CHROMA_HOST;
    else process.env.CHROMA_HOST = previousHost;
  }
});

test("vector helpers no-op while BM25 is the store", async () => {
  delete process.env.VECTOR_STORE;
  await replaceSourceVectors({
    organizationId: "org_a",
    botId: "bot_a",
    sourceId: "src_ship",
    chunks: [
      {
        id: "chk_1",
        documentId: "doc_1",
        title: "Shipping",
        sourceUrl: null,
        text: "Standard shipping takes three business days.",
      },
    ],
  });
  const hits = await queryVectors({
    organizationId: "org_a",
    botId: "bot_a",
    question: "shipping",
    topK: 3,
    threshold: 0,
  });
  assert.equal(hits.length, 0);
});
