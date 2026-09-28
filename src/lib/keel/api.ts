import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { AppError } from "./errors";

const idSchema = z.string().regex(/^[a-z][a-z0-9_]{4,80}$/);

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("Check the form and try again");
  return result.data;
}

async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Error && error.message === "Unauthorized") throw error;
    console.error("[keel]", error);
    throw new AppError("Something went wrong. Please try again.", 500);
  }
}

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

const botDraft = {
  name: text(2, 80),
  language: text(2, 16),
  greeting: text(2, 400),
  instructions: z.string().trim().max(1500),
};

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { ensureWorkspace } = await import("./access.server");
    return run(() => ensureWorkspace(context.userId));
  });

export const getOverview = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { overview } = await import("./access.server");
    return run(() => overview(context.userId, data.orgId));
  });

export const createOrg = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ name: text(2, 80) }), input))
  .handler(async ({ context, data }) => {
    const { createOrganization } = await import("./access.server");
    return run(() => createOrganization(context.userId, data.name));
  });

export const renameOrg = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema, name: text(2, 80) }), input))
  .handler(async ({ context, data }) => {
    const { renameOrganization } = await import("./access.server");
    await run(() => renameOrganization(context.userId, data.orgId, data.name));
    return { ok: true as const };
  });

export const getMembers = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { listMembers } = await import("./access.server");
    return run(() => listMembers(context.userId, data.orgId));
  });

export const changeMemberRole = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        orgId: idSchema,
        memberId: idSchema,
        role: z.enum(["owner", "admin", "member"]),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { updateMemberRole } = await import("./access.server");
    await run(() => updateMemberRole(context.userId, data.orgId, data.memberId, data.role));
    return { ok: true as const };
  });

export const inviteMember = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        orgId: idSchema,
        email: z.string().trim().email().max(160),
        role: z.enum(["owner", "admin", "member"]),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { createInvitation } = await import("./invitations.server");
    return run(() => createInvitation(context.userId, data.orgId, data.email, data.role));
  });

export const getInvitations = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { listInvitations } = await import("./invitations.server");
    return run(() => listInvitations(context.userId, data.orgId));
  });

export const cancelTeamInvitation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema, invitationId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { cancelInvitation } = await import("./invitations.server");
    await run(() => cancelInvitation(context.userId, data.orgId, data.invitationId));
    return { ok: true as const };
  });

export const getInvitationInfo = createServerFn({ method: "POST" })
  .validator((input: unknown) => parse(z.object({ token: z.string().min(16).max(200) }), input))
  .handler(async ({ data }) => {
    const { getInvitationDetails } = await import("./invitations.server");
    return run(() => getInvitationDetails(data.token));
  });

export const acceptInvitationLink = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ token: z.string().min(16).max(200) }), input))
  .handler(async ({ context, data }) => {
    const { acceptInvitation } = await import("./invitations.server");
    return run(() => acceptInvitation(context.userId, data.token));
  });

export const dropMember = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema, memberId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { removeMember } = await import("./access.server");
    await run(() => removeMember(context.userId, data.orgId, data.memberId));
    return { ok: true as const };
  });

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ displayName: text(1, 80) }), input))
  .handler(async ({ context, data }) => {
    const { updateProfileName } = await import("./access.server");
    await run(() => updateProfileName(context.userId, data.displayName));
    return { ok: true as const };
  });

export const fetchBots = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { listBots } = await import("./bots.server");
    return run(() => listBots(context.userId, data.orgId));
  });

export const addBot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema, ...botDraft }), input))
  .handler(async ({ context, data }) => {
    const { createBot } = await import("./bots.server");
    return run(() =>
      createBot(context.userId, data.orgId, {
        name: data.name,
        language: data.language,
        greeting: data.greeting,
        instructions: data.instructions,
      }),
    );
  });

export const fetchBot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { requireBot } = await import("./access.server");
    return run(() => requireBot(context.userId, data.botId, false));
  });

export const saveBot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        botId: idSchema,
        ...botDraft,
        accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        chunkSize: z.number().int().min(200).max(2000),
        chunkOverlap: z.number().int().min(0).max(400),
        topK: z.number().int().min(1).max(8),
        similarityThreshold: z.number().min(0.05).max(0.95),
        allowAllOrigins: z.boolean(),
        status: z.enum(["active", "paused"]),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { updateBot } = await import("./bots.server");
    return run(() => updateBot(context.userId, data.botId, data));
  });

export const destroyBot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { removeBot } = await import("./bots.server");
    await run(() => removeBot(context.userId, data.botId));
    return { ok: true as const };
  });

