/**
 * Worth — External API Configuration
 *
 * Stage 5 uses three external services for live prices:
 *   - ExchangeRate-API → forex (USD/EUR/SAR/AED → EGP)
 *   - GoldAPI         → gold price per gram (USD)
 *   - CoinGecko       → crypto prices (no key needed)
 *
 * ─── Why we use env vars instead of hardcoding ───────────
 * API keys identify YOU to the service. If they live in code committed
 * to git, anyone who reads the repo can use up your free quota or get
 * you charged. So we read them from a `.env` file that is git-ignored —
 * the keys stay only on your machine.
 *
 * In Expo, any env var starting with `EXPO_PUBLIC_` is automatically
 * available at runtime via `process.env.EXPO_PUBLIC_*`. No extra
 * library needed (no react-native-dotenv etc).
 *
 * ─── Honest security caveat ───────────────────────────────
 * `EXPO_PUBLIC_*` vars get INLINED into the final app bundle at build
 * time. So at runtime a determined hacker who decompiles the .apk/.ipa
 * could extract them. For free-tier APIs that risk is tolerable —
 * worst case someone uses your monthly quota.
 *
 * For the Anthropic API (Stage 9) we will NOT use this pattern —
 * Claude is paid, and a leaked key = real money. That one goes
 * behind a Firebase Cloud Function instead, server-side.
 */

// process.env returns `string | undefined`. We default to '' so the
// app boots even if a key is missing — the missing-key error then
// fires later, only when something tries to use that key, with a
// helpful message.
const EXCHANGE_RATE_KEY = process.env.EXPO_PUBLIC_EXCHANGE_RATE_API_KEY ?? '';
const GOLD_KEY = process.env.EXPO_PUBLIC_GOLD_API_KEY ?? '';

/**
 * Throw a clear, beginner-friendly error if a key is empty.
 * Called lazily (only when a service actually tries to make a request)
 * so the dashboard can still render for non-price features.
 */
function requireKey(value: string, envName: string): string {
  if (!value) {
    throw new Error(
      `Missing ${envName}. ` +
      `Add it to your .env file in worth/, then restart Metro with: npx expo start --clear`
    );
  }
  return value;
}

export const apiConfig = {
  exchangeRate: {
    /** Use as: apiConfig.exchangeRate.key() — calling it triggers the missing-key check. */
    key: () => requireKey(EXCHANGE_RATE_KEY, 'EXPO_PUBLIC_EXCHANGE_RATE_API_KEY'),
    /** Base URL — endpoints are appended in priceService.ts */
    baseUrl: 'https://v6.exchangerate-api.com/v6',
  },
  gold: {
    key: () => requireKey(GOLD_KEY, 'EXPO_PUBLIC_GOLD_API_KEY'),
    baseUrl: 'https://www.goldapi.io/api',
  },
  coinGecko: {
    // No key required for the basic free endpoints
    baseUrl: 'https://api.coingecko.com/api/v3',
  },
};
