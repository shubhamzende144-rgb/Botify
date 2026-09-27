import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  validateShopDomain,
  verifyShopifyHmac,
  verifyShopifySessionToken,
  verifyTimestamp,
} from "./verify.server.ts";

test("validateShopDomain accepts canonical myshopify domains", () => {
  assert.equal(validateShopDomain("store.myshopify.com"), "store.myshopify.com");
  assert.equal(validateShopDomain("my-shop-123.myshopify.com"), "my-shop-123.myshopify.com");
  assert.equal(validateShopDomain(" STORE.myshopify.com "), "store.myshopify.com");
});

test("validateShopDomain rejects non-myshopify or invalid domains", () => {
  assert.throws(() => validateShopDomain("example.com"));
  assert.throws(() => validateShopDomain("https://store.myshopify.com"));
  assert.throws(() => validateShopDomain("store.myshopify.com/admin"));
  assert.throws(() => validateShopDomain("store..myshopify.com"));
});

test("verifyTimestamp validates freshness window", () => {
  const now = Math.floor(Date.now() / 1000);
  assert.equal(verifyTimestamp(now), true);
  assert.equal(verifyTimestamp(now - 100), true);
  assert.equal(verifyTimestamp(now - 400), false);
  assert.equal(verifyTimestamp(undefined), false);
  assert.equal(verifyTimestamp("invalid"), false);
});

test("verifyShopifyHmac checks signature with timing-safe comparison", () => {
  const secret = "test_secret_key_123456789";
  const params = {
    code: "code123",
    shop: "test.myshopify.com",
    state: "nonce123",
    timestamp: "12345678",
  };

  const message = "code=code123&shop=test.myshopify.com&state=nonce123&timestamp=12345678";
  const hmac = createHmac("sha256", secret).update(message).digest("hex");

  const queryValid = { ...params, hmac };
  assert.equal(verifyShopifyHmac(queryValid, secret), true);

  const queryTampered = { ...params, code: "code_hacked", hmac };
  assert.equal(verifyShopifyHmac(queryTampered, secret), false);

  assert.equal(verifyShopifyHmac(queryValid, "wrong_secret"), false);
});

function createTestJwt(
  payloadObj: Record<string, unknown>,
  secret: string,
  headerObj = { alg: "HS256", typ: "JWT" },
): string {
  const headerB64 = Buffer.from(JSON.stringify(headerObj)).toString("base64url");
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const message = `${headerB64}.${payloadB64}`;
  const sigB64 = createHmac("sha256", secret).update(message).digest("base64url");
  return `${message}.${sigB64}`;
}

test("verifyShopifySessionToken validates App Bridge JWT and extracts shop", async () => {
  const apiKey = "test_api_key_123";
  const apiSecret = "test_api_secret_key_87654321_long_enough";
  const shop = "northwind.myshopify.com";
  const now = Math.floor(Date.now() / 1000);

  const jwt = createTestJwt(
    {
      iss: `https://${shop}/admin`,
      dest: `https://${shop}`,
      aud: apiKey,
      sub: "user_123",
      exp: now + 60,
      nbf: now - 5,
    },
    apiSecret,
  );

  const verified = await verifyShopifySessionToken(`Bearer ${jwt}`, apiKey, apiSecret);
  assert.equal(verified.shop, shop);
  assert.equal(verified.sub, "user_123");
});

test("verifyShopifySessionToken rejects invalid or expired JWTs", async () => {
  const apiKey = "test_api_key_123";
  const apiSecret = "test_api_secret_key_87654321_long_enough";
  const shop = "northwind.myshopify.com";
  const now = Math.floor(Date.now() / 1000);

  // Expired token
  const expiredJwt = createTestJwt(
    {
      iss: `https://${shop}/admin`,
      dest: `https://${shop}`,
      aud: apiKey,
      sub: "user_123",
      exp: now - 10,
    },
    apiSecret,
  );

  await assert.rejects(async () => {
    await verifyShopifySessionToken(`Bearer ${expiredJwt}`, apiKey, apiSecret);
  });

  // Invalid signature
  const tamperedJwt = createTestJwt(
    {
      iss: `https://${shop}/admin`,
      dest: `https://${shop}`,
      aud: apiKey,
      sub: "user_123",
      exp: now + 60,
    },
    "wrong_secret",
  );

  await assert.rejects(async () => {
    await verifyShopifySessionToken(`Bearer ${tamperedJwt}`, apiKey, apiSecret);
  });
});
