import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getShopifyApiSecret } from "@/lib/shopify/config.server";
import { revokeShopifyAccess } from "@/lib/shopify/store.server";

export const Route = createFileRoute("/api/shopify/webhooks")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiSecret = getShopifyApiSecret();
        if (!apiSecret) {
          return new Response("Webhook secret not configured", { status: 500 });
        }

        const hmacHeader = request.headers.get("x-shopify-hmac-sha256") ?? "";
        const topic = request.headers.get("x-shopify-topic") ?? "";
        const shop = request.headers.get("x-shopify-shop-domain") ?? "";

        if (!hmacHeader || !shop) {
          return new Response("Missing required webhook headers", { status: 400 });
        }

        const rawBody = await request.text();
        const computedHmac = createHmac("sha256", apiSecret).update(rawBody, "utf8").digest("base64");

        try {
          const computedBuf = Buffer.from(computedHmac, "utf8");
          const headerBuf = Buffer.from(hmacHeader, "utf8");
          if (computedBuf.length !== headerBuf.length || !timingSafeEqual(computedBuf, headerBuf)) {
            return new Response("Webhook HMAC signature validation failed", { status: 401 });
          }
        } catch {
          return new Response("Webhook HMAC signature validation error", { status: 401 });
        }

        if (topic === "app/uninstalled") {
          await revokeShopifyAccess(shop);
        }

        // Compliance topics (customers/data_request, customers/redact, shop/redact)
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    },
  },
});
