import type { StreamSource } from "../modules/baseModule";
import type { ResolutionMode } from "../resolvers/resolveStream";

const MAX_CACHE_ENTRIES = 100;
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface ResolverCacheEntry {
  key: string;
  mode: ResolutionMode;
  targetUrl: string;
  streams: StreamSource[];
  cachedAt: number;
}

const entries = new Map<string, ResolverCacheEntry>();
const listeners = new Set<() => void>();

export function subscribeResolverCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

function cacheKey(mode: ResolutionMode, targetUrl: string): string {
  return `${mode}:${targetUrl}`;
}

export function getCachedResolution(
  mode: ResolutionMode,
  targetUrl: string
): StreamSource[] | undefined {
  const key = cacheKey(mode, targetUrl);
  const entry = entries.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.cachedAt > CACHE_TTL_MS) {
    entries.delete(key);
    return undefined;
  }
  return entry.streams.map((stream) => ({
    ...stream,
    headers: stream.headers ? { ...stream.headers } : undefined,
  }));
}

export function cacheResolution(
  mode: ResolutionMode,
  targetUrl: string,
  streams: StreamSource[]
): void {
  if (streams.length === 0) return;
  const key = cacheKey(mode, targetUrl);
  entries.delete(key);
  entries.set(key, {
    key,
    mode,
    targetUrl,
    streams: streams.map((stream) => ({
      ...stream,
      headers: stream.headers ? { ...stream.headers } : undefined,
    })),
    cachedAt: Date.now(),
  });
  while (entries.size > MAX_CACHE_ENTRIES) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey === undefined) break;
    entries.delete(oldestKey);
  }
  notifyListeners();
}

export function getResolverCacheEntries(): ResolverCacheEntry[] {
  for (const entry of entries.values()) {
    if (Date.now() - entry.cachedAt > CACHE_TTL_MS) entries.delete(entry.key);
  }
  return Array.from(entries.values()).map((entry) => ({
    ...entry,
    streams: entry.streams.map((stream) => ({
      ...stream,
      headers: stream.headers ? { ...stream.headers } : undefined,
    })),
  }));
}

export function clearResolverCache(): void {
  entries.clear();
  notifyListeners();
}