export const saveWidgetLook = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        botId: idSchema,
        accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        welcome: z.string().trim().max(160),
        logoUrl: z.string().trim().max(400),
        position: z.enum(["left", "right"]),
        theme: z.enum(["light", "dark"]),
        icon: z.enum(["chat", "help", "message"]),
        width: z.number().int().min(300).max(440),
        height: z.number().int().min(420).max(680),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { saveWidget, updateBot } = await import("./bots.server");
    const { requireBot } = await import("./access.server");
    return run(async () => {
      const current = await requireBot(context.userId, data.botId, true);
      await updateBot(context.userId, data.botId, {
        name: current.name,
        language: current.language,
        greeting: current.greeting,
        instructions: current.instructions,
        accent: data.accent,
        chunkSize: current.chunkSize,
        chunkOverlap: current.chunkOverlap,
        topK: current.topK,
        similarityThreshold: current.similarityThreshold,
        allowAllOrigins: current.allowAllOrigins,
        status: current.status,
      });
      return saveWidget(context.userId, data.botId, {
        welcome: data.welcome,
        logoUrl: data.logoUrl,
        position: data.position,
        theme: data.theme,
        icon: data.icon,
        width: data.width,
        height: data.height,
      });
    });
  });

export const saveDomains = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(z.object({ botId: idSchema, domains: z.array(z.string().max(120)).max(20) }), input),
  )
  .handler(async ({ context, data }) => {
    const { setDomains } = await import("./bots.server");
    return run(() => setDomains(context.userId, data.botId, data.domains));
  });

export const fetchSources = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { listSources } = await import("./ingest.server");
    return run(() => listSources(context.userId, data.botId));
  });

export const addText = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(z.object({ botId: idSchema, name: text(2, 120), text: text(20, 80_000) }), input),
  )
  .handler(async ({ context, data }) => {
    const { addTextSource } = await import("./ingest.server");
    return run(() => addTextSource(context.userId, data.botId, data.name, data.text));
  });

export const addFile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        botId: idSchema,
        filename: text(1, 160),
        mime: z.string().max(120),
        base64: z.string().min(8).max(2_400_000),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { addFileSource } = await import("./ingest.server");
    return run(() => addFileSource(context.userId, data.botId, data.filename, data.mime, data.base64));
  });

export const addWebsite = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        botId: idSchema,
        url: z.string().trim().url().max(400),
        depth: z.number().int().min(0).max(2),
        maxPages: z.number().int().min(1).max(12),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { addWebsiteSource } = await import("./ingest.server");
    return run(() => addWebsiteSource(context.userId, data.botId, data.url, data.depth, data.maxPages));
  });

export const dropSource = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ sourceId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { deleteSource } = await import("./ingest.server");
    await run(() => deleteSource(context.userId, data.sourceId));
    return { ok: true as const };
  });

export const reindex = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ sourceId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { reindexSource } = await import("./ingest.server");
    return run(() => reindexSource(context.userId, data.sourceId));
  });

export const askPlayground = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        botId: idSchema,
        question: text(2, 2000),
        conversationId: idSchema.nullable(),
        includeRetrieved: z.boolean(),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { playgroundChat } = await import("./chat.server");
    return run(() =>
      playgroundChat(context.userId, data.botId, data.question, data.conversationId, data.includeRetrieved),
    );
  });

export const sendFeedback = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(z.object({ botId: idSchema, messageId: idSchema, rating: z.enum(["up", "down"]) }), input),
  )
  .handler(async ({ context, data }) => {
    const { recordFeedback } = await import("./chat.server");
    await run(() =>
      recordFeedback({
        userId: context.userId,
        botId: data.botId,
        messageId: data.messageId,
        rating: data.rating,
      }),
    );
    return { ok: true as const };
  });

export const fetchConversations = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { listConversations } = await import("./chat.server");
    return run(() => listConversations(context.userId, data.botId));
  });

export const fetchConversation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ conversationId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { getConversation } = await import("./chat.server");
    return run(() => getConversation(context.userId, data.conversationId));
  });

export const fetchLeads = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { listLeads } = await import("./chat.server");
    return run(() => listLeads(context.userId, data.botId));
  });

export const fetchAnalytics = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { botAnalytics } = await import("./chat.server");
    return run(() => botAnalytics(context.userId, data.botId));
  });

export const fetchIntegrations = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { listIntegrations } = await import("./connectors.server");
    return run(() => listIntegrations(context.userId, data.botId));
  });

export const upsertIntegration = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        botId: idSchema,
        id: idSchema.nullable(),
        provider: z.enum(["postgres", "supabase", "mysql", "rest", "shopify", "woocommerce"]),
        name: text(2, 80),
        config: z.record(z.string(), z.unknown()),
        secret: z.record(z.string(), z.string().max(4000)).nullable(),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { saveIntegration } = await import("./connectors.server");
    return run(() => saveIntegration(context.userId, data));
  });

export const dropIntegration = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ integrationId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { deleteIntegration } = await import("./connectors.server");
    await run(() => deleteIntegration(context.userId, data.integrationId));
    return { ok: true as const };
  });

