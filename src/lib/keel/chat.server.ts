import { createHash } from "node:crypto";
import { getRequest } from "@tanstack/react-start/server";
import { audit, db, flagOn, messagesThisMonth, requireBot, settingNumber, widgetLook } from "./access.server";
import { AppError } from "./errors";
import { id } from "./ids";
import { classifyIntent, directIntentReply, unrelatedFallback } from "./intent";
import { searchCatalog } from "./catalog.server";
import { generateAnswer } from "./llm.server";
import { buildMessages, estimateTokens, looksUnanswered, sanitizeUserText, toPlainAnswer } from "./prompt";
import { takeToken } from "./rate.server";
import { retrieveForBot, type Retrievable } from "./retrieve";
import type { Bot, ChatTurn, Citation, ConversationMessage, ConversationSummary, Lead } from "./types";
import { hostAllowed } from "./widget";

function snippet(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 180 ? `${clean.slice(0, 177)}…` : clean;
}

async function loadBotByPublicId(publicBotId: string): Promise<Bot | null> {
  const database = await db();
  const rows = await database<{
    id: string;
    organization_id: string;
    public_id: string;
    name: string;
    language: string;
    greeting: string;
    instructions: string;
    status: string;
    accent: string;
    chunk_size: number;
    chunk_overlap: number;
    top_k: number;
    similarity_threshold: number | string;
    allow_all_origins: boolean;
    created_at: string;
  }>`
    select id, organization_id, public_id, name, language, greeting, instructions, status,
           accent, chunk_size, chunk_overlap, top_k, similarity_threshold, allow_all_origins,
           created_at::text as created_at
    from bots where public_id = ${publicBotId} or id = ${publicBotId}
  `;
  const row = rows[0];
  if (!row) return null;
  const domains = await database<{ domain: string }>`
    select domain from bot_domains where bot_id = ${row.id}
  `;
  return {
    id: row.id,
    organizationId: row.organization_id,
    publicId: row.public_id,
    name: row.name,
    language: row.language,
    greeting: row.greeting,
    instructions: row.instructions,
    status: row.status === "paused" ? "paused" : "active",
    accent: row.accent,
    chunkSize: Number(row.chunk_size),
    chunkOverlap: Number(row.chunk_overlap),
    topK: Number(row.top_k),
    similarityThreshold: Number(row.similarity_threshold),
    allowAllOrigins: Boolean(row.allow_all_origins),
    widget: await widgetLook(database, row.id),
    domains: domains.map((d) => d.domain),
    role: "member",
    createdAt: row.created_at,
  };
}

export async function publicBotConfig(publicBotId: string, origin: string | null, appHost: string) {
  const bot = await loadBotByPublicId(publicBotId);
  if (!bot) return null;
  if (!originAllowed(bot, origin, appHost)) {
    throw new AppError("This site is not allowed to use the bot", 403);
  }
  return {
    name: bot.name,
    greeting: bot.greeting,
    accent: bot.accent,
    status: bot.status,
    welcome: bot.widget.welcome,
    logoUrl: bot.widget.logoUrl,
    position: bot.widget.position,
    theme: bot.widget.theme,
    icon: bot.widget.icon,
    width: bot.widget.width,
    height: bot.widget.height,
  };
}

export function originAllowed(bot: Bot, origin: string | null, appHost: string): boolean {
  if (!origin || origin === "null") {
    return hostAllowed({
      allowAll: bot.allowAllOrigins,
      domains: bot.domains,
      originHost: null,
      appHost,
    });
  }
  let host = "";
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  return hostAllowed({
    allowAll: bot.allowAllOrigins,
    domains: bot.domains,
    originHost: host,
    appHost,
  });
}

