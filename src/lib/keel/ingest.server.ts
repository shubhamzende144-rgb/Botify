import type { Sql } from "@/lib/db";
import { audit, db, flagOn, requireBot, settingNumber } from "./access.server";
import { chunkText } from "./chunk";
import { crawlSite } from "./crawl.server";
import { AppError } from "./errors";
import { extractUpload } from "./files.server";
import { id } from "./ids";
import type { Source } from "./types";
import { dropSourceVectors, replaceSourceVectors } from "./vectors.server";

export type IngestDoc = { title: string; url: string | null; content: string };

export async function writeDocuments(
  database: Sql,
  input: {
    organizationId: string;
    botId: string;
    sourceId: string;
    chunkSize: number;
    chunkOverlap: number;
    docs: IngestDoc[];
    notes?: string[];
  },
): Promise<Source> {
  await database`delete from documents where source_id = ${input.sourceId}`;
  let documents = 0;
  let chunks = 0;
  const indexed: {
    id: string;
    documentId: string;
    title: string;
    sourceUrl: string | null;
    text: string;
  }[] = [];
  for (const doc of input.docs) {
    const content = doc.content.replace(/\u0000/g, "").trim().slice(0, 80_000);
    if (content.length < 20) continue;
    const docId = id("doc");
    const title = doc.title.slice(0, 180);
    await database`
      insert into documents (id, organization_id, bot_id, source_id, title, source_url, content)
      values (
        ${docId}, ${input.organizationId}, ${input.botId}, ${input.sourceId},
        ${title}, ${doc.url}, ${content}
      )
    `;
    documents += 1;
    for (const chunk of chunkText(content, input.chunkSize, input.chunkOverlap)) {
      const chunkId = id("chk");
      await database`
        insert into chunks (
          id, organization_id, bot_id, source_id, document_id, chunk_index, content, source_url, title
        ) values (
          ${chunkId}, ${input.organizationId}, ${input.botId}, ${input.sourceId}, ${docId},
          ${chunk.index}, ${chunk.content}, ${doc.url}, ${title}
        )
      `;
      indexed.push({
        id: chunkId,
        documentId: docId,
        title,
        sourceUrl: doc.url,
        text: chunk.content,
      });
      chunks += 1;
    }
  }
  if (documents > 0) {
    await replaceSourceVectors({
      organizationId: input.organizationId,
      botId: input.botId,
      sourceId: input.sourceId,
      chunks: indexed,
    });
  } else {
    await dropSourceVectors({
      organizationId: input.organizationId,
      botId: input.botId,
      sourceId: input.sourceId,
    });
  }
  const note = input.notes?.filter(Boolean).slice(0, 6).join(" · ") || null;
  const status = documents > 0 ? "ready" : "error";
  const error = documents > 0 ? note : note || "No readable content was found";
  await database`
    update data_sources
    set status = ${status},
        error = ${documents > 0 ? note : error},
        document_count = ${documents},
        chunk_count = ${chunks},
        updated_at = now()
    where id = ${input.sourceId}
  `;
  return readSource(database, input.sourceId);
}

async function readSource(database: Sql, sourceId: string): Promise<Source> {
  const rows = await database<{
    id: string;
    bot_id: string;
    kind: string;
    name: string;
    status: string;
    error: string | null;
    document_count: number;
    chunk_count: number;
    updated_at: string;
  }>`
    select id, bot_id, kind, name, status, error, document_count, chunk_count, updated_at::text as updated_at
    from data_sources where id = ${sourceId}
  `;
  const row = rows[0];
  if (!row) throw new AppError("Source not found", 404);
  return {
    id: row.id,
    botId: row.bot_id,
    kind: row.kind,
    name: row.name,
    status: row.status,
    error: row.error,
    documentCount: Number(row.document_count),
    chunkCount: Number(row.chunk_count),
    updatedAt: row.updated_at,
  };
}

