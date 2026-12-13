/**
 * Worth — Calculation Service
 *
 * Turns an asset into its current value in EGP, using live prices.
 * This file holds ALL the money math so it lives in exactly one place.
 *
 * Three kinds of asset (see Valuation in firestore.ts):
 *   - manual:   value is whatever EGP the user typed (real estate, cars…)
 *   - gold:     grams × purity × live gold price
 *   - currency: amount × live exchange rate (currency → EGP)
 */

import { Asset, AssetCategory, Valuation } from './firestore';
import { PriceContext } from './priceService';

// Gold purity by karat (24k is pure). From SPEC.md.
const PURITY: Record<number, number> = {
  24: 1.0,
  21: 0.875,
  18: 0.75,
  14: 0.583,
};

// Currencies Egyptians commonly hold. EGP included so "cash" can be local.
export const CURRENCIES = ['EGP', 'USD', 'EUR', 'GBP', 'SAR', 'AED', 'KWD'];
export const KARATS = [24, 21, 18, 14];

/**
 * Which valuation method a category uses by default.
 *   gold          → gold
 *   cash / forex  → currency
 *   everything else → manual (user types EGP)
 */
export function valuationForCategory(category: AssetCategory): Valuation {
  if (category === 'gold') return 'gold';
  if (category === 'cash' || category === 'forex') return 'currency';
  return 'manual';
}

/**
 * The core function: how much is this asset worth in EGP right now?
 * `ctx` may be null (prices still loading) — in that case we fall back to
 * the stored `value` (or 0) so the UI never crashes.
 */
export function computeAssetEgp(asset: Asset, ctx: PriceContext | null): number {
  const valuation = asset.valuation ?? 'manual';

  if (valuation === 'gold') {
    if (!ctx || !asset.weightGrams || !asset.karat) return asset.value ?? 0;
    const purity = PURITY[asset.karat] ?? 1;
    const egpPerGram = ctx.goldGram24kUsd * purity * ctx.usdRates.EGP;
    // If gold price failed to load (0), fall back to stored value.
    return egpPerGram > 0 ? asset.weightGrams * egpPerGram : asset.value ?? 0;
  }

  if (valuation === 'currency') {
    if (!ctx || asset.amount == null || !asset.currency) return asset.value ?? 0;
    const perUsd = ctx.usdRates[asset.currency]; // units of currency per 1 USD
    if (!perUsd) return asset.value ?? 0;
    // amount in C → EGP:  amount × (EGP-per-USD ÷ C-per-USD)
    return asset.amount * (ctx.usdRates.EGP / perUsd);
  }

  // manual
  return asset.value ?? 0;
}

/**
 * A short human label for the asset's native holding, for the list row.
 * e.g. "42 g · 21k gold"  or  "3,200 USD". Null when there's nothing extra
 * to show (manual assets just use their own meta/category).
 */
export function nativeLabel(asset: Asset): string | null {
  const valuation = asset.valuation ?? 'manual';
  if (valuation === 'gold' && asset.weightGrams) {
    return `${asset.weightGrams} g · ${asset.karat}k gold`;
  }
  if (valuation === 'currency' && asset.amount != null) {
    return `${asset.amount.toLocaleString('en-US')} ${asset.currency}`;
  }
  return null;
}