export async function answerQuestion(input: {
  bot: Bot;
  question: string;
  visitorId: string;
  conversationId?: string | null;
  channel: "playground" | "widget";
  origin: string | null;
  includeRetrieved: boolean;
  rateKey: string;
}): Promise<ChatTurn> {
  const question = sanitizeUserText(input.question, 2000);
  if (question.length < 2) throw new AppError("Enter a question");
  if (input.bot.status !== "active" && input.channel === "widget") {
    throw new AppError("This bot is paused", 403);
  }
  const database = await db();
  if (input.channel === "widget" && !(await flagOn(database, "public_widget"))) {
    throw new AppError("The widget is temporarily disabled", 503);
  }
  const limit = await settingNumber(database, "chat_rate_per_minute", 20);
  if (!takeToken(input.rateKey, limit, 60_000)) {
    throw new AppError("Too many messages. Wait a moment and try again.", 429);
  }
  const orgRows = await database<{ monthly_message_limit: number }>`
    select monthly_message_limit from organizations where id = ${input.bot.organizationId}
  `;
  const monthly = Number(orgRows[0]?.monthly_message_limit ?? 0);
  const used = await messagesThisMonth(database, input.bot.organizationId);
  if (used >= monthly) throw new AppError("This workspace has reached its monthly message limit", 429);

  let excludeIds: string[] = [];
  let conversationId = input.conversationId ?? null;
  if (conversationId && !/^[a-z][a-z0-9_]{4,80}$/.test(conversationId)) conversationId = null;

  if (conversationId && (question.toLowerCase().includes("more") || question.toLowerCase().includes("next") || question.toLowerCase().includes("else"))) {
    const prevRetrieved = await database<{ retrieved: string }>`
      select retrieved from messages 
      where conversation_id = ${conversationId} and role = 'assistant' 
      order by created_at desc limit 10
    `;
    for (const r of prevRetrieved) {
      try {
        const parsed = JSON.parse(r.retrieved) as {score?: number, snippet?: string}[];
        if (Array.isArray(parsed)) {
          parsed.forEach(item => {
            if (item.score === 999 && item.snippet) {
              excludeIds.push(item.snippet);
            }
          });
        }
      } catch {}
    }
  }

  const intent = classifyIntent(question);
  const directReply = directIntentReply(intent, input.bot.name);
  const products = directReply ? [] : await searchCatalog(input.bot.organizationId, input.bot.id, question, 4, excludeIds);

  const rows = directReply ? [] : await database<{
    id: string;
    content: string;
    title: string;
    source_url: string | null;
    document_id: string;
    source_id: string;
  }>`
    select id, content, title, source_url, document_id, source_id
    from chunks
    where bot_id = ${input.bot.id} and organization_id = ${input.bot.organizationId}
    limit 500
  `;
  const corpus: Retrievable[] = rows.map((row) => ({
    id: row.id,
    content: row.content,
    title: row.title,
    sourceUrl: row.source_url,
    documentId: row.document_id,
    sourceId: row.source_id,
  }));
  const hits = directReply ? [] : await retrieveForBot({
    question,
    chunks: corpus,
    organizationId: input.bot.organizationId,
    botId: input.bot.id,
    topK: input.bot.topK,
    threshold: input.bot.similarityThreshold,
  });
  let answer: string;
  let unanswered: boolean;
  if (directReply) {
    answer = directReply;
    unanswered = false;
  } else {
    const productChunks = products.map((p) => ({
      title: p.name,
      url: p.productUrl,
      content: `Product: ${p.name}\nPrice: ${p.price ? `${p.price} ${p.currency || ""}` : "N/A"}\nAvailability: ${p.availability}\nDescription: ${p.description}`,
    }));
    const combinedChunks = [
      ...productChunks,
      ...hits.map((hit) => ({
        title: hit.title || "Source",
        url: hit.sourceUrl,
        content: hit.content,
      })),
    ];
    if (combinedChunks.length > 0) {
      const prompt = buildMessages({
        botName: input.bot.name,
        language: input.bot.language,
        instructions: input.bot.instructions,
        question,
        chunks: combinedChunks,
      });
      const generated = await generateAnswer(prompt.system, prompt.user);
      if (generated.ok) {
        answer = toPlainAnswer(generated.text);
        unanswered = looksUnanswered(answer);
      } else if (products.length > 0) {
        answer = "Here are matching products from our catalog:";
        unanswered = false;
      } else if (generated.missingKey) {
        answer = "Answer generation is not available right now. Please try again later.";
        unanswered = true;
      } else {
        answer = "I could not generate an answer just now. Please try again.";
        unanswered = true;
      }
    } else {
      answer = intent === "product"
        ? "I could not find a matching product in this catalog. Try sharing a category, budget, size, or color."
        : unrelatedFallback;
      unanswered = true;
    }
  }

  const citations: Citation[] = unanswered
    ? []
    : hits.map((hit) => ({
        title: hit.title || "Source",
        url: hit.sourceUrl,
        snippet: snippet(hit.content),
      }));

  if (conversationId && !/^[a-z][a-z0-9_]{4,80}$/.test(conversationId)) conversationId = null;
  if (conversationId) {
    const owned = await database<{ id: string }>`
      select id from conversations
      where id = ${conversationId}
        and bot_id = ${input.bot.id}
        and visitor_id = ${input.visitorId}
        and organization_id = ${input.bot.organizationId}
    `;
    if (!owned[0]) conversationId = null;
  }
  if (!conversationId) {
    conversationId = id("con");
    await database`
      insert into conversations (id, organization_id, bot_id, visitor_id, channel, origin)
      values (
        ${conversationId}, ${input.bot.organizationId}, ${input.bot.id}, ${input.visitorId},
        ${input.channel}, ${input.origin}
      )
    `;
  } else {
    await database`update conversations set updated_at = now() where id = ${conversationId}`;
  }

  const tokens = estimateTokens(question) + estimateTokens(answer);
  await database`
    insert into messages (
      id, conversation_id, organization_id, bot_id, role, content, citations, retrieved, unanswered, token_estimate
    ) values (
      ${id("msg")}, ${conversationId}, ${input.bot.organizationId}, ${input.bot.id}, 'user', ${question},
      '[]', '[]', ${unanswered}, ${estimateTokens(question)}
    )
  `;
  const messageId = id("msg");
  const retrievedForDB = input.includeRetrieved ? hits.map((hit) => ({ title: hit.title, url: hit.sourceUrl, snippet: snippet(hit.content), score: hit.score })) : [];
  if (products.length > 0) {
    products.forEach(p => {
      retrievedForDB.push({ title: p.name, url: p.productUrl, snippet: p.id, score: 999 });
    });
  }

  await database`
    insert into messages (
      id, conversation_id, organization_id, bot_id, role, content, citations, retrieved, unanswered, token_estimate
    ) values (
      ${messageId}, ${conversationId}, ${input.bot.organizationId}, ${input.bot.id}, 'assistant', ${answer},
      ${JSON.stringify(citations)},
      ${JSON.stringify(retrievedForDB)},
      ${unanswered}, ${tokens}
    )
  `;
  await database`
    insert into usage_logs (id, organization_id, bot_id, kind, units)
    values (${id("use")}, ${input.bot.organizationId}, ${input.bot.id}, 'chat', 1)
  `;

  return {
    answer,
    citations,
    retrieved: input.includeRetrieved
      ? hits.map((hit) => ({
          title: hit.title || "Source",
          url: hit.sourceUrl,
          snippet: hit.content.slice(0, 500),
          score: Number(hit.score.toFixed(3)),
        }))
      : undefined,
    conversationId,
    messageId,
    unanswered,
    ...(products.length ? { products } : {}),
  };
}

