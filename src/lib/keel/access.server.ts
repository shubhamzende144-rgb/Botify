import { getSql, type Sql } from "../db.ts";
import { AppError } from "./errors.ts";
import { chunkText } from "./chunk.ts";
import { id, publicId } from "./ids.ts";
import { planLimit, isPlan, type PlanId } from "./plans.ts";
import type { Activity, Bot, Member, OrgSummary, Overview, Role, Source, Workspace } from "./types.ts";
import { defaultWidget, sanitizeWidget, type WidgetLook } from "./widget.ts";

type BotRecord = {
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
  member_role: string;
};

const SEED = `Keel answers only from content you add to a bot. If a question is not covered, it says it could not find the answer in the knowledge base.

Add knowledge by pasting text, uploading a PDF, DOCX, TXT, MD, or CSV file, or crawling a public website. Private networks, localhost, and cloud metadata addresses are blocked.

The embed uses a public bot id. That id is not a secret. Restrict allowed domains before installing the widget on a production site.

Paused bots do not answer visitors. Each workspace has a monthly message limit based on its plan.

Order details are not stored in the knowledge base. A customer must provide both the order number and the email on the order before status, totals, or tracking can be shown.`;

function asRole(value: string): Role {
  if (value === "owner" || value === "admin" || value === "member") return value;
  return "member";
}

export async function db(): Promise<Sql> {
  return getSql();
}

export async function audit(
  database: Sql,
  row: {
    organizationId?: string | null;
    actorId?: string | null;
    action: string;
    target?: string | null;
    detail?: string | null;
  },
) {
  await database`
    insert into audit_logs (id, organization_id, actor_id, action, target, detail)
    values (
      ${id("aud")},
      ${row.organizationId ?? null},
      ${row.actorId ?? null},
      ${row.action},
      ${row.target ?? null},
      ${row.detail ?? null}
    )
  `;
}

async function seedBot(database: Sql, orgId: string) {
  const botId = id("bot");
  await database`
    insert into bots (
      id, organization_id, public_id, name, language, greeting, instructions, status
    ) values (
      ${botId},
      ${orgId},
      ${publicId()},
      ${"Support desk"},
      ${"en"},
      ${"Ask me about how this workspace answers questions."},
      ${"Be concise."},
      ${"active"}
    )
  `;
  const sourceId = id("src");
  await database`
    insert into data_sources (
      id, organization_id, bot_id, kind, name, status, document_count, chunk_count
    ) values (
      ${sourceId}, ${orgId}, ${botId}, ${"text"}, ${"How Keel answers"}, ${"ready"}, 1, 1
    )
  `;
  const docId = id("doc");
  await database`
    insert into documents (id, organization_id, bot_id, source_id, title, source_url, content)
    values (${docId}, ${orgId}, ${botId}, ${sourceId}, ${"How Keel answers"}, null, ${SEED})
  `;
  const chunks = chunkText(SEED, 900, 120);
  let count = 0;
  for (const chunk of chunks) {
    await database`
      insert into chunks (
        id, organization_id, bot_id, source_id, document_id, chunk_index, content, source_url, title
      ) values (
        ${id("chk")}, ${orgId}, ${botId}, ${sourceId}, ${docId}, ${chunk.index},
        ${chunk.content}, null, ${"How Keel answers"}
      )
    `;
    count += 1;
  }
  await database`
    update data_sources set chunk_count = ${count} where id = ${sourceId}
  `;
}