export async function listSources(userId: string, botId: string): Promise<Source[]> {
  await requireBot(userId, botId, false);
  const database = await db();
  const rows = await database<{
    id: string;
    bot_id: string;
    kind: string;
    name: string;
    status: string;
    error: string | null;
    document_count: number;
    chunk_count: number;
    updated_at: string;
  }>`
    select id, bot_id, kind, name, status, error, document_count, chunk_count, updated_at::text as updated_at
    from data_sources
    where bot_id = ${botId}
    order by created_at desc
  `;
  return rows.map((row) => ({
    id: row.id,
    botId: row.bot_id,
    kind: row.kind,
    name: row.name,
    status: row.status,
    error: row.error,
    documentCount: Number(row.document_count),
    chunkCount: Number(row.chunk_count),
    updatedAt: row.updated_at,
  }));
}

async function createSource(
  userId: string,
  botId: string,
  kind: string,
  name: string,
  config: Record<string, unknown>,
) {
  const bot = await requireBot(userId, botId, true);
  const database = await db();
  const sourceId = id("src");
  await database`
    insert into data_sources (id, organization_id, bot_id, kind, name, status, config)
    values (
      ${sourceId}, ${bot.organizationId}, ${bot.id}, ${kind}, ${name}, 'indexing',
      ${JSON.stringify(config)}
    )
  `;
  return { bot, database, sourceId };
}

export async function addTextSource(userId: string, botId: string, name: string, text: string) {
  const { bot, database, sourceId } = await createSource(userId, botId, "text", name, {});
  const source = await writeDocuments(database, {
    organizationId: bot.organizationId,
    botId: bot.id,
    sourceId,
    chunkSize: bot.chunkSize,
    chunkOverlap: bot.chunkOverlap,
    docs: [{ title: name, url: null, content: text }],
  });
  await audit(database, {
    organizationId: bot.organizationId,
    actorId: userId,
    action: "source.add",
    target: sourceId,
    detail: name,
  });
  return source;
}

export async function addFileSource(
  userId: string,
  botId: string,
  filename: string,
  mime: string,
  base64: string,
) {
  const text = await extractUpload(filename, mime, base64);
  const { bot, database, sourceId } = await createSource(userId, botId, "file", filename, {
    filename,
    mime,
  });
  const source = await writeDocuments(database, {
    organizationId: bot.organizationId,
    botId: bot.id,
    sourceId,
    chunkSize: bot.chunkSize,
    chunkOverlap: bot.chunkOverlap,
    docs: [{ title: filename, url: null, content: text }],
  });
  await audit(database, {
    organizationId: bot.organizationId,
    actorId: userId,
    action: "source.upload",
    target: sourceId,
    detail: filename,
  });
  return source;
}

export async function addWebsiteSource(
  userId: string,
  botId: string,
  url: string,
  depth: number,
  maxPages: number,
) {
  const bot = await requireBot(userId, botId, true);
  const database = await db();
  if (!(await flagOn(database, "website_crawl"))) {
    throw new AppError("Website crawling is turned off", 403);
  }
  const cap = await settingNumber(database, "max_crawl_pages", 12);
  const sourceId = id("src");
  await database`
    insert into data_sources (id, organization_id, bot_id, kind, name, status, config)
    values (
      ${sourceId}, ${bot.organizationId}, ${bot.id}, 'website', ${url}, 'indexing',
      ${JSON.stringify({ url, depth, maxPages })}
    )
  `;
  try {
    const crawled = await crawlSite(url, depth, Math.min(maxPages, cap));
    const source = await writeDocuments(database, {
      organizationId: bot.organizationId,
      botId: bot.id,
      sourceId,
      chunkSize: bot.chunkSize,
      chunkOverlap: bot.chunkOverlap,
      docs: crawled.pages.map((page) => ({
        title: page.title,
        url: page.url,
        content: page.text,
      })),
      notes: crawled.notes,
    });
    await audit(database, {
      organizationId: bot.organizationId,
      actorId: userId,
      action: "source.crawl",
      target: sourceId,
      detail: url,
    });
    return source;
  } catch (error) {
    const message = error instanceof AppError ? error.message : "Crawl failed";
    await database`
      update data_sources
      set status = 'error', error = ${message}, updated_at = now()
      where id = ${sourceId}
    `;
    if (error instanceof AppError) throw error;
    console.error("[keel] crawl failed", error);
    throw new AppError("Crawl failed");
  }
}

