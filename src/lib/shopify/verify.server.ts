import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "../keel/errors.ts";

const SHOP_REGEX = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

/**
 * Validates and normalizes a shop domain.
 * Throws AppError if format is invalid.
 */
export function validateShopDomain(rawShop: string): string {
  const shop = String(rawShop ?? "").trim().toLowerCase();
  if (!SHOP_REGEX.test(shop)) {
    throw new AppError("Invalid shop domain format. Use store.myshopify.com");
  }
  return shop;
}

/**
 * Validates that an OAuth callback timestamp is reasonably fresh (within maxAgeSeconds).
 */
export function verifyTimestamp(timestamp: string | number | undefined, maxAgeSeconds = 300): boolean {
  if (!timestamp) return false;
  const ts = typeof timestamp === "number" ? timestamp : parseInt(String(timestamp), 10);
  if (Number.isNaN(ts) || ts <= 0) return false;
  const now = Math.floor(Date.now() / 1000);
  return Math.abs(now - ts) <= maxAgeSeconds;
}

/**
 * Verifies Shopify OAuth HMAC signature using timing-safe comparison.
 */
export function verifyShopifyHmac(query: Record<string, string>, secret: string): boolean {
  if (!secret) return false;
  const { hmac, _signature, ...params } = query;
  if (!hmac) return false;

  const message = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  const computedHex = createHmac("sha256", secret).update(message).digest("hex");

  try {
    const computedBuf = Buffer.from(computedHex, "utf8");
    const hmacBuf = Buffer.from(hmac, "utf8");
    if (computedBuf.length !== hmacBuf.length) return false;
    return timingSafeEqual(computedBuf, hmacBuf);
  } catch {
    return false;
  }
}

export type VerifiedShopifySession = {
  shop: string;
  sub: string;
};

/**
 * Cryptographically verifies a Shopify App Bridge Session Token (JWT).
 * Uses Node native crypto (HS256) with timing-safe comparison.
 * Extracts verified shop domain from the `dest` claim.
 */
export async function verifyShopifySessionToken(
  bearerToken: string,
  apiKey: string,
  apiSecret: string,
): Promise<VerifiedShopifySession> {
  if (!bearerToken || !apiKey || !apiSecret) {
    throw new AppError("Missing session token or app credentials", 401);
  }

  const token = bearerToken.replace(/^Bearer\s+/i, "").trim();
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new AppError("Invalid JWT token format", 401);
  }

  const [headerB64, payloadB64, signatureB64] = parts;

  // 1. Verify HS256 HMAC Signature
  const signedContent = `${headerB64}.${payloadB64}`;
  const expectedSigB64 = createHmac("sha256", apiSecret)
    .update(signedContent)
    .digest("base64url");

  try {
    const sigBuf = Buffer.from(signatureB64, "utf8");
    const expectedBuf = Buffer.from(expectedSigB64, "utf8");
    if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
      throw new AppError("Invalid session token signature", 401);
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("Invalid session token signature", 401);
  }

  // 2. Decode and Validate Payload
  let payload: Record<string, unknown>;
  try {
    const jsonStr = Buffer.from(payloadB64, "base64url").toString("utf8");
    payload = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    throw new AppError("Malformed session token payload", 401);
  }

  // 3. Verify Audience
  const aud = String(payload.aud ?? "");
  if (aud !== apiKey) {
    throw new AppError("JWT audience mismatch", 401);
  }

  // 4. Verify Expiration & Not Before
  const now = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp ?? 0);
  const nbf = Number(payload.nbf ?? 0);
  if (exp && now >= exp) {
    throw new AppError("Session token has expired", 401);
  }
  if (nbf && now < nbf) {
    throw new AppError("Session token is not yet valid", 401);
  }

  // 5. Extract and Validate dest (Shop Domain)
  const dest = String(payload.dest ?? "");
  if (!dest) throw new AppError("JWT missing dest claim", 401);

  const destUrl = new URL(dest);
  const shop = validateShopDomain(destUrl.hostname);

  const iss = String(payload.iss ?? "");
  const expectedIss = `https://${shop}/admin`;
  if (iss !== expectedIss && !iss.endsWith(`/${shop}/admin`)) {
    throw new AppError("JWT issuer mismatch", 401);
  }

  return {
    shop,
    sub: String(payload.sub ?? ""),
  };
}
