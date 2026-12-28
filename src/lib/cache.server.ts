// Bounded in-memory TTL cache for public, non-user-specific read data.
// Entries are tagged so writes can invalidate related reads immediately.
// Per-instance only: multi-instance production needs a shared cache (Redis/Upstash).
interface Entry<T> {
  value: T;
  expiresAt: number;
  tags: string[];
}

const store = new Map<string, Entry<unknown>>();
const MAX_ENTRIES = 500;

function evictExpired(now: number): void {
  for (const [key, entry] of store) {
    if (entry.expiresAt <= now) store.delete(key);
  }
  while (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

export async function cached<T>(
  key: string,
  ttlMs: number,
  tags: string[],
  loader: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expiresAt > now) return hit.value;
  const value = await loader();
  if (store.size >= MAX_ENTRIES) evictExpired(now);
  store.set(key, { value, expiresAt: now + ttlMs, tags });
  return value;
}

export function invalidateCache(...tags: string[]): void {
  if (tags.length === 0) return;
  for (const [key, entry] of store) {
    if (entry.tags.some((t) => tags.includes(t))) store.delete(key);
  }
}

export function cacheStats(): { entries: number } {
  return { entries: store.size };
}
