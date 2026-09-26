import { audit, db, listBots, requireBot, requireOrg } from "./access.server";
import { AppError } from "./errors";
import { id, publicId } from "./ids";
import type { Bot, WidgetLook } from "./types";
import { sanitizeWidget } from "./widget";

const HEX = /^#[0-9a-fA-F]{6}$/;

export async function createBot(
  userId: string,
  orgId: string,
  input: { name: string; language: string; greeting: string; instructions: string },
): Promise<Bot> {
  await requireOrg(userId, orgId, true);
  const database = await db();
  const botId = id("bot");
  await database`
    insert into bots (
      id, organization_id, public_id, name, language, greeting, instructions, status
    ) values (
      ${botId}, ${orgId}, ${publicId()}, ${input.name}, ${input.language},
      ${input.greeting}, ${input.instructions}, 'active'
    )
  `;
  await audit(database, {
    organizationId: orgId,
    actorId: userId,
    action: "bot.create",
    target: botId,
    detail: input.name,
  });
  return requireBot(userId, botId, false);
}

export async function updateBot(
  userId: string,
  botId: string,
  input: {
    name: string;
    language: string;
    greeting: string;
    instructions: string;
    accent: string;
    chunkSize: number;
    chunkOverlap: number;
    topK: number;
    similarityThreshold: number;
    allowAllOrigins: boolean;
    status: "active" | "paused";
  },
): Promise<Bot> {
  const bot = await requireBot(userId, botId, true);
  if (!HEX.test(input.accent)) throw new AppError("Use a hex color like #ecece8");
  const database = await db();
  await database`
    update bots set
      name = ${input.name},
      language = ${input.language},
      greeting = ${input.greeting},
      instructions = ${input.instructions},
      accent = ${input.accent},
      chunk_size = ${input.chunkSize},
      chunk_overlap = ${input.chunkOverlap},
      top_k = ${input.topK},
      similarity_threshold = ${input.similarityThreshold},
      allow_all_origins = ${input.allowAllOrigins},
      status = ${input.status},
      updated_at = now()
    where id = ${bot.id}
  `;
  await audit(database, {
    organizationId: bot.organizationId,
    actorId: userId,
    action: "bot.update",
    target: bot.id,
    detail: input.status,
  });
  return requireBot(userId, bot.id, false);
}

export async function removeBot(userId: string, botId: string) {
  const bot = await requireBot(userId, botId, true);
  const database = await db();
  await database`delete from bots where id = ${bot.id}`;
  await audit(database, {
    organizationId: bot.organizationId,
    actorId: userId,
    action: "bot.delete",
    target: bot.id,
    detail: bot.name,
  });
}

export async function saveWidget(userId: string, botId: string, input: WidgetLook): Promise<Bot> {
  const bot = await requireBot(userId, botId, true);
  const look = sanitizeWidget(input);
  const database = await db();
  await database`
    insert into bot_widgets (bot_id, welcome, logo_url, position, theme, icon, width, height)
    values (
      ${bot.id}, ${look.welcome}, ${look.logoUrl}, ${look.position}, ${look.theme},
      ${look.icon}, ${look.width}, ${look.height}
    )
    on conflict (bot_id) do update set
      welcome = excluded.welcome,
      logo_url = excluded.logo_url,
      position = excluded.position,
      theme = excluded.theme,
      icon = excluded.icon,
      width = excluded.width,
      height = excluded.height
  `;
  return requireBot(userId, bot.id, false);
}

export async function setDomains(userId: string, botId: string, domains: string[]) {
  const bot = await requireBot(userId, botId, true);
  const clean = [...new Set(domains.map(normalizeDomain))].slice(0, 20);
  const database = await db();
  await database`delete from bot_domains where bot_id = ${bot.id}`;
  for (const domain of clean) {
    await database`
      insert into bot_domains (id, bot_id, domain) values (${id("dom")}, ${bot.id}, ${domain})
    `;
  }
  return requireBot(userId, bot.id, false);
}

function normalizeDomain(raw: string): string {
  const domain = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^[a-z0-9.-]{3,120}$/.test(domain) || domain.includes("..") || !domain.includes(".")) {
    throw new AppError(`Invalid domain: ${raw.slice(0, 40)}`);
  }
  return domain;
}

export { listBots };