export async function playgroundChat(
  userId: string,
  botId: string,
  question: string,
  conversationId: string | null,
  includeRetrieved: boolean,
): Promise<ChatTurn> {
  const bot = await requireBot(userId, botId, false);
  return answerQuestion({
    bot,
    question,
    visitorId: `member:${userId}`,
    conversationId,
    channel: "playground",
    origin: null,
    includeRetrieved,
    rateKey: `play:${userId}`,
  });
}

export async function widgetChat(input: {
  publicBotId: string;
  question: string;
  visitorId: string;
  conversationId: string | null;
  origin: string | null;
  appHost: string;
  ip: string;
}): Promise<ChatTurn> {
  const bot = await loadBotByPublicId(input.publicBotId);
  if (!bot) throw new AppError("Bot not found", 404);
  if (!originAllowed(bot, input.origin, input.appHost)) {
    throw new AppError("This site is not allowed to use the bot", 403);
  }
  const ipKey = createHash("sha256").update(input.ip).digest("hex").slice(0, 16);
  return answerQuestion({
    bot,
    question: input.question,
    visitorId: input.visitorId,
    conversationId: input.conversationId,
    channel: "widget",
    origin: input.origin,
    includeRetrieved: false,
    rateKey: `wid:${bot.publicId}:${ipKey}`,
  });
}

const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

