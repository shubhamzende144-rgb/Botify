import { createFileRoute } from "@tanstack/react-router";
import { randomBytes } from "node:crypto";
import { AppError } from "@/lib/keel/errors";
import {
  DEFAULT_SHOPIFY_SCOPES,
  getShopifyApiKey,
  getShopifyAppUrl,
  shopifyConfigured,
} from "@/lib/shopify/config.server";
import { validateShopDomain } from "@/lib/shopify/verify.server";

export const Route = createFileRoute("/api/shopify/auth")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!shopifyConfigured()) {
          return new Response("Shopify app credentials are not configured", { status: 500 });
        }

        const url = new URL(request.url);
        const rawShop = url.searchParams.get("shop") ?? "";
        let shop: string;
        try {
          shop = validateShopDomain(rawShop);
        } catch (error) {
          const msg = error instanceof AppError ? error.message : "Invalid shop domain";
          return new Response(msg, { status: 400 });
        }

        const apiKey = getShopifyApiKey()!;
        const appUrl = getShopifyAppUrl();

        // Generate state nonce (optionally packing orgId/botId)
        const orgId = url.searchParams.get("orgId") ?? "";
        const botId = url.searchParams.get("botId") ?? "";
        const randomHex = randomBytes(24).toString("hex");
        const statePayload = JSON.stringify({ r: randomHex, orgId, botId });
        const state = Buffer.from(statePayload).toString("base64url");

        const redirectUri = `${appUrl}/api/shopify/callback`;
        const authUrl = `https://${shop}/admin/oauth/authorize?client_id=${encodeURIComponent(
          apiKey,
        )}&scope=${encodeURIComponent(DEFAULT_SHOPIFY_SCOPES)}&redirect_uri=${encodeURIComponent(
          redirectUri,
        )}&state=${encodeURIComponent(state)}`;

        // Secure, HTTP-only state cookie
        const isSecure = appUrl.startsWith("https:");
        const cookieName = isSecure ? "__Host-shopify_oauth_state" : "shopify_oauth_state";
        const cookieHeader = `${cookieName}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${
          isSecure ? "; Secure" : ""
        }`;

        // Top-level redirect or Shopify frame reload helper
        return new Response(null, {
          status: 302,
          headers: {
            Location: authUrl,
            "Set-Cookie": cookieHeader,
          },
        });
      },
    },
  },
});
