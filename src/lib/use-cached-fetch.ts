/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-03 19:48:24
 * @LastEditTime: 2026-12-03 19:48:25
 * @LastEditors: didan
 */
import { useEffect, useState } from "react";

type Entry = { at: number; data: unknown; promise?: Promise<unknown> };
const cache = new Map<string, Entry>();
const DEFAULT_TTL = 30_000;
const inflight = new Map<string, Promise<unknown>>();

export function peekCache<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > DEFAULT_TTL) return null;
  return hit.data as T;
}

export async function fetchCached<T>(key: string, url: string, ttl = DEFAULT_TTL): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;

  const ongoing = inflight.get(key);
  if (ongoing) return ongoing as Promise<T>;

  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, promise);
  return promise as Promise<T>;
}

export function invalidate(key: string) {
  cache.delete(key);
}

export function useCachedData<T>(key: string | null, url: string | null, ttl = DEFAULT_TTL) {
  const [data, setData] = useState<T | null>(() => (key ? peekCache<T>(key) : null));
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!key || !url) return;
    const fresh = peekCache<T>(key);
    if (fresh) {
      setData(fresh);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchCached<T>(key, url, ttl)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [key, url, ttl]);

  return { data, loading, setData };
}