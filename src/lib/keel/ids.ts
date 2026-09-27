const HEX = "0123456789abcdef";
const PUBLIC = "abcdefghijkmnopqrstuvwxyz23456789";

function bytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  crypto.getRandomValues(out);
  return out;
}

export function id(prefix: string): string {
  const raw = bytes(12);
  let hex = "";
  for (const b of raw) hex += HEX[b >> 4] + HEX[b & 15];
  return `${prefix}_${hex}`;
}

export function publicId(len = 12): string {
  const raw = bytes(len);
  let out = "";
  for (const b of raw) out += PUBLIC[b % PUBLIC.length];
  return out;
}

export function visitorId(): string {
  return publicId(16);
}

const ID_RE = /^[a-z][a-z0-9_]{4,80}$/;
const PUBLIC_RE = /^[a-z0-9_]{8,40}$/;

export function assertId(value: string, label = "id"): string {
  if (!ID_RE.test(value)) throw new Error(`Invalid ${label}`);
  return value;
}

export function assertPublicId(value: string): string {
  if (!PUBLIC_RE.test(value)) throw new Error("Invalid bot id");
  return value;
}
