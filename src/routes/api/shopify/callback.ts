import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser } from "@/lib/auth/verify.server";
import { db, ensureWorkspace } from "@/lib/keel/access.server";
import { AppError } from "@/lib/keel/errors";
import {
  getShopifyApiKey,
  getShopifyApiSecret,
  getShopifyAppUrl,
  shopifyConfigured,
} from "@/lib/shopify/config.server";
import { getShopifyStore, linkOrCreateShopifyStore } from "@/lib/shopify/store.server";
import {
  validateShopDomain,
  verifyShopifyHmac,
  verifyTimestamp,
} from "@/lib/shopify/verify.server";

function parseCookies(header: string | null): Record<string, string> {
  if (!header) return {};
  const cookies: Record<string, string> = {};
  for (const item of header.split(";")) {
    const [name, ...rest] = item.split("=");
    if (name && rest.length > 0) {
      cookies[name.trim()] = decodeURIComponent(rest.join("=").trim());
    }
  }
  return cookies;
}

export const Route = createFileRoute("/api/shopify/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!shopifyConfigured()) {
          return new Response("Shopify app credentials are not configured", { status: 500 });
        }

        const url = new URL(request.url);
        const query: Record<string, string> = {};
        url.searchParams.forEach((val, key) => {
          query[key] = val;
        });

        const rawShop = query.shop ?? "";
        const code = query.code ?? "";
        const state = query.state ?? "";
        const timestamp = query.timestamp ?? "";

        let shop: string;
        try {
          shop = validateShopDomain(rawShop);
        } catch {
          return new Response("Invalid shop parameter", { status: 400 });
        }

        if (!code) return new Response("Missing authorization code", { status: 400 });

        // 1. Verify timestamp freshness
        if (!verifyTimestamp(timestamp)) {
          return new Response("Expired or stale OAuth callback request", { status: 400 });
        }

        // 2. Verify state cookie
        const cookies = parseCookies(request.headers.get("cookie"));
        const isSecure = getShopifyAppUrl().startsWith("https:");
        const cookieName = isSecure ? "__Host-shopify_oauth_state" : "shopify_oauth_state";
        const savedState = cookies[cookieName];

        if (!savedState || savedState !== state) {
          return new Response("OAuth state validation failed (CSRF check)", { status: 400 });
        }

        // 3. Verify HMAC signature
        const apiSecret = getShopifyApiSecret()!;
        if (!verifyShopifyHmac(query, apiSecret)) {
          return new Response("OAuth HMAC signature verification failed", { status: 400 });
        }

        // Parse optional target org/bot from state
        let targetOrgId = "";
        let targetBotId = "";
        try {
          const stateJson = JSON.parse(Buffer.from(state, "base64url").toString("utf8")) as {
            orgId?: string;
            botId?: string;
          };
          targetOrgId = stateJson.orgId ?? "";
          targetBotId = stateJson.botId ?? "";
        } catch {
          // Ignore invalid state JSON
        }

        // 4. Exchange code for offline access token
        const apiKey = getShopifyApiKey()!;
        const tokenUrl = `https://${shop}/admin/oauth/access_token`;

        let tokenData: { access_token?: string; scope?: string };
        try {
          const res = await fetch(tokenUrl, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({
              client_id: apiKey,
              client_secret: apiSecret,
              code,
            }),
          });
          if (!res.ok) throw new Error(`Status ${res.status}`);
          tokenData = (await res.json()) as { access_token?: string; scope?: string };
        } catch {
          return new Response("Failed to exchange code for access token with Shopify", {
            status: 502,
          });
        }

        const accessToken = tokenData.access_token;
        const scope = tokenData.scope ?? "read_products";
        if (!accessToken) return new Response("Shopify returned an empty access token", { status: 502 });

        // 5. Store / Link store mapping
        const existingStore = await getShopifyStore(shop);
        let currentUserId: string | null = null;
        try {
          const user = await getSessionUser();
          if (user) currentUserId = user.id;
        } catch {
          // No session
        }

        if (existingStore) {
          // Re-installation / update: preserve org_id & bot_id
          const database = await db();
          const tokenCiphertext = (await import("@/lib/keel/crypto.server")).encryptJson(database, {
            accessToken,
          });
          await database`
            update shopify_stores
            set access_token_ciphertext = ${await tokenCiphertext},
                scope = ${scope},
                status = 'active',
                updated_at = now(),
                uninstalled_at = null
            where shop = ${shop}
          `;
        } else if (currentUserId) {
          // New install linked to authenticated user's workspace
          const workspace = await ensureWorkspace(currentUserId);
          const targetOrg = workspace.orgs.find((o) => o.id === targetOrgId) ?? workspace.orgs[0];
          if (!targetOrg) throw new AppError("No workspace available to link store");

          const database = await db();
          const bots = await database<{ id: string }>`
            select id from bots where organization_id = ${targetOrg.id} order by created_at asc limit 1
          `;
          const botId = targetBotId && bots.some((b) => b.id === targetBotId) ? targetBotId : bots[0]?.id;
          if (!botId) throw new AppError("No bot available in workspace");

          await linkOrCreateShopifyStore({
            userId: currentUserId,
            shopInput: shop,
            organizationId: targetOrg.id,
            botId,
            accessToken,
            scope,
          });
        } else {
          // Direct App Store install without session: redirect to login/linking
          const clearCookie = `${cookieName}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${
            isSecure ? "; Secure" : ""
          }`;
          return new Response(null, {
            status: 302,
            headers: {
              Location: `/login?shopify_shop=${encodeURIComponent(shop)}`,
              "Set-Cookie": clearCookie,
            },
          });
        }

        const shopPrefix = shop.split(".")[0];
        const appAdminUrl = `https://admin.shopify.com/store/${shopPrefix}/apps/${apiKey}`;
        const clearCookie = `${cookieName}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${
          isSecure ? "; Secure" : ""
        }`;

        return new Response(null, {
          status: 302,
          headers: {
            Location: appAdminUrl,
            "Set-Cookie": clearCookie,
          },
        });
      },
    },
  },
});
