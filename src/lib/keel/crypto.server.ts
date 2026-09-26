import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Sql } from "@/lib/db";
import { AppError } from "./errors";

async function keyBytes(db: Sql): Promise<Buffer> {
  const env = process.env.ENCRYPTION_KEY?.trim();
  if (env) {
    const buf = Buffer.from(env, "base64");
    if (buf.length !== 32) throw new AppError("Server encryption is misconfigured");
    return buf;
  }
  const rows = await db<{ key_b64: string }>`select key_b64 from vault_meta where id = 1`;
  if (rows[0]?.key_b64) return Buffer.from(rows[0].key_b64, "base64");
  const fresh = randomBytes(32).toString("base64");
  await db`
    insert into vault_meta (id, key_b64) values (1, ${fresh})
    on conflict (id) do nothing
  `;
  const again = await db<{ key_b64: string }>`select key_b64 from vault_meta where id = 1`;
  const stored = again[0]?.key_b64;
  if (!stored) throw new AppError("Could not open the credential vault");
  return Buffer.from(stored, "base64");
}

export async function encryptJson(db: Sql, value: unknown): Promise<string> {
  const key = await keyBytes(db);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(value), "utf8")),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export async function decryptJson<T>(db: Sql, ciphertext: string): Promise<T> {
  const key = await keyBytes(db);
  const buf = Buffer.from(ciphertext, "base64");
  if (buf.length < 29) throw new AppError("Stored credentials are unreadable");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const enc = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  return JSON.parse(plain) as T;
}
