/** Better Auth social provider id. Not the broker's `grok-google` client. */
export const GOOGLE_PROVIDER_ID = "google";

/** Path appended to the app origin. Must match the Google Cloud redirect URI. */
export const GOOGLE_CALLBACK_PATH = "/api/auth/callback/google";

export const GOOGLE_CALLBACK_URL = "https://botify-x03q.onrender.com/api/auth/callback/google";

/** Direct Google is on only when both server credentials are present. */
export function googleSocialEnabled(input: { clientId?: string; clientSecret?: string }): boolean {
  return Boolean(input.clientId?.trim() && input.clientSecret?.trim());
}

/** Broker providers that may still be offered. Google is never one of them. */
export function brokerLoginProviderIds(ids: readonly string[]): string[] {
  return ids.filter((id) => id !== "grok-google");
}
