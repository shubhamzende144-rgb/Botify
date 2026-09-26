import assert from "node:assert/strict";
import test from "node:test";
import { cosine, embeddingProvider, hashEmbedding } from "./embeddings.server.ts";

test("hashing is the default embedding provider", () => {
  delete process.env.EMBEDDING_PROVIDER;
  assert.equal(embeddingProvider(), "hashing");
});

test("hash embeddings are deterministic and similar for shared terms", () => {
  const left = hashEmbedding("Standard shipping takes three business days");
  const right = hashEmbedding("How long does shipping take in business days");
  const other = hashEmbedding("quantum lattice embroidery");
  assert.equal(left.length, 384);
  assert.deepEqual(hashEmbedding("Standard shipping takes three business days"), left);
  assert.ok(cosine(left, right) > cosine(left, other));
});
