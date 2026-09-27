export const PRODUCTION_BASE_URL = "https://botify-x03q.onrender.com";

// Keep this list limited to static, public pages. Authenticated routes, APIs,
// health checks, and bot-specific visitor pages are intentionally excluded.
const INDEXABLE_PATHS = ["/docs"] as const;

export function sitemapXml(): string {
  const urls = INDEXABLE_PATHS.map((path) => `  <url><loc>${PRODUCTION_BASE_URL}${path}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function sitemapResponse(): Response {
  return new Response(sitemapXml(), {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
