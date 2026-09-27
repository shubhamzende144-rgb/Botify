import { db, requireBot, requireOrg } from "@/lib/keel/access.server";
import { saveIntegration, syncIntegration } from "@/lib/keel/connectors.server";
import { encryptJson } from "@/lib/keel/crypto.server";
import { AppError } from "@/lib/keel/errors";
import { SHOPIFY_API_VERSION } from "./config.server";
import { validateShopDomain } from "./verify.server";

export type ShopifyStoreRecord = {
  shop: string;
  organization_id: string;
  bot_id: string;
  integration_id: string | null;
  access_token_ciphertext: string;
  scope: string;
  status: string;
  installed_at: string;
  updated_at: string;
  uninstalled_at: string | null;
};

export async function getShopifyStore(shopInput: string): Promise<ShopifyStoreRecord | null> {
  const shop = validateShopDomain(shopInput);
  const database = await db();
  const rows = await database<ShopifyStoreRecord>`
    select shop, organization_id, bot_id, integration_id, access_token_ciphertext,
           scope, status, installed_at::text, updated_at::text, uninstalled_at::text
    from shopify_stores
    where shop = ${shop}
  `;
  return rows[0] ?? null;
}

export async function linkOrCreateShopifyStore(params: {
  userId: string;
  shopInput: string;
  organizationId: string;
  botId: string;
  accessToken: string;
  scope: string;
}): Promise<ShopifyStoreRecord> {
  const shop = validateShopDomain(params.shopInput);
  const database = await db();

  // Require user access to org & bot
  await requireOrg(params.userId, params.organizationId, true);
  const bot = await requireBot(params.userId, params.botId, true);
  if (bot.organizationId !== params.organizationId) {
    throw new AppError("Bot does not belong to the selected workspace");
  }

  const existing = await getShopifyStore(shop);
  const tokenCiphertext = await encryptJson(database, { accessToken: params.accessToken });

  let integrationId = existing?.integration_id ?? null;

  // Save or update connector integration
  const savedConnector = await saveIntegration(params.userId, {
    botId: bot.id,
    id: integrationId,
    provider: "shopify",
    name: `${shop.split(".")[0]} Shopify`,
    config: { shop },
    secret: { accessToken: params.accessToken },
  });
  integrationId = savedConnector.id;

  if (existing) {
    await database`
      update shopify_stores
      set organization_id = ${params.organizationId},
          bot_id = ${params.botId},
          integration_id = ${integrationId},
          access_token_ciphertext = ${tokenCiphertext},
          scope = ${params.scope},
          status = 'active',
          updated_at = now(),
          uninstalled_at = null
      where shop = ${shop}
    `;
  } else {
    await database`
      insert into shopify_stores (
        shop, organization_id, bot_id, integration_id, access_token_ciphertext, scope, status
      ) values (
        ${shop}, ${params.organizationId}, ${params.botId}, ${integrationId},
        ${tokenCiphertext}, ${params.scope}, 'active'
      )
    `;
  }

  // Register shop domain in allowed bot_domains
  const { id: makeId } = await import("@/lib/keel/ids");
  await database`
    insert into bot_domains (id, bot_id, domain)
    values (${makeId("dom")}, ${bot.id}, ${shop})
    on conflict (bot_id, domain) do nothing
  `;

  // Trigger background catalog sync
  syncIntegration(params.userId, integrationId, []).catch((err) => {
    console.error(`[shopify] Initial catalog sync for ${shop} failed:`, err);
  });

  const updated = await getShopifyStore(shop);
  if (!updated) throw new AppError("Failed to store Shopify installation record");
  return updated;
}

export async function revokeShopifyAccess(shopInput: string, tokenPlaintext?: string) {
  const shop = validateShopDomain(shopInput);
  const database = await db();
  const store = await getShopifyStore(shop);
  if (!store) return;

  if (tokenPlaintext) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      await fetch(`https://${shop}/admin/api/${SHOPIFY_API_VERSION}/api_permissions/current.json`, {
        method: "DELETE",
        signal: ctrl.signal,
        headers: { "X-Shopify-Access-Token": tokenPlaintext },
      }).finally(() => clearTimeout(timer));
    } catch {
      // Ignore network errors during revocation
    }
  }

  await database`
    update shopify_stores
    set status = 'uninstalled',
        access_token_ciphertext = '',
        uninstalled_at = now(),
        updated_at = now()
    where shop = ${shop}
  `;

  if (store.integration_id) {
    await database`
      update integrations
      set status = 'disconnected', last_error = 'App uninstalled in Shopify', updated_at = now()
      where id = ${store.integration_id}
    `;
  }
}
