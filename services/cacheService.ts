/**
 * Worth — Cache Service
 *
 * A tiny, generic "remember this for a while" helper built on AsyncStorage
 * (the phone's local key/value storage). Any service can use it to avoid
 * hammering an external API.
 *
 * The whole idea, in one sentence:
 *   "Save a value with the time it was saved. Next time, only reuse it if
 *    it's still fresh enough — otherwise treat it as missing."
 *
 * This is what keeps us under the GoldAPI 100-requests/month limit and
 * makes the app feel instant (reading from the phone is far faster than
 * a network round-trip).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// What we actually store: the value PLUS when we saved it.
type CacheEntry<T> = {
  value: T;
  savedAt: number; // milliseconds since 1970 (Date.now())
};

/**
 * Read a cached value — but ONLY if it's younger than maxAgeMs.
 * Returns null on: no cache, stale cache, or corrupt cache (a "miss").
 * The caller treats null as "go fetch fresh data."
 *
 * @param key       unique name for this cached thing, e.g. 'worth.cache.usdRates'
 * @param maxAgeMs  how long the value stays "fresh", in milliseconds
 */
export async function readCache<T>(key: string, maxAgeMs: number): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null; // nothing saved yet

    const entry = JSON.parse(raw) as CacheEntry<T>;
    const ageMs = Date.now() - entry.savedAt;

    if (ageMs > maxAgeMs) return null; // too old → pretend it's not there
    return entry.value;                // still fresh → reuse it
  } catch {
    // Corrupt/unreadable cache → treat as a miss rather than crashing.
    return null;
  }
}

/**
 * Save a value with the current timestamp stamped on it.
 */
export async function writeCache<T>(key: string, value: T): Promise<void> {
  const entry: CacheEntry<T> = { value, savedAt: Date.now() };
  await AsyncStorage.setItem(key, JSON.stringify(entry));
}
