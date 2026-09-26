const STOP = new Set([
  "the", "a", "an", "of", "to", "and", "or", "in", "on", "for", "is", "are",
  "was", "were", "be", "with", "that", "this", "it", "as", "at", "by", "from",
  "your", "you", "we", "our", "can", "do", "does", "how", "what", "when",
  "where", "who", "why", "which",
]);

export type Retrievable = {
  id: string;
  content: string;
  title: string;
  sourceUrl: string | null;
  documentId: string;
  sourceId: string;
};

export type ScoredChunk = Retrievable & { score: number; raw: number };

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

export function retrieve(
  query: string,
  chunks: Retrievable[],
  topK: number,
  threshold: number,
): ScoredChunk[] {
  const qTokens = tokenize(query);
  if (!qTokens.length || !chunks.length) return [];
  const docs = chunks.map((c) => tokenize(c.content));
  const N = docs.length;
  const df = new Map<string, number>();
  for (const doc of docs) {
    for (const term of new Set(doc)) df.set(term, (df.get(term) ?? 0) + 1);
  }
  const avgdl = docs.reduce((sum, doc) => sum + doc.length, 0) / N;
  const k1 = 1.2;
  const b = 0.75;
  const scored: ScoredChunk[] = chunks.map((chunk, i) => {
    const doc = docs[i] ?? [];
    const tf = new Map<string, number>();
    for (const term of doc) tf.set(term, (tf.get(term) ?? 0) + 1);
    let raw = 0;
    for (const term of qTokens) {
      const f = tf.get(term) ?? 0;
      if (!f) continue;
      const n = df.get(term) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      const denom = f + k1 * (1 - b + b * (doc.length / Math.max(1, avgdl)));
      raw += idf * ((f * (k1 + 1)) / denom);
    }
    return { ...chunk, raw, score: 0 };
  });
  scored.sort((a, b2) => b2.raw - a.raw);
  const best = scored[0]?.raw ?? 0;
  if (best < 0.05) return [];
  const limit = Math.min(12, Math.max(1, topK));
  const floor = Math.min(0.95, Math.max(0.05, threshold));
  return scored
    .filter((row) => row.raw > 0 && row.raw / best >= floor)
    .slice(0, limit)
    .map((row) => ({ ...row, score: row.raw / best }));
}

export async function retrieveForBot(input: {
  question: string;
  chunks: Retrievable[];
  organizationId: string;
  botId: string;
  topK: number;
  threshold: number;
}): Promise<ScoredChunk[]> {
  if ((process.env.VECTOR_STORE || "bm25").trim().toLowerCase() === "chroma") {
    try {
      const { queryVectors } = await import("./vectors.server.ts");
      const hits = await queryVectors({
        organizationId: input.organizationId,
        botId: input.botId,
        question: input.question,
        topK: input.topK,
        threshold: input.threshold,
      });
      if (hits.length) {
        const byId = new Map(input.chunks.map((chunk) => [chunk.id, chunk]));
        return hits.map((hit) => {
          const chunk = byId.get(hit.id);
          return {
            id: hit.id,
            content: chunk?.content || hit.text,
            title: chunk?.title || hit.title,
            sourceUrl: chunk?.sourceUrl ?? hit.sourceUrl,
            documentId: chunk?.documentId || hit.documentId,
            sourceId: chunk?.sourceId || hit.sourceId,
            raw: hit.score,
            score: hit.score,
          };
        });
      }
    } catch (error) {
      console.error("[keel] vector retrieve failed, using BM25", error);
    }
  }
  return retrieve(input.question, input.chunks, input.topK, input.threshold);
}