export async function ensureWorkspace(userId: string): Promise<Workspace> {
  const database = await db();
  const profiles = await database<{ user_id: string }>`
    select user_id from profiles where user_id = ${userId}
  `;
  const users = await database<{ email: string; name: string }>`
    select email, name from "user" where id = ${userId}
  `;
  const authUser = users[0];
  const display = authUser?.name?.trim() || authUser?.email?.split("@")[0] || "Owner";
  if (!profiles[0]) {
    await database`
      insert into profiles (user_id, display_name, platform_role)
      values (${userId}, ${display}, 'user')
      on conflict (user_id) do nothing
    `;
    await database`
      update profiles set platform_role = 'super_admin'
      where user_id = ${userId}
        and not exists (
          select 1 from profiles where platform_role = 'super_admin' and user_id <> ${userId}
        )
    `;
  }
  const membership = await database<{ id: string }>`
    select id from organization_members where user_id = ${userId} limit 1
  `;
  if (!membership[0]) {
    const orgId = id("org");
    let slug = display.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    if (!slug) slug = "workspace";
    const clash = await database`select id from organizations where slug = ${slug}`;
    if (clash[0]) slug = `${slug}-${publicId(4)}`;
    const orgName = display.endsWith("s") ? `${display}' workspace` : `${display}'s workspace`;
    await database`
      insert into organizations (id, name, slug, plan, monthly_message_limit, created_by)
      values (${orgId}, ${orgName}, ${slug}, 'starter', ${planLimit("starter")}, ${userId})
    `;
    await database`
      insert into organization_members (id, organization_id, user_id, role)
      values (${id("mem")}, ${orgId}, ${userId}, 'owner')
    `;
    await seedBot(database, orgId);
    await audit(database, {
      organizationId: orgId,
      actorId: userId,
      action: "organization.create",
      target: orgId,
      detail: orgName,
    });
  }
  return loadWorkspace(userId);
}

export async function loadWorkspace(userId: string): Promise<Workspace> {
  const database = await db();
  const profiles = await database<{
    display_name: string;
    platform_role: string;
  }>`
    select display_name, platform_role from profiles where user_id = ${userId}
  `;
  const profile = profiles[0];
  if (!profile) return ensureWorkspace(userId);
  const users = await database<{ email: string }>`
    select email from "user" where id = ${userId}
  `;
  const orgs = await database<{
    id: string;
    name: string;
    slug: string;
    plan: string;
    monthly_message_limit: number;
    role: string;
  }>`
    select o.id, o.name, o.slug, o.plan, o.monthly_message_limit, m.role
    from organization_members m
    join organizations o on o.id = m.organization_id
    where m.user_id = ${userId}
    order by o.created_at asc
  `;
  return {
    userId,
    email: users[0]?.email ?? null,
    displayName: profile.display_name || "Owner",
    platformRole: profile.platform_role === "super_admin" ? "super_admin" : "user",
    orgs: orgs.map((org) => ({
      id: org.id,
      name: org.name,
      slug: org.slug,
      plan: org.plan,
      monthlyMessageLimit: Number(org.monthly_message_limit),
      role: asRole(org.role),
    })),
  };
}

export async function requireOrg(
  userId: string,
  orgId: string,
  minRole: Role | boolean = "member",
): Promise<OrgSummary> {
  const workspace = await ensureWorkspace(userId);
  const org = workspace.orgs.find((item) => item.id === orgId);
  if (!org) throw new AppError("You do not have access to that workspace", 403);
  const roleNeeded = minRole === true ? "admin" : minRole === false ? "member" : minRole;
  if (roleNeeded === "owner" && org.role !== "owner") {
    throw new AppError("Only a workspace owner has permission to perform this action", 403);
  }
  if (roleNeeded === "admin" && org.role === "member") {
    throw new AppError("You do not have permission to change this workspace", 403);
  }
  return org;
}

