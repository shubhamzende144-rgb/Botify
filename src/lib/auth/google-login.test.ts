import assert from "node:assert/strict";
import test from "node:test";
import { GROK_PROVIDERS } from "./providers.ts";
import {
  GOOGLE_CALLBACK_URL,
  GOOGLE_PROVIDER_ID,
  brokerLoginProviderIds,
  googleLoginConfig,
  googleSocialEnabled,
} from "./google-login.ts";

test("Google uses the direct social provider and the Render callback", () => {
  assert.equal(GOOGLE_PROVIDER_ID, "google");
  assert.equal(GOOGLE_CALLBACK_URL, "https://botify-x03q.onrender.com/api/auth/callback/google");
  assert.equal(GOOGLE_CALLBACK_URL.endsWith("/api/auth/callback/google"), true);
});

test("Google is enabled only when both credentials are set", () => {
  assert.equal(googleSocialEnabled({ clientId: "id", clientSecret: "secret" }), true);
  assert.equal(googleSocialEnabled({ clientId: "id" }), false);
  assert.equal(googleSocialEnabled({ clientId: "  ", clientSecret: "secret" }), false);
});

test("browser configuration exposes availability but never OAuth credentials", () => {
  assert.deepEqual(googleLoginConfig({}), { enabled: false });
  assert.deepEqual(googleLoginConfig({ clientId: "id", clientSecret: "secret" }), { enabled: true });
  assert.deepEqual(Object.keys(googleLoginConfig({ clientId: "id", clientSecret: "secret" })), ["enabled"]);
});

test("broker login keeps X and does not send Google through grok_preview", () => {
  const ids = brokerLoginProviderIds(GROK_PROVIDERS.map((provider) => provider.providerId));
  assert.deepEqual(ids, ["grok-x"]);
  assert.equal(ids.includes("grok-google"), false);
});