export const checkIntegration = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ integrationId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { testIntegration } = await import("./connectors.server");
    return run(() => testIntegration(context.userId, data.integrationId));
  });

export const readSchema = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ integrationId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { discoverSchema } = await import("./connectors.server");
    return run(() => discoverSchema(context.userId, data.integrationId));
  });

export const syncCatalog = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(z.object({ integrationId: idSchema, tables: z.array(z.string().max(120)).max(8) }), input),
  )
  .handler(async ({ context, data }) => {
    const { syncIntegration } = await import("./connectors.server");
    return run(() => syncIntegration(context.userId, data.integrationId, data.tables));
  });

export const importCatalogCsv = createServerFn({ method: "POST" }).middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema, csv: z.string().min(2).max(1_000_000) }), input))
  .handler(async ({ context, data }) => { const { importCatalogCsv } = await import("./catalog.server"); return run(() => importCatalogCsv(context.userId, data.botId, data.csv)); });
export const fetchCatalog = createServerFn({ method: "POST" }).middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ botId: idSchema }), input))
  .handler(async ({ context, data }) => { const { listCatalog } = await import("./catalog.server"); return run(() => listCatalog(context.userId, data.botId)); });

export const findOrder = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(
      z.object({
        integrationId: idSchema,
        orderNumber: text(1, 40),
        email: z.string().trim().email().max(160),
      }),
      input,
    ),
  )
  .handler(async ({ context, data }) => {
    const { lookupOrder } = await import("./connectors.server");
    return run(() => lookupOrder(context.userId, data.integrationId, data.orderNumber, data.email));
  });

export const fetchAdmin = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { adminHome } = await import("./admin.server");
    return run(() => adminHome(context.userId));
  });

export const setAdminPlan = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(z.object({ orgId: idSchema, plan: z.enum(["starter", "growth", "scale"]) }), input),
  )
  .handler(async ({ context, data }) => {
    const { adminSetPlan } = await import("./admin.server");
    await run(() => adminSetPlan(context.userId, data.orgId, data.plan));
    return { ok: true as const };
  });

export const setAdminBot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    parse(z.object({ botId: idSchema, status: z.enum(["active", "paused"]) }), input),
  )
  .handler(async ({ context, data }) => {
    const { adminSetBotStatus } = await import("./admin.server");
    await run(() => adminSetBotStatus(context.userId, data.botId, data.status));
    return { ok: true as const };
  });

export const setAdminFlag = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ key: z.string().max(40), enabled: z.boolean() }), input))
  .handler(async ({ context, data }) => {
    const { adminSetFlag } = await import("./admin.server");
    await run(() => adminSetFlag(context.userId, data.key, data.enabled));
    return { ok: true as const };
  });

export const setAdminSetting = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ key: z.string().max(40), value: z.string().max(8) }), input))
  .handler(async ({ context, data }) => {
    const { adminSetSetting } = await import("./admin.server");
    await run(() => adminSetSetting(context.userId, data.key, data.value));
    return { ok: true as const };
  });

export const issueKey = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema, name: text(2, 60) }), input))
  .handler(async ({ context, data }) => {
    const { createApiKey } = await import("./admin.server");
    return run(() => createApiKey(context.userId, data.orgId, data.name));
  });

export const fetchKeys = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ orgId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { listApiKeys } = await import("./admin.server");
    return run(() => listApiKeys(context.userId, data.orgId));
  });

export const dropKey = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ keyId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { revokeApiKey } = await import("./admin.server");
    await run(() => revokeApiKey(context.userId, data.keyId));
    return { ok: true as const };
  });

export const invitePlatformAdmin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ email: z.string().trim().email().max(160) }), input))
  .handler(async ({ context, data }) => {
    const { createPlatformInvitation } = await import("./admin.server");
    return run(() => createPlatformInvitation(context.userId, data.email));
  });

export const fetchPlatformInvitations = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { listPlatformInvitations } = await import("./admin.server");
    return run(() => listPlatformInvitations(context.userId));
  });

export const revokePlatformInvitation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ invitationId: idSchema }), input))
  .handler(async ({ context, data }) => {
    const { cancelPlatformInvitation } = await import("./admin.server");
    await run(() => cancelPlatformInvitation(context.userId, data.invitationId));
    return { ok: true as const };
  });

export const getPlatformInvitationInfo = createServerFn({ method: "POST" })
  .validator((input: unknown) => parse(z.object({ token: z.string().min(16).max(200) }), input))
  .handler(async ({ data }) => {
    const { getPlatformInvitationDetails } = await import("./admin.server");
    return run(() => getPlatformInvitationDetails(data.token));
  });

export const acceptPlatformInvitationLink = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parse(z.object({ token: z.string().min(16).max(200) }), input))
  .handler(async ({ context, data }) => {
    const { acceptPlatformInvitation } = await import("./admin.server");
    await run(() => acceptPlatformInvitation(context.userId, data.token));
    return { ok: true as const };
  });
