/**
 * Worth — Firestore service layer (assets)
 *
 * All Firestore reads/writes for the assets feature live in this file.
 * Screens never import `firebase/firestore` directly — they call the
 * functions exported here. Why?
 *   - One place to fix things if the schema or queries change
 *   - Easier to read in screens (no Firebase noise mixed with UI)
 *   - Easier to swap in mocks later if we add tests
 *
 * Data shape (per asset doc):
 *   users/{uid}/assets/{autoId} = {
 *     name:      string         e.g. "Maadi Apartment"
 *     category:  AssetCategory  e.g. "realEstate"
 *     value:     number         current value in EGP
 *     meta:      string?        free-text detail e.g. "150 m²"
 *     createdAt: Timestamp      Firestore server time on create
 *     updatedAt: Timestamp      Firestore server time on last write
 *   }
 *
 * Security: the Firestore rules in firestore.rules already enforce
 * that a user can ONLY read/write under users/{their own uid}/...
 * So even though we pass `uid` in to these functions, the server
 * would reject any cross-user attempt.
 */

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';

// ─── Category catalogue ────────────────────────────────────
// The 7 asset categories from DESIGN.md / SPEC.md.
// Each one carries its own Lucide icon name and color token key
// (we look these up at render time in screens that need to draw it).
export type AssetCategory =
  | 'realEstate'
  | 'gold'
  | 'cash'
  | 'forex'
  | 'vehicles'
  | 'investments'
  | 'other';

export const CATEGORY_META: Record<
  AssetCategory,
  { label: string; iconName: string; colorKey: string }
> = {
  realEstate:  { label: 'Real Estate',      iconName: 'Home',          colorKey: 'allocReal' },
  gold:        { label: 'Gold',             iconName: 'Sparkles',      colorKey: 'allocGold' },
  cash:        { label: 'Cash & Bank',      iconName: 'CreditCard',    colorKey: 'allocCash' },
  forex:       { label: 'Foreign Currency', iconName: 'ArrowLeftRight', colorKey: 'allocForex' },
  vehicles:    { label: 'Vehicles',         iconName: 'Car',           colorKey: 'allocVehicle' },
  investments: { label: 'Investments',      iconName: 'TrendingUp',    colorKey: 'allocInvest' },
  other:       { label: 'Other',            iconName: 'Box',           colorKey: 'allocOther' },
};

// How an asset's EGP value is worked out:
//   'manual'   → user typed an EGP value (real estate, cars, etc.) → use `value`
//   'gold'     → value = weightGrams × purity × live gold price
//   'currency' → value = amount × live exchange rate (currency → EGP)
export type Valuation = 'manual' | 'gold' | 'currency';

// ─── Asset type used everywhere in the app ─────────────────
export type Asset = {
  id: string;                // Firestore doc id
  name: string;
  category: AssetCategory;
  valuation?: Valuation;     // missing = 'manual' (keeps old assets working)
  value?: number;            // EGP — used for manual assets (and as a fallback)
  meta?: string;

  // gold assets
  weightGrams?: number;
  karat?: number;            // 24 | 21 | 18 | 14

  // currency / cash assets
  amount?: number;
  currency?: string;         // 'EGP' | 'USD' | 'EUR' | ...

  createdAt?: Timestamp;     // optional because freshly-created docs
  updatedAt?: Timestamp;     // briefly have null timestamps client-side
};

// ─── Path helper ───────────────────────────────────────────
// Centralise the path string so a typo can't sneak into multiple files.
function assetsCollection(uid: string) {
  return collection(db, 'users', uid, 'assets');
}

// ─── READ: subscribe to live updates ───────────────────────
/**
 * Subscribe to the current user's assets. The callback fires:
 *   - once immediately with whatever's currently in Firestore
 *   - again every time an asset is added/updated/deleted (from any device)
 *
 * Returns an `unsubscribe` function. CALL THIS in useEffect's cleanup
 * so we don't leak listeners when the screen unmounts.
 *
 * Newest assets come first (orderBy createdAt desc).
 */
export function subscribeToAssets(
  uid: string,
  onChange: (assets: Asset[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(assetsCollection(uid), orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const assets: Asset[] = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...(doc.data() as Omit<Asset, 'id'>),
      }));
      onChange(assets);
    },
    (err) => {
      // Firestore wraps errors in a FirestoreError — keep the contract
      // simple by re-throwing as a plain Error for callers.
      if (onError) onError(err);
      else console.warn('[subscribeToAssets]', err);
    },
  );
}

// The fields a screen can send when creating/updating an asset.
// Everything except name+category is optional — we only write what's given
// (Firestore rejects `undefined`, so we strip them below).
export type AssetInput = {
  name: string;
  category: AssetCategory;
  valuation?: Valuation;
  value?: number;
  meta?: string;
  weightGrams?: number;
  karat?: number;
  amount?: number;
  currency?: string;
};

// Build a clean object with only the defined fields (no `undefined`).
function cleanAssetData(data: AssetInput): Record<string, unknown> {
  const out: Record<string, unknown> = {
    name: data.name,
    category: data.category,
    valuation: data.valuation ?? 'manual',
    meta: data.meta ?? '',
  };
  if (data.value != null) out.value = data.value;
  if (data.weightGrams != null) out.weightGrams = data.weightGrams;
  if (data.karat != null) out.karat = data.karat;
  if (data.amount != null) out.amount = data.amount;
  if (data.currency) out.currency = data.currency;
  return out;
}

// ─── CREATE: add a new asset ───────────────────────────────
/**
 * Add a new asset for the given user. Firestore generates the doc id.
 * `createdAt` and `updatedAt` are stamped server-side so clients with
 * skewed clocks can't pollute the ordering.
 */
export async function addAsset(uid: string, data: AssetInput): Promise<string> {
  const docRef = await addDoc(assetsCollection(uid), {
    ...cleanAssetData(data),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

// ─── UPDATE: edit an existing asset ────────────────────────
export async function updateAsset(
  uid: string,
  assetId: string,
  data: AssetInput,
): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'assets', assetId), {
    ...cleanAssetData(data),
    updatedAt: serverTimestamp(),
  });
}

// ─── DELETE: remove an asset ───────────────────────────────
export async function deleteAsset(uid: string, assetId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'assets', assetId));
}
