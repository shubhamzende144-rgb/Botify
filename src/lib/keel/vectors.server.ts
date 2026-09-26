import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { cosine, embedQuery, embedTexts } from "./embeddings.server.ts";

export type VectorChunk = {
  id: string;
  documentId: string;
  title: string;
  sourceUrl: string | null;
  text: string;
};

type VectorRecord = VectorChunk & {
  organizationId: string;
  botId: string;
  sourceId: string;
  embedding: number[];
};

export function vectorStoreEnabled(): boolean {
  return (process.env.VECTOR_STORE || "bm25").trim().toLowerCase() === "chroma";
}

function persistPath(botId: string): string {
  const root = process.env.CHROMA_PERSIST_DIRECTORY || ".chroma";
  const safe = botId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return join(root, `bot_${safe}.json`);
}

function collectionName(botId: string): string {
  return `bot_${botId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 60)}`;
}

function chromaHost(): string | undefined {
  const host = process.env.CHROMA_HOST?.trim();
  return host ? host.replace(/\/$/, "") : undefined;
}

async function readLocal(botId: string): Promise<VectorRecord[]> {
  try {
    const parsed = JSON.parse(await readFile(persistPath(botId), "utf8")) as VectorRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocal(botId: string, rows: VectorRecord[]): Promise<void> {
  const path = persistPath(botId);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(rows), "utf8");
}

export async function replaceSourceVectors(input: {
  organizationId: string;
  botId: string;
  sourceId: string;
  chunks: VectorChunk[];
}): Promise<void> {
  if (!vectorStoreEnabled()) return;
  try {
    await dropSourceVectors(input);
    if (!input.chunks.length) return;
    const embeddings = await embedTexts(input.chunks.map((chunk) => chunk.text));
    const records: VectorRecord[] = input.chunks.map((chunk, index) => ({
      ...chunk,
      organizationId: input.organizationId,
      botId: input.botId,
      sourceId: input.sourceId,
      embedding: embeddings[index] ?? [],
    }));
    const host = chromaHost();
    if (host) {
      await chromaUpsert(host, records);
      return;
    }
    const existing = await readLocal(input.botId);
    await writeLocal(input.botId, existing.concat(records));
  } catch (error) {
    console.error("[keel] vector index failed", error);
  }
}

export async function dropSourceVectors(input: {
  organizationId: string;
  botId: string;
  sourceId: string;
}): Promise<void> {
  if (!vectorStoreEnabled()) return;
  try {
    const host = chromaHost();
    if (host) {
      await chromaDelete(host, input);
      return;
    }
    const existing = await readLocal(input.botId);
    await writeLocal(
      input.botId,
      existing.filter(
        (row) =>
          !(
            row.sourceId === input.sourceId &&
            row.organizationId === input.organizationId &&
            row.botId === input.botId
          ),
      ),
    );
  } catch (error) {
    console.error("[keel] vector delete failed", error);
  }
}

export async function queryVectors(input: {
  organizationId: string;
  botId: string;
  question: string;
  topK: number;
  threshold: number;
}): Promise<Array<VectorRecord & { score: number }>> {
  if (!vectorStoreEnabled()) return [];
  const query = await embedQuery(input.question);
  const host = chromaHost();
  const rows = host ? await chromaQuery(host, input, query) : await readLocal(input.botId);
  return rows
    .filter((row) => row.organizationId === input.organizationId && row.botId === input.botId)
    .map((row) => ({
      ...row,
      score: row.embedding.length === query.length ? cosine(query, row.embedding) : 0,
    }))
    .filter((row) => row.score >= input.threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, input.topK));
}

async function chromaUpsert(host: string, records: VectorRecord[]): Promise<void> {
  const name = collectionName(records[0]?.botId || "bot");
  await fetch(`${host}/api/v1/collections`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, metadata: { hnsw_space: "cosine" } }),
  }).catch(() => undefined);
  const res = await fetch(`${host}/api/v1/collections/${name}/upsert`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ids: records.map((row) => row.id),
      embeddings: records.map((row) => row.embedding),
      documents: records.map((row) => row.text),
      metadatas: records.map((row) => ({
        organization_id: row.organizationId,
        bot_id: row.botId,
        source_id: row.sourceId,
        document_id: row.documentId,
        title: row.title,
        source_url: row.sourceUrl ?? "",
      })),
    }),
  });
  if (!res.ok) throw new Error(`chroma upsert failed ${res.status}`);
}

async function chromaDelete(
  host: string,
  input: { organizationId: string; botId: string; sourceId: string },
): Promise<void> {
  const name = collectionName(input.botId);
  const res = await fetch(`${host}/api/v1/collections/${name}/delete`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      where: { $and: [{ source_id: input.sourceId }, { organization_id: input.organizationId }] },
    }),
  });
  if (!res.ok && res.status !== 404) throw new Error(`chroma delete failed ${res.status}`);
}

async function chromaQuery(
  host: string,
  input: { organizationId: string; botId: string; topK: number },
  query: number[],
): Promise<VectorRecord[]> {
  const name = collectionName(input.botId);
  const res = await fetch(`${host}/api/v1/collections/${name}/query`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query_embeddings: [query],
      n_results: Math.max(1, input.topK),
      where: { $and: [{ organization_id: input.organizationId }, { bot_id: input.botId }] },
      include: ["documents", "metadatas", "distances", "embeddings"],
    }),
  });
  if (!res.ok) return [];
  const body = (await res.json()) as {
    ids?: string[][];
    documents?: string[][];
    metadatas?: Record<string, string>[][];
    embeddings?: number[][][];
  };
  const ids = body.ids?.[0] ?? [];
  const docs = body.documents?.[0] ?? [];
  const metas = body.metadatas?.[0] ?? [];
  const embeddings = body.embeddings?.[0] ?? [];
  return ids.map((id, index) => {
    const meta = metas[index] ?? {};
    return {
      id,
      organizationId: meta.organization_id || input.organizationId,
      botId: meta.bot_id || input.botId,
      sourceId: meta.source_id || "",
      documentId: meta.document_id || "",
      title: meta.title || "",
      sourceUrl: meta.source_url || null,
      text: docs[index] || "",
      embedding: embeddings[index] ?? [],
    };
  });
}
