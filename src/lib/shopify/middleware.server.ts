import { AppError } from "@/lib/keel/errors";
import { getShopifyApiKey, getShopifyApiSecret } from "./config.server";
import { getShopifyStore, type ShopifyStoreRecord } from "./store.server";
import { verifyShopifySessionToken } from "./verify.server";

export type ShopifyContext = {
  shop: string;
  organizationId: string;
  botId: string;
  store: ShopifyStoreRecord;
};

/**
 * Server-side helper to authenticate requests from embedded Shopify App Bridge clients.
 * Reads Authorization: Bearer <session-token>, verifies JWT claims, and loads verified store context.
 */
export async function requireShopifyStoreContext(request: Request): Promise<ShopifyContext> {
  const apiKey = getShopifyApiKey();
  const apiSecret = getShopifyApiSecret();
  if (!apiKey || !apiSecret) {
    throw new AppError("Shopify app credentials are not configured on the server", 500);
  }

  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    throw new AppError("Missing or invalid Authorization header", 401);
  }

  const verified = await verifyShopifySessionToken(authHeader, apiKey, apiSecret);
  const store = await getShopifyStore(verified.shop);
  if (!store || store.status !== "active") {
    throw new AppError("Shopify store is not installed or linked", 401);
  }

  return {
    shop: store.shop,
    organizationId: store.organization_id,
    botId: store.bot_id,
    store,
  };
}
