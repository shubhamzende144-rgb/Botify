import { PRODUCTION_BASE_URL } from "./sitemap.ts";

export function robotsText(): string {
  return `User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /api/\nDisallow: /login\nDisallow: /health\nSitemap: ${PRODUCTION_BASE_URL}/sitemap.xml\n`;
}

export function robotsResponse(): Response {
  return new Response(robotsText(), {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