export async function mapBot(database: Sql, row: BotRecord): Promise<Bot> {
  const domains = await database<{ domain: string }>`
    select domain from bot_domains where bot_id = ${row.id} order by domain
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
    role: asRole(row.member_role),
    createdAt: String(row.created_at),
  };
}

export async function widgetLook(database: Sql, botId: string): Promise<WidgetLook> {
  const rows = await database<{
    welcome: string;
    logo_url: string;
    position: string;
    theme: string;
    icon: string;
    width: number;
    height: number;
  }>`
    select welcome, logo_url, position, theme, icon, width, height
    from bot_widgets where bot_id = ${botId}
  `;
  const row = rows[0];
  if (!row) return defaultWidget();
  return sanitizeWidget({
    welcome: row.welcome,
    logoUrl: row.logo_url,
    position: row.position === "left" ? "left" : "right",
    theme: row.theme === "dark" ? "dark" : "light",
    icon: row.icon === "help" || row.icon === "message" ? row.icon : "chat",
    width: Number(row.width),
    height: Number(row.height),
  });
}

export async function requireBot(userId: string, botId: string, write = false): Promise<Bot> {
  await ensureWorkspace(userId);
  const database = await db();
  const rows = await database<BotRecord>`
    select b.id, b.organization_id, b.public_id, b.name, b.language, b.greeting,
           b.instructions, b.status, b.accent, b.chunk_size, b.chunk_overlap,
           b.top_k, b.similarity_threshold, b.allow_all_origins, b.created_at::text as created_at,
           m.role as member_role
    from bots b
    join organization_members m on m.organization_id = b.organization_id
    where b.id = ${botId} and m.user_id = ${userId}
  `;
  const row = rows[0];
  if (!row) throw new AppError("Bot not found", 404);
  if (write && row.member_role === "member") {
    throw new AppError("You do not have permission to change this bot", 403);
  }
  return mapBot(database, row);
}

export async function messagesThisMonth(database: Sql, orgId: string): Promise<number> {
  const rows = await database<{ n: number }>`
    select count(*)::int as n from usage_logs
    where organization_id = ${orgId}
      and kind = 'chat'
      and created_at >= date_trunc('month', now())
  `;
  return Number(rows[0]?.n ?? 0);
}

export async function flagOn(database: Sql, key: string): Promise<boolean> {
  const rows = await database<{ enabled: boolean }>`
    select enabled from feature_flags where key = ${key}
  `;
  if (!rows[0]) return true;
  return Boolean(rows[0].enabled);
}

export async function settingNumber(database: Sql, key: string, fallback: number): Promise<number> {
  const rows = await database<{ value: string }>`
    select value from platform_settings where key = ${key}
  `;
  const n = Number(rows[0]?.value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export async function listBots(userId: string, orgId: string): Promise<Bot[]> {
  await requireOrg(userId, orgId, false);
  const database = await db();
  const rows = await database<BotRecord>`
    select b.id, b.organization_id, b.public_id, b.name, b.language, b.greeting,
           b.instructions, b.status, b.accent, b.chunk_size, b.chunk_overlap,
           b.top_k, b.similarity_threshold, b.allow_all_origins, b.created_at::text as created_at,
           m.role as member_role
    from bots b
    join organization_members m on m.organization_id = b.organization_id
    where b.organization_id = ${orgId} and m.user_id = ${userId}
    order by b.created_at desc
  `;
  const bots: Bot[] = [];
  for (const row of rows) bots.push(await mapBot(database, row));
  return bots;
}

export async function overview(userId: string, orgId: string): Promise<Overview> {
  const org = await requireOrg(userId, orgId, false);
  const database = await db();
  const bots = await database<{ n: number }>`
    select count(*)::int as n from bots where organization_id = ${orgId}
  `;
  const conversations = await database<{ n: number }>`
    select count(*)::int as n from conversations where organization_id = ${orgId}
  `;
  const ready = await database<{ n: number }>`
    select count(*)::int as n from data_sources
    where organization_id = ${orgId} and status = 'ready'
  `;
  const errors = await database<{ n: number }>`
    select count(*)::int as n from data_sources
    where organization_id = ${orgId} and status = 'error'
  `;
  const activity = await database<{
    action: string;
    detail: string | null;
    target: string | null;
    created_at: string;
  }>`
    select action, detail, target, created_at::text as created_at
    from audit_logs
    where organization_id = ${orgId}
    order by created_at desc
    limit 8
  `;
  return {
    bots: Number(bots[0]?.n ?? 0),
    conversations: Number(conversations[0]?.n ?? 0),
    sourcesReady: Number(ready[0]?.n ?? 0),
    sourcesError: Number(errors[0]?.n ?? 0),
    used: await messagesThisMonth(database, orgId),
    limit: org.monthlyMessageLimit,
    activity: activity.map(
      (row): Activity => ({
        action: row.action,
        detail: row.detail,
        target: row.target,
        createdAt: row.created_at,
      }),
    ),
  };
}

export async function createOrganization(userId: string, name: string): Promise<OrgSummary> {
  await ensureWorkspace(userId);
  const database = await db();
  const orgId = id("org");
  let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "workspace";
  const clash = await database`select id from organizations where slug = ${slug}`;
  if (clash[0]) slug = `${slug}-${publicId(4)}`;
  await database`
    insert into organizations (id, name, slug, plan, monthly_message_limit, created_by)
    values (${orgId}, ${name}, ${slug}, 'starter', ${planLimit("starter")}, ${userId})
  `;
  await database`
    insert into organization_members (id, organization_id, user_id, role)
    values (${id("mem")}, ${orgId}, ${userId}, 'owner')
  `;
  await audit(database, {
    organizationId: orgId,
    actorId: userId,
    action: "organization.create",
    target: orgId,
    detail: name,
  });
  return {
    id: orgId,
    name,
    slug,
    plan: "starter",
    monthlyMessageLimit: planLimit("starter"),
    role: "owner",
  };
}

export async function renameOrganization(userId: string, orgId: string, name: string) {
  await requireOrg(userId, orgId, true);
  const database = await db();
  await database`
    update organizations set name = ${name}, updated_at = now() where id = ${orgId}
  `;
  await audit(database, {
    organizationId: orgId,
    actorId: userId,
    action: "organization.rename",
    target: orgId,
    detail: name,
  });
}

export async function listMembers(userId: string, orgId: string): Promise<Member[]> {
  await requireOrg(userId, orgId, false);
  const database = await db();
  const rows = await database<{
    id: string;
    user_id: string;
    role: string;
    email: string | null;
    display_name: string | null;
  }>`
    select m.id, m.user_id, m.role, u.email, p.display_name
    from organization_members m
    left join "user" u on u.id = m.user_id
    left join profiles p on p.user_id = m.user_id
    where m.organization_id = ${orgId}
    order by m.created_at asc
  `;
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    email: row.email,
    displayName: row.display_name || row.email || "Member",
    role: asRole(row.role),
  }));
}

export async function addMember(userId: string, orgId: string, email: string, role: Role) {
  const org = await requireOrg(userId, orgId, "admin");
  if (role === "owner" && org.role !== "owner") {
    throw new AppError("Only a workspace owner can assign owner role", 403);
  }
  const database = await db();
  const found = await database<{ id: string }>`
    select id from "user" where lower(email) = lower(${email})
  `;
  const memberUser = found[0];
  if (!memberUser) throw new AppError("No account with that email has signed in yet");
  const existing = await database<{ id: string }>`
    select id from organization_members
    where organization_id = ${orgId} and user_id = ${memberUser.id}
  `;
  if (existing[0]) throw new AppError("That person is already in the workspace");
  await database`
    insert into organization_members (id, organization_id, user_id, role)
    values (${id("mem")}, ${orgId}, ${memberUser.id}, ${role})
  `;
  await database`
    insert into profiles (user_id, display_name, platform_role)
    values (${memberUser.id}, ${email.split("@")[0] ?? "Member"}, 'user')
    on conflict (user_id) do nothing
  `;
  await audit(database, {
    organizationId: orgId,
    actorId: userId,
    action: "member.add",
    target: memberUser.id,
    detail: role,
  });
}

export async function updateMemberRole(userId: string, orgId: string, memberId: string, newRole: Role) {
  const org = await requireOrg(userId, orgId, "admin");
  const database = await db();
  const rows = await database<{ id: string; user_id: string; role: string }>`
    select id, user_id, role from organization_members
    where id = ${memberId} and organization_id = ${orgId}
  `;
  const member = rows[0];
  if (!member) throw new AppError("Member not found", 404);

  if (member.user_id === userId) {
    throw new AppError("You cannot change your own role", 400);
  }

  if (member.role === "owner" && org.role !== "owner") {
    throw new AppError("Only a workspace owner can change an owner's role", 403);
  }

  if (newRole === "owner" && org.role !== "owner") {
    throw new AppError("Only a workspace owner can promote a member to owner", 403);
  }

  if (member.role === "owner" && newRole !== "owner") {
    const owners = await database<{ n: number }>`
      select count(*)::int as n from organization_members
      where organization_id = ${orgId} and role = 'owner'
    `;
    if (Number(owners[0]?.n ?? 0) <= 1) {
      throw new AppError("The last owner cannot be demoted", 400);
    }
  }

  await database`
    update organization_members set role = ${newRole}
    where id = ${memberId} and organization_id = ${orgId}
  `;

  await audit(database, {
    organizationId: orgId,
    actorId: userId,
    action: "member.update_role",
    target: member.user_id,
    detail: `${member.role} -> ${newRole}`,
  });
}

export async function removeMember(userId: string, orgId: string, memberId: string) {
  const org = await requireOrg(userId, orgId, "admin");
  const database = await db();
  const rows = await database<{ id: string; user_id: string; role: string }>`
    select id, user_id, role from organization_members
    where id = ${memberId} and organization_id = ${orgId}
  `;
  const member = rows[0];
  if (!member) throw new AppError("Member not found", 404);

  if (member.user_id === userId) {
    throw new AppError("You cannot remove yourself from the workspace", 400);
  }

  if (member.role === "owner" && org.role !== "owner") {
    throw new AppError("Only a workspace owner can remove another owner", 403);
  }

  if (member.role === "owner") {
    const owners = await database<{ n: number }>`
      select count(*)::int as n from organization_members
      where organization_id = ${orgId} and role = 'owner'
    `;
    if (Number(owners[0]?.n ?? 0) <= 1) throw new AppError("The last owner cannot be removed", 400);
  }

  await database`delete from organization_members where id = ${member.id}`;
  await audit(database, {
    organizationId: orgId,
    actorId: userId,
    action: "member.remove",
    target: member.user_id,
  });
}

export async function updateProfileName(userId: string, displayName: string) {
  await ensureWorkspace(userId);
  const database = await db();
  await database`
    update profiles set display_name = ${displayName} where user_id = ${userId}
  `;
}

export async function setPlan(actorId: string, orgId: string, plan: PlanId) {
  const database = await db();
  const profiles = await database<{ platform_role: string }>`
    select platform_role from profiles where user_id = ${actorId}
  `;
  if (profiles[0]?.platform_role !== "super_admin") {
    throw new AppError("Only a platform admin can change plans", 403);
  }
  if (!isPlan(plan)) throw new AppError("Unknown plan");
  await database`
    update organizations
    set plan = ${plan}, monthly_message_limit = ${planLimit(plan)}, updated_at = now()
    where id = ${orgId}
  `;
  await audit(database, {
    organizationId: orgId,
    actorId,
    action: "plan.update",
    target: orgId,
    detail: plan,
  });
}

export function mapSource(row: {
  id: string;
  bot_id: string;
  kind: string;
  name: string;
  status: string;
  error: string | null;
  document_count: number;
  chunk_count: number;
  updated_at: string;
}): Source {
  return {
    id: row.id,
    botId: row.bot_id,
    kind: row.kind,
    name: row.name,
    status: row.status,
    error: row.error,
    documentCount: Number(row.document_count),
    chunkCount: Number(row.chunk_count),
    updatedAt: String(row.updated_at),
  };
}
