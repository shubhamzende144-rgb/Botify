import { createHash, randomBytes } from "node:crypto";
import { audit, db, ensureWorkspace } from "./access.server.ts";
import { AppError } from "./errors.ts";
import { id } from "./ids.ts";
import { isPlan, planLimit, type PlanId } from "./plans.ts";

async function requireAdmin(userId: string) {
  const workspace = await ensureWorkspace(userId);
  if (workspace.platformRole !== "super_admin") {
    throw new AppError("Only a platform admin can open this area", 403);
  }
  return workspace;
}

export async function adminHome(userId: string) {
  await requireAdmin(userId);
  const database = await db();
  const started = Date.now();
  await database`select 1 as ok`;
  const users = await database<{ n: number }>`select count(*)::int as n from profiles`;
  const orgs = await database<{ n: number }>`select count(*)::int as n from organizations`;
  const bots = await database<{ n: number }>`select count(*)::int as n from bots`;
  const chunks = await database<{ n: number; chars: number }>`
    select count(*)::int as n, coalesce(sum(length(content)), 0)::int as chars from chunks
  `;
  const errors = await database<{
    id: string;
    name: string;
    error: string | null;
    updated_at: string;
  }>`
    select id, name, error, updated_at::text as updated_at
    from data_sources
    where status = 'error'
    order by updated_at desc
    limit 8
  `;
  const orgRows = await database<{
    id: string;
    name: string;
    plan: string;
    monthly_message_limit: number;
    bots: number;
  }>`
    select o.id, o.name, o.plan, o.monthly_message_limit, count(b.id)::int as bots
    from organizations o
    left join bots b on b.organization_id = o.id
    group by o.id
    order by o.created_at desc
    limit 40
  `;
  const botRows = await database<{
    id: string;
    name: string;
    status: string;
    organization_name: string;
  }>`
    select b.id, b.name, b.status, o.name as organization_name
    from bots b
    join organizations o on o.id = b.organization_id
    order by b.created_at desc
    limit 40
  `;
  const flags = await database<{ key: string; enabled: boolean; description: string }>`
    select key, enabled, description from feature_flags order by key
  `;
  const settings = await database<{ key: string; value: string }>`
    select key, value from platform_settings order by key
  `;
  const people = await database<{
    user_id: string;
    display_name: string;
    platform_role: string;
    email: string | null;
  }>`
    select p.user_id, p.display_name, p.platform_role, u.email
    from profiles p
    left join "user" u on u.id = p.user_id
    order by p.created_at desc
    limit 40
  `;
  const chats = await database<{ n: number }>`
    select count(*)::int as n from usage_logs
    where kind = 'chat' and created_at >= now() - interval '30 days'
  `;
  const tokens = await database<{ n: number }>`
    select coalesce(sum(token_estimate), 0)::int as n from messages
    where created_at >= now() - interval '30 days'
  `;
  const leadCount = await database<{ n: number }>`
    select count(*)::int as n from leads
  `;
  const seriesRows = await database<{ day: string; n: number }>`
    select to_char(created_at, 'YYYY-MM-DD') as day, count(*)::int as n
    from usage_logs
    where kind = 'chat' and created_at >= now() - interval '13 days'
    group by 1
    order by 1
  `;
  const byDay = new Map(seriesRows.map((row) => [row.day, Number(row.n)]));
  const series: { day: string; chats: number }[] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - i);
    const day = date.toISOString().slice(0, 10);
    series.push({ day, chats: byDay.get(day) ?? 0 });
  }
  return {
    health: {
      ok: true,
      databaseMs: Date.now() - started,
      aiConfigured: Boolean(process.env.XAI_API_KEY),
      retrieval: "bm25",
    },
    counts: {
      users: Number(users[0]?.n ?? 0),
      organizations: Number(orgs[0]?.n ?? 0),
      bots: Number(bots[0]?.n ?? 0),
      chunks: Number(chunks[0]?.n ?? 0),
      characters: Number(chunks[0]?.chars ?? 0),
    },
    errors: errors.map((row) => ({
      id: row.id,
      name: row.name,
      error: row.error,
      updatedAt: row.updated_at,
    })),
    organizations: orgRows.map((row) => ({
      id: row.id,
      name: row.name,
      plan: row.plan,
      monthlyMessageLimit: Number(row.monthly_message_limit),
      bots: Number(row.bots),
    })),
    bots: botRows,
    flags: flags.map((flag) => ({
      key: flag.key,
      enabled: Boolean(flag.enabled),
      description: flag.description,
    })),
    settings: settings.map((row) => ({ key: row.key, value: row.value })),
    users: people.map((person) => ({
      userId: person.user_id,
      displayName: person.display_name,
      platformRole: person.platform_role,
      email: person.email,
    })),
    usage: {
      chats30d: Number(chats[0]?.n ?? 0),
      tokens30d: Number(tokens[0]?.n ?? 0),
      leads: Number(leadCount[0]?.n ?? 0),
      series,
    },
  };
}