export async function captureLead(input: {
  publicBotId: string;
  email: string;
  note: string;
  conversationId: string | null;
  origin: string | null;
  appHost: string;
  ip: string;
}): Promise<{ id: string }> {
  const bot = await loadBotByPublicId(input.publicBotId);
  if (!bot) throw new AppError("Bot not found", 404);
  if (!originAllowed(bot, input.origin, input.appHost)) {
    throw new AppError("This site is not allowed to use the bot", 403);
  }
  if (bot.status !== "active") throw new AppError("This bot is paused", 403);
  const database = await db();
  if (!(await flagOn(database, "public_widget"))) {
    throw new AppError("The widget is temporarily disabled", 503);
  }
  const ipKey = createHash("sha256").update(input.ip).digest("hex").slice(0, 16);
  const limit = await settingNumber(database, "chat_rate_per_minute", 20);
  if (!takeToken(`lead:${bot.publicId}:${ipKey}`, Math.max(3, Math.floor(limit / 4)), 60_000)) {
    throw new AppError("Too many attempts. Wait a moment and try again.", 429);
  }
  const email = input.email.trim().toLowerCase().slice(0, 160);
  if (!EMAIL.test(email)) throw new AppError("Enter a valid email");
  const note = sanitizeUserText(input.note || "", 500);
  let conversationId: string | null = null;
  if (input.conversationId && /^[a-z][a-z0-9_]{4,80}$/.test(input.conversationId)) {
    const owned = await database<{ id: string }>`
      select id from conversations
      where id = ${input.conversationId}
        and bot_id = ${bot.id}
        and organization_id = ${bot.organizationId}
    `;
    conversationId = owned[0]?.id ?? null;
  }
  const leadId = id("led");
  await database`
    insert into leads (id, organization_id, bot_id, conversation_id, email, note)
    values (${leadId}, ${bot.organizationId}, ${bot.id}, ${conversationId}, ${email}, ${note})
  `;
  await audit(database, {
    organizationId: bot.organizationId,
    action: "lead.create",
    target: bot.id,
  });
  return { id: leadId };
}

export async function listLeads(userId: string, botId: string): Promise<Lead[]> {
  await requireBot(userId, botId, false);
  const database = await db();
  const rows = await database<{
    id: string;
    email: string;
    note: string;
    conversation_id: string | null;
    created_at: string;
  }>`
    select id, email, note, conversation_id, created_at::text as created_at
    from leads
    where bot_id = ${botId}
    order by created_at desc
    limit 100
  `;
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    note: row.note,
    conversationId: row.conversation_id,
    createdAt: row.created_at,
  }));
}

export async function recordFeedback(input: {
  publicBotId?: string;
  botId?: string;
  userId?: string;
  messageId: string;
  rating: "up" | "down";
}) {
  const database = await db();
  const rows = await database<{
    id: string;
    organization_id: string;
    bot_id: string;
    public_id: string;
  }>`
    select m.id, m.organization_id, m.bot_id, b.public_id
    from messages m
    join bots b on b.id = m.bot_id
    where m.id = ${input.messageId} and m.role = 'assistant'
  `;
  const message = rows[0];
  if (!message) throw new AppError("Message not found", 404);
  if (input.publicBotId && message.public_id !== input.publicBotId) {
    throw new AppError("Message not found", 404);
  }
  if (input.userId && input.botId) {
    await requireBot(input.userId, input.botId, false);
    if (message.bot_id !== input.botId) throw new AppError("Message not found", 404);
  }
  await database`
    insert into feedback (id, message_id, organization_id, bot_id, rating)
    values (${id("fb")}, ${message.id}, ${message.organization_id}, ${message.bot_id}, ${input.rating})
  `;
}

export async function listConversations(userId: string, botId: string): Promise<ConversationSummary[]> {
  await requireBot(userId, botId, false);
  const database = await db();
  const rows = await database<{
    id: string;
    visitor_id: string;
    channel: string;
    updated_at: string;
    origin: string | null;
    preview: string | null;
    reply_state: string | null;
  }>`
    select c.id, c.visitor_id, c.channel, c.origin, c.updated_at::text as updated_at,
      (
        select content from messages m
        where m.conversation_id = c.id
        order by m.created_at desc
        limit 1
      ) as preview,
      (
        select case when m.unanswered then 'unanswered' else 'answered' end
        from messages m
        where m.conversation_id = c.id and m.role = 'assistant'
        order by m.created_at desc
        limit 1
      ) as reply_state
    from conversations c
    where c.bot_id = ${botId}
    order by c.updated_at desc
    limit 40
  `;
  return rows.map((row) => ({
    id: row.id,
    visitorId: row.visitor_id,
    channel: row.channel,
    origin: row.origin,
    status: row.reply_state === "unanswered" || row.reply_state === "answered" ? row.reply_state : "open",
    updatedAt: row.updated_at,
    preview: snippet(row.preview ?? ""),
  }));
}