export async function deleteSource(userId: string, sourceId: string) {
  const database = await db();
  const rows = await database<{ id: string; bot_id: string; organization_id: string; name: string }>`
    select id, bot_id, organization_id, name from data_sources where id = ${sourceId}
  `;
  const source = rows[0];
  if (!source) throw new AppError("Source not found", 404);
  await requireBot(userId, source.bot_id, true);
  await database`delete from data_sources where id = ${source.id}`;
  await dropSourceVectors({
    organizationId: source.organization_id,
    botId: source.bot_id,
    sourceId: source.id,
  });
  await audit(database, {
    organizationId: source.organization_id,
    actorId: userId,
    action: "source.delete",
    target: source.id,
    detail: source.name,
  });
}

export async function reindexSource(userId: string, sourceId: string) {
  const database = await db();
  const rows = await database<{
    id: string;
    bot_id: string;
    kind: string;
    name: string;
    config: string;
  }>`
    select id, bot_id, kind, name, config from data_sources where id = ${sourceId}
  `;
  const source = rows[0];
  if (!source) throw new AppError("Source not found", 404);
  const bot = await requireBot(userId, source.bot_id, true);
  if (source.kind !== "website") {
    throw new AppError("Only website sources can be crawled again. Re-upload files to replace them.");
  }
  const config = JSON.parse(source.config || "{}") as { url?: string; depth?: number; maxPages?: number };
  if (!config.url) throw new AppError("This source has no URL");
  await database`
    update data_sources set status = 'indexing', error = null, updated_at = now() where id = ${source.id}
  `;
  const cap = await settingNumber(database, "max_crawl_pages", 12);
  const crawled = await crawlSite(config.url, config.depth ?? 1, Math.min(config.maxPages ?? 6, cap));
  return writeDocuments(database, {
    organizationId: bot.organizationId,
    botId: bot.id,
    sourceId: source.id,
    chunkSize: bot.chunkSize,
    chunkOverlap: bot.chunkOverlap,
    docs: crawled.pages.map((page) => ({ title: page.title, url: page.url, content: page.text })),
    notes: crawled.notes,
  });
}

export async function replaceCatalog(
  database: Sql,
  input: {
    organizationId: string;
    botId: string;
    name: string;
    integrationId: string;
    chunkSize: number;
    chunkOverlap: number;
    docs: IngestDoc[];
  },
) {
  const existing = await database<{ id: string }>`
    select id from data_sources
    where bot_id = ${input.botId} and kind = 'catalog' and config like ${`%${input.integrationId}%`}
    limit 1
  `;
  let sourceId = existing[0]?.id;
  if (!sourceId) {
    sourceId = id("src");
    await database`
      insert into data_sources (id, organization_id, bot_id, kind, name, status, config)
      values (
        ${sourceId}, ${input.organizationId}, ${input.botId}, 'catalog', ${input.name}, 'indexing',
        ${JSON.stringify({ integrationId: input.integrationId })}
      )
    `;
  } else {
    await database`
      update data_sources set name = ${input.name}, status = 'indexing', updated_at = now()
      where id = ${sourceId}
    `;
  }
  return writeDocuments(database, {
    organizationId: input.organizationId,
    botId: input.botId,
    sourceId,
    chunkSize: input.chunkSize,
    chunkOverlap: input.chunkOverlap,
    docs: input.docs,
  });
}
