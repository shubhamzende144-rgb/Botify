import { createHash } from "node:crypto";

const TOKEN = /[a-z0-9]+/g;

export function embeddingProvider(): "hashing" | "http" {
  const value = (process.env.EMBEDDING_PROVIDER || "hashing").trim().toLowerCase();
  return value === "http" ? "http" : "hashing";
}

export function embeddingDim(): number {
  const parsed = Number(process.env.EMBEDDING_DIM || "384");
  return Number.isFinite(parsed) && parsed > 8 ? Math.floor(parsed) : 384;
}

export function hashEmbedding(text: string, dim = embeddingDim()): number[] {
  const vector = new Array<number>(dim).fill(0);
  const tokens = text.toLowerCase().match(TOKEN) ?? [];
  if (!tokens.length) return vector;
  for (const token of tokens) {
    const digest = createHash("sha256").update(token).digest();
    const index = digest.readUInt32BE(0) % dim;
    const sign = digest[8]! & 1 ? 1 : -1;
    vector[index] = (vector[index] ?? 0) + sign;
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / norm);
}

export function cosine(left: number[], right: number[]): number {
  if (left.length !== right.length || !left.length) return 0;
  let sum = 0;
  for (let i = 0; i < left.length; i += 1) sum += (left[i] ?? 0) * (right[i] ?? 0);
  return sum;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (embeddingProvider() === "http") {
    const url = process.env.EMBEDDING_URL?.trim();
    const key = process.env.EMBEDDING_API_KEY?.trim();
    if (url && key) {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: process.env.EMBEDDING_MODEL || "BAAI/bge-small-en-v1.5",
          input: texts,
        }),
      });
      if (res.ok) {
        const body = (await res.json()) as { data?: { embedding: number[] }[] };
        if (Array.isArray(body.data) && body.data.length === texts.length) {
          return body.data.map((row) => row.embedding);
        }
      }
    }
  }
  return texts.map((text) => hashEmbedding(text));
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);
  return vector ?? hashEmbedding(text);
}
