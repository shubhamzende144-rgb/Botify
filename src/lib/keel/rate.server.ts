const buckets = new Map<string, { start: number; hits: number }>();

export function takeToken(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now - current.start >= windowMs) {
    buckets.set(key, { start: now, hits: 1 });
    return true;
  }
  if (current.hits >= limit) return false;
  current.hits += 1;
  return true;
}
