import { createFileRoute } from "@tanstack/react-router";
import { db } from "@/lib/keel/access.server";
import { AppError } from "@/lib/keel/errors";
import { requireShopifyStoreContext } from "@/lib/shopify/middleware.server";

export const Route = createFileRoute("/api/shopify/data")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const ctx = await requireShopifyStoreContext(request);
          const database = await db();

          const botRows = await database<{ name: string; public_id: string; status: string }>`
            select name, public_id, status from bots where id = ${ctx.botId}
          `;
          const bot = botRows[0];

          const catalogRows = await database<{ count: number }>`
            select count(*)::int as count from catalog_products
            where organization_id = ${ctx.organizationId} and bot_id = ${ctx.botId}
          `;
          const catalogCount = Number(catalogRows[0]?.count ?? 0);

          return new Response(
            JSON.stringify({
              shop: ctx.shop,
              status: ctx.store.status,
              organizationId: ctx.organizationId,
              botId: ctx.botId,
              publicBotId: bot?.public_id ?? null,
              botName: bot?.name ?? "Shopify Bot",
              botStatus: bot?.status ?? "active",
              catalogCount,
            }),
            {
              headers: { "content-type": "application/json" },
            },
          );
        } catch (error) {
          const status = error instanceof AppError ? error.status : 500;
          const msg = error instanceof AppError ? error.message : "Failed to load store data";
          return new Response(JSON.stringify({ error: msg }), {
            status,
            headers: { "content-type": "application/json" },
          });
        }
      },
    },
  },
});