export async function adminSetPlan(userId: string, orgId: string, plan: string) {
  await requireAdmin(userId);
  if (!isPlan(plan)) throw new AppError("Unknown plan");
  const database = await db();
  await database`
    update organizations
    set plan = ${plan}, monthly_message_limit = ${planLimit(plan as PlanId)}, updated_at = now()
    where id = ${orgId}
  `;
  await audit(database, {
    organizationId: orgId,
    actorId: userId,
    action: "admin.plan",
    target: orgId,
    detail: plan,
  });
}

export async function adminSetBotStatus(userId: string, botId: string, status: "active" | "paused") {
  await requireAdmin(userId);
  const database = await db();
  await database`update bots set status = ${status}, updated_at = now() where id = ${botId}`;
  await audit(database, { actorId: userId, action: "admin.bot-status", target: botId, detail: status });
}

export async function adminSetFlag(userId: string, key: string, enabled: boolean) {
  await requireAdmin(userId);
  const database = await db();
  const updated = await database<{ key: string }>`
    update feature_flags set enabled = ${enabled} where key = ${key} returning key
  `;
  if (!updated[0]) throw new AppError("Unknown flag");
  await audit(database, { actorId: userId, action: "admin.flag", target: key, detail: String(enabled) });
}

export async function adminSetSetting(userId: string, key: string, value: string) {
  await requireAdmin(userId);
  if (!/^[a-z0-9_]{3,40}$/.test(key)) throw new AppError("Unknown setting");
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 1 || numeric > 1000) {
    throw new AppError("Use a number between 1 and 1000");
  }
  const database = await db();
  const updated = await database<{ key: string }>`
    update platform_settings set value = ${String(Math.floor(numeric))} where key = ${key} returning key
  `;
  if (!updated[0]) throw new AppError("Unknown setting");
  await audit(database, {
    actorId: userId,
    action: "admin.setting",
    target: key,
    detail: String(Math.floor(numeric)),
  });
}

export async function createApiKey(userId: string, orgId: string, name: string) {
  const workspace = await ensureWorkspace(userId);
  const org = workspace.orgs.find((item) => item.id === orgId);
  if (!org || org.role === "member") throw new AppError("You cannot create keys for this workspace", 403);
  const database = await db();
  const secret = `keel_${randomBytes(18).toString("hex")}`;
  const hash = createHash("sha256").update(secret).digest("hex");
  await database`
    insert into api_keys (id, organization_id, name, key_prefix, key_hash)
    values (${id("key")}, ${orgId}, ${name}, ${secret.slice(0, 12)}, ${hash})
  `;
  await audit(database, {
    organizationId: orgId,
    actorId: userId,
    action: "apikey.create",
    detail: name,
  });
  return { secret, prefix: secret.slice(0, 12) };
}

export async function listApiKeys(userId: string, orgId: string) {
  const workspace = await ensureWorkspace(userId);
  if (!workspace.orgs.some((org) => org.id === orgId)) throw new AppError("Workspace not found", 404);
  const database = await db();
  const rows = await database<{
    id: string;
    name: string;
    key_prefix: string;
    revoked_at: string | null;
    created_at: string;
  }>`
    select id, name, key_prefix, revoked_at::text as revoked_at, created_at::text as created_at
    from api_keys where organization_id = ${orgId}
    order by created_at desc
  `;
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    prefix: row.key_prefix,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  }));
}

export async function revokeApiKey(userId: string, keyId: string) {
  const workspace = await ensureWorkspace(userId);
  const database = await db();
  const rows = await database<{ id: string; organization_id: string }>`
    select id, organization_id from api_keys where id = ${keyId}
  `;
  const key = rows[0];
  if (!key) throw new AppError("Key not found", 404);
  const org = workspace.orgs.find((item) => item.id === key.organization_id);
  if (!org || org.role === "member") throw new AppError("You cannot revoke this key", 403);
  await database`update api_keys set revoked_at = now() where id = ${key.id}`;
  await audit(database, {
    organizationId: key.organization_id,
    actorId: userId,
    action: "apikey.revoke",
    target: key.id,
  });
}