export async function getConversation(userId: string, conversationId: string): Promise<{
  id: string;
  botId: string;
  channel: string;
  origin: string | null;
  messages: ConversationMessage[];
}> {
  const database = await db();
  const conv = await database<{ id: string; bot_id: string; channel: string; origin: string | null }>`
    select id, bot_id, channel, origin from conversations where id = ${conversationId}
  `;
  const row = conv[0];
  if (!row) throw new AppError("Conversation not found", 404);
  await requireBot(userId, row.bot_id, false);
  const messages = await database<{
    id: string;
    role: string;
    content: string;
    citations: string;
    unanswered: boolean;
    created_at: string;
  }>`
    select id, role, content, citations, unanswered, created_at::text as created_at
    from messages
    where conversation_id = ${row.id}
    order by created_at asc
  `;
  return {
    id: row.id,
    botId: row.bot_id,
    channel: row.channel,
    origin: row.origin,
    messages: messages.map((message) => ({
      id: message.id,
      role: message.role === "assistant" ? "assistant" : "user",
      content: message.content,
      citations: parseCitations(message.citations),
      unanswered: Boolean(message.unanswered),
      createdAt: message.created_at,
    })),
  };
}

function dashboardHost(): string | null {
  try {
    const request = getRequest();
    return request ? new URL(request.url).host.toLowerCase() : null;
  } catch {
    return null;
  }
}

function isExternalOrigin(origin: string | null, appHost: string | null): boolean {
  if (!origin) return false;
  if (!appHost) return true;
  try {
    return new URL(origin).host.toLowerCase() !== appHost;
  } catch {
    return false;
  }
}

function parseCitations(raw: string): Citation[] {
  try {
    const parsed = JSON.parse(raw) as Citation[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.title === "string")
      .map((item) => ({
        title: item.title,
        url: typeof item.url === "string" ? item.url : null,
        snippet: typeof item.snippet === "string" ? item.snippet : "",
      }));
  } catch {
    return [];
  }
}

export async function botAnalytics(userId: string, botId: string) {
  const bot = await requireBot(userId, botId, false);
  const database = await db();
  const messages = await database<{ n: number }>`
    select count(*)::int as n from messages where bot_id = ${botId} and role = 'user'
  `;
  const conversations = await database<{ n: number }>`
    select count(*)::int as n from conversations where bot_id = ${botId}
  `;
  const unanswered = await database<{ n: number }>`
    select count(*)::int as n from messages
    where bot_id = ${botId} and role = 'assistant' and unanswered = true
  `;
  const up = await database<{ n: number }>`
    select count(*)::int as n from feedback where bot_id = ${botId} and rating = 'up'
  `;
  const down = await database<{ n: number }>`
    select count(*)::int as n from feedback where bot_id = ${botId} and rating = 'down'
  `;
  const tokens = await database<{ n: number }>`
    select coalesce(sum(token_estimate), 0)::int as n from messages where bot_id = ${botId}
  `;
  const seriesRows = await database<{ day: string; n: number }>`
    select to_char(created_at, 'YYYY-MM-DD') as day, count(*)::int as n
    from messages
    where bot_id = ${botId} and role = 'user' and created_at >= now() - interval '13 days'
    group by 1
    order by 1
  `;
  const samples = await database<{ content: string; created_at: string }>`
    select content, created_at::text as created_at
    from messages
    where bot_id = ${botId} and role = 'user' and unanswered = true
    order by created_at desc
    limit 8
  `;
  const widgetRows = await database<{ origin: string | null }>`
    select origin from conversations
    where bot_id = ${botId} and channel = 'widget'
    order by updated_at desc
  `;
  const appHost = dashboardHost();
  const external = widgetRows.filter((row) => isExternalOrigin(row.origin, appHost));
  const org = await database<{ monthly_message_limit: number }>`
    select monthly_message_limit from organizations where id = ${bot.organizationId}
  `;
  const byDay = new Map(seriesRows.map((row) => [row.day, Number(row.n)]));
  const series: { day: string; messages: number }[] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - i);
    const day = date.toISOString().slice(0, 10);
    series.push({ day, messages: byDay.get(day) ?? 0 });
  }
  return {
    messages: Number(messages[0]?.n ?? 0),
    conversations: Number(conversations[0]?.n ?? 0),
    unanswered: Number(unanswered[0]?.n ?? 0),
    feedbackUp: Number(up[0]?.n ?? 0),
    feedbackDown: Number(down[0]?.n ?? 0),
    tokens: Number(tokens[0]?.n ?? 0),
    widgetSessions: external.length,
    lastWidgetOrigin: external.find((row) => row.origin)?.origin ?? null,
    series,
    samples: samples.map((row) => ({ content: snippet(row.content), createdAt: row.created_at })),
    used: await messagesThisMonth(database, bot.organizationId),
    limit: Number(org[0]?.monthly_message_limit ?? 0),
  };
}

export async function touchAuditChat(userId: string, botId: string) {
  const bot = await requireBot(userId, botId, false);
  const database = await db();
  await audit(database, {
    organizationId: bot.organizationId,
    actorId: userId,
    action: "playground.message",
    target: bot.id,
  });
}
