/**
 * Server-only Shopify app configuration.
 *
 * Configured via host environment variables. Values are read from process.env
 * and sanitized. Never export secrets to the browser.
 */

const env = (key: string): string | undefined => {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
};

export const SHOPIFY_API_VERSION = env("SHOPIFY_API_VERSION") ?? "2025-01";
export const DEFAULT_SHOPIFY_SCOPES = env("SHOPIFY_SCOPES") ?? "read_products";

export function getShopifyApiKey(): string | undefined {
  return env("SHOPIFY_API_KEY");
}

export function getShopifyApiSecret(): string | undefined {
  return env("SHOPIFY_API_SECRET");
}

export function getShopifyAppUrl(): string {
  const customUrl = env("SHOPIFY_APP_URL") ?? env("BETTER_AUTH_URL");
  if (customUrl) return customUrl.replace(/\/+$/, "");
  if (env("RENDER") === "true" && env("RENDER_EXTERNAL_URL")) {
    return env("RENDER_EXTERNAL_URL")!.replace(/\/+$/, "");
  }
  return "http://localhost:8080";
}

export function shopifyConfigured(): boolean {
  return Boolean(getShopifyApiKey() && getShopifyApiSecret());
}
