/**
 * Worth — Price Service
 *
 * Fetches live prices from external APIs (NOT Firebase):
 *   - Exchange rates  → ExchangeRate-API
 *   - Gold price      → GoldAPI            (added later)
 *   - Crypto          → CoinGecko          (added later)
 *
 * This file only KNOWS HOW TO FETCH. It doesn't cache and it doesn't do
 * net-worth math — those are separate services (cacheService,
 * calculationService) so each file has one clear job.
 *
 * Why the keys come from process.env:
 *   Expo exposes any variable that starts with EXPO_PUBLIC_ to the app at
 *   runtime via process.env. They live in `.env` (git-ignored). If you
 *   change `.env`, restart Metro with `npx expo start --clear` or the app
 *   won't see the new value.
 */

import { readCache, writeCache } from './cacheService';

// Read the key once at module load. (undefined if .env wasn't picked up.)
const EXCHANGE_API_KEY = process.env.EXPO_PUBLIC_EXCHANGE_RATE_API_KEY;

// Where we store cached rates, and how long they stay "fresh".
// Exchange rates barely move within an hour, so 1 hour is plenty and
// keeps our API calls tiny.
const RATES_CACHE_KEY = 'worth.cache.usdRates';
const ONE_HOUR_MS = 60 * 60 * 1000;

// Gold: key + cache. GoldAPI free tier is only 100 calls/month, so we
// cache for 12 hours (gold barely moves intraday) → ~2 calls/day max.
const GOLD_API_KEY = process.env.EXPO_PUBLIC_GOLD_API_KEY;
const GOLD_CACHE_KEY = 'worth.cache.goldGram24kUsd';
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

/**
 * A map of currency code → how many of that currency 1 USD buys.
 * Example: { EGP: 48.5, EUR: 0.92, SAR: 3.75, ... }
 * So "1 USD = 48.5 EGP", "1 USD = 0.92 EUR", etc.
 */
export type UsdRates = Record<string, number>;

/**
 * Fetch every exchange rate with USD as the base, in ONE call.
 *
 * Why USD-base and not EGP-base? Because from a single USD-based snapshot
 * we can derive ANY currency → EGP later with simple math:
 *   EUR → EGP  =  (USD→EGP) / (USD→EUR)
 * That means one network call covers all the foreign-currency assets a
 * user might have — efficient, and kind to the free-tier quota.
 *
 * Endpoint shape:
 *   https://v6.exchangerate-api.com/v6/<KEY>/latest/USD
 * Success response (trimmed):
 *   { "result": "success", "conversion_rates": { "EGP": 48.5, "EUR": 0.92, ... } }
 */
export async function fetchUsdRates(): Promise<UsdRates> {
  if (!EXCHANGE_API_KEY) {
    // Most common cause: edited .env but didn't restart with --clear.
    throw new Error(
      'Missing ExchangeRate-API key. Check worth/.env and restart with: npx expo start --clear',
    );
  }

  const url = `https://v6.exchangerate-api.com/v6/${EXCHANGE_API_KEY}/latest/USD`;
  const response = await fetch(url);
  const data = await response.json();

  // ExchangeRate-API always returns a "result" field. If it's not
  // "success", the body has an "error-type" telling us why
  // (e.g. "invalid-key", "inactive-account", "quota-reached").
  if (data.result !== 'success') {
    throw new Error(`ExchangeRate-API error: ${data['error-type'] ?? 'unknown'}`);
  }

  return data.conversion_rates as UsdRates;
}

/**
 * The CACHED version of fetchUsdRates — this is what the rest of the app
 * should actually call. It checks the local cache first and only hits the
 * network if the cache is empty or stale.
 *
 * Watch your Metro terminal when you reload the app:
 *   - First load of the hour → "rates FROM NETWORK"
 *   - Reloads within the hour → "rates FROM CACHE"  (no API call spent)
 */
export async function getUsdRatesCached(): Promise<UsdRates> {
  // 1. Try the cache first.
  const cached = await readCache<UsdRates>(RATES_CACHE_KEY, ONE_HOUR_MS);
  if (cached) {
    console.log('[priceService] rates FROM CACHE (no API call)');
    return cached;
  }

  // 2. Cache miss or stale → fetch fresh, then save it for next time.
  console.log('[priceService] rates FROM NETWORK (fetching fresh)');
  const fresh = await fetchUsdRates();
  await writeCache(RATES_CACHE_KEY, fresh);
  return fresh;
}

/**
 * Convenience: just give me how many EGP one US dollar is worth right now.
 * Uses the cached rates so repeated calls don't spend API quota.
 */
export async function getUsdToEgp(): Promise<number> {
  const rates = await getUsdRatesCached();
  return rates.EGP;
}

// ─── GOLD (GoldAPI) ────────────────────────────────────────
/**
 * Fetch the price of ONE GRAM of 24k gold, in USD, from GoldAPI.
 * GoldAPI conveniently returns per-gram prices directly (price_gram_24k),
 * so we don't have to convert from troy ounces ourselves.
 *
 * Endpoint: GET https://www.goldapi.io/api/XAU/USD
 * Header:   x-access-token: <your goldapi key>
 */
export async function fetchGoldGram24kUsd(): Promise<number> {
  if (!GOLD_API_KEY) {
    throw new Error(
      'Missing GoldAPI key. Check worth/.env and restart with: npx expo start --clear',
    );
  }

  const response = await fetch('https://www.goldapi.io/api/XAU/USD', {
    headers: {
      'x-access-token': GOLD_API_KEY,
      'Content-Type': 'application/json',
    },
  });
  const data = await response.json();

  if (typeof data?.price_gram_24k !== 'number') {
    // GoldAPI puts an "error" field in the body when something's wrong
    // (bad key, quota reached, etc.).
    throw new Error(`GoldAPI error: ${data?.error ?? 'unexpected response'}`);
  }

  return data.price_gram_24k;
}

/** Cached version — safe to call often; only spends quota every 12 hours. */
export async function getGoldGram24kUsdCached(): Promise<number> {
  const cached = await readCache<number>(GOLD_CACHE_KEY, TWELVE_HOURS_MS);
  if (cached != null) {
    console.log('[priceService] gold FROM CACHE (no API call)');
    return cached;
  }
  console.log('[priceService] gold FROM NETWORK (fetching fresh)');
  const fresh = await fetchGoldGram24kUsd();
  await writeCache(GOLD_CACHE_KEY, fresh);
  return fresh;
}

// ─── PRICE CONTEXT ─────────────────────────────────────────
/**
 * Everything the calculation layer needs to value any asset in EGP:
 *   - usdRates:        USD → every currency (to convert cash/forex)
 *   - goldGram24kUsd:  price of 1g of 24k gold in USD (to value gold)
 */
export type PriceContext = {
  usdRates: UsdRates;
  goldGram24kUsd: number;
};

/**
 * Load the full price context (rates + gold) in one go. Resilient: if the
 * gold call fails (e.g. quota), we still return the rates so cash/forex
 * assets keep working — gold assets just fall back to their stored value.
 */
export async function getPriceContextCached(): Promise<PriceContext> {
  const usdRates = await getUsdRatesCached();

  let goldGram24kUsd = 0;
  try {
    goldGram24kUsd = await getGoldGram24kUsdCached();
  } catch (err) {
    console.warn('[priceService] gold unavailable, continuing without it:', err);
  }

  return { usdRates, goldGram24kUsd };
}
