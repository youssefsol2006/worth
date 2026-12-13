/**
 * Worth — Add Asset Screen (app/add-asset.tsx)
 *
 * Phase A. The form now adapts to the category so we can capture the
 * NATIVE holding (which lets values auto-update with live prices):
 *   - Gold        → weight in grams + karat
 *   - Cash/Forex  → amount + currency
 *   - Everything else → a manual EGP value
 *
 * On Save we send the right shape to addAsset(); the dashboard recomputes
 * the EGP value live from the price context.
 */

import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  ArrowLeftRight,
  Box,
  Car,
  CreditCard,
  Home,
  Sparkles,
  TrendingUp,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeColors } from '../constants/colors';
import { fontSize, fontWeight, radius, spacing } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  CURRENCIES,
  KARATS,
  valuationForCategory,
} from '../services/calculationService';
import { addAsset, AssetCategory, CATEGORY_META } from '../services/firestore';

const ICONS: Record<string, React.ComponentType<{ size: number; color: string }>> = {
  Home, Sparkles, CreditCard, ArrowLeftRight, Car, TrendingUp, Box,
};

/**
 * Format a number string with thousands separators AS THE USER TYPES,
 * so "1500000" shows as "1,500,000" — no counting zeros. Keeps up to
 * two decimals if the user types a dot. The Save logic strips the commas
 * again before parsing, so the stored value stays a clean number.
 */
function withThousands(text: string): string {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const [intRaw = '', ...rest] = cleaned.split('.');
  const intTrimmed = intRaw.replace(/^0+(?=\d)/, ''); // drop leading zeros
  const intFmt = intTrimmed ? Number(intTrimmed).toLocaleString('en-US') : '';
  const dec = rest.length ? '.' + rest.join('').slice(0, 2) : cleaned.endsWith('.') ? '.' : '';
  return intFmt + dec;
}

const CATEGORIES: AssetCategory[] = [
  'realEstate', 'gold', 'cash', 'forex', 'vehicles', 'investments', 'other',
];

export default function AddAsset() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // ─── Form state ────────────────────────────────────────
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory | null>(null);
  const [valueText, setValueText] = useState('');    // manual EGP
  const [weightText, setWeightText] = useState('');  // gold grams
  const [karat, setKarat] = useState<number>(21);    // gold karat (21k common in Egypt)
  const [amountText, setAmountText] = useState('');  // currency amount
  const [currency, setCurrency] = useState('USD');   // currency code
  const [meta, setMeta] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Which input mode does the picked category use?
  const mode = category ? valuationForCategory(category) : null;

  // When picking cash, default the currency to EGP; forex → USD.
  function pickCategory(cat: AssetCategory) {
    setCategory(cat);
    if (cat === 'cash') setCurrency('EGP');
    if (cat === 'forex') setCurrency('USD');
  }

  async function handleSave() {
    setError(null);
    if (!user) {
      setError('You need to be signed in. Please log in again.');
      return;
    }
    if (!name.trim()) {
      setError('Please give this asset a name.');
      return;
    }
    if (!category) {
      setError('Please pick a category.');
      return;
    }

    try {
      setSaving(true);

      if (mode === 'gold') {
        const grams = Number(weightText.replace(/,/g, ''));
        if (!Number.isFinite(grams) || grams <= 0) {
          setError('Please enter a weight in grams greater than 0.');
          setSaving(false);
          return;
        }
        await addAsset(user.uid, {
          name: name.trim(), category, valuation: 'gold',
          weightGrams: grams, karat, meta: meta.trim() || undefined,
        });
      } else if (mode === 'currency') {
        const amount = Number(amountText.replace(/,/g, ''));
        if (!Number.isFinite(amount) || amount <= 0) {
          setError('Please enter an amount greater than 0.');
          setSaving(false);
          return;
        }
        await addAsset(user.uid, {
          name: name.trim(), category, valuation: 'currency',
          amount, currency, meta: meta.trim() || undefined,
        });
      } else {
        const value = Number(valueText.replace(/,/g, ''));
        if (!Number.isFinite(value) || value <= 0) {
          setError('Please enter a value greater than 0.');
          setSaving(false);
          return;
        }
        await addAsset(user.uid, {
          name: name.trim(), category, valuation: 'manual',
          value, meta: meta.trim() || undefined,
        });
      }

      router.back();
    } catch (e: any) {
      setError("Couldn't save right now. Please try again.");
      console.warn('[addAsset]', e);
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.screen,
          { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.title}>Add an asset</Text>
          <Text style={styles.subtitle}>What do you own?</Text>
        </View>

        <View style={styles.form}>
          {/* Name */}
          <View style={styles.field}>
            <Text style={styles.label}>Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Maadi Apartment"
              placeholderTextColor={colors.textDim}
              autoCapitalize="words"
            />
          </View>

          {/* Category */}
          <View style={styles.field}>
            <Text style={styles.label}>Category</Text>
            <View style={styles.chips}>
              {CATEGORIES.map((cat) => {
                const cm = CATEGORY_META[cat];
                const Icon = ICONS[cm.iconName];
                const active = category === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => pickCategory(cat)}
                    style={[styles.chip, active && styles.chipActive]}
                    activeOpacity={0.75}
                  >
                    {Icon && <Icon size={16} color={active ? colors.gold : colors.textMuted} />}
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {cm.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* ── GOLD inputs ── */}
          {mode === 'gold' && (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>Weight (grams)</Text>
                <TextInput
                  style={styles.input}
                  value={weightText}
                  onChangeText={setWeightText}
                  placeholder="e.g. 42"
                  placeholderTextColor={colors.textDim}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>Karat</Text>
                <View style={styles.chips}>
                  {KARATS.map((k) => (
                    <TouchableOpacity
                      key={k}
                      onPress={() => setKarat(k)}
                      style={[styles.chip, karat === k && styles.chipActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, karat === k && styles.chipTextActive]}>
                        {k}k
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.hint}>Value updates live with the gold price.</Text>
              </View>
            </>
          )}

          {/* ── CURRENCY inputs ── */}
          {mode === 'currency' && (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>Amount</Text>
                <TextInput
                  style={styles.input}
                  value={amountText}
                  onChangeText={(t) => setAmountText(withThousands(t))}
                  placeholder="e.g. 3,200"
                  placeholderTextColor={colors.textDim}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>Currency</Text>
                <View style={styles.chips}>
                  {CURRENCIES.map((c) => (
                    <TouchableOpacity
                      key={c}
                      onPress={() => setCurrency(c)}
                      style={[styles.chip, currency === c && styles.chipActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, currency === c && styles.chipTextActive]}>
                        {c}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {currency !== 'EGP' && (
                  <Text style={styles.hint}>Value updates live with the exchange rate.</Text>
                )}
              </View>
            </>
          )}

          {/* ── MANUAL value ── */}
          {mode === 'manual' && (
            <View style={styles.field}>
              <Text style={styles.label}>Value (EGP)</Text>
              <TextInput
                style={styles.input}
                value={valueText}
                onChangeText={(t) => setValueText(withThousands(t))}
                placeholder="e.g. 1,500,000"
                placeholderTextColor={colors.textDim}
                keyboardType="numeric"
              />
              <Text style={styles.hint}>You set this value yourself (no live price).</Text>
            </View>
          )}

          {/* Details (optional) — for all modes */}
          {mode && (
            <View style={styles.field}>
              <Text style={styles.label}>Details (optional)</Text>
              <TextInput
                style={styles.input}
                value={meta}
                onChangeText={setMeta}
                placeholder="e.g. 150 m² · Maadi"
                placeholderTextColor={colors.textDim}
                autoCapitalize="sentences"
              />
            </View>
          )}

          {error && <Text style={styles.error}>{error}</Text>}

          <TouchableOpacity
            style={[styles.primaryBtn, saving && styles.primaryBtnDisabled]}
            activeOpacity={0.85}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <Text style={styles.primaryBtnText}>Save asset</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    screen: { flexGrow: 1, paddingHorizontal: spacing.xl },
    topBar: { flexDirection: 'row', justifyContent: 'flex-start' },
    iconBtn: {
      width: 40, height: 40, borderRadius: radius.full,
      backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    },
    titleBlock: { marginTop: spacing.xl, marginBottom: spacing.xl },
    title: { color: colors.text, fontSize: fontSize.display, fontWeight: fontWeight.extrabold },
    subtitle: { color: colors.textMuted, fontSize: fontSize.body, marginTop: spacing.xs },
    form: { gap: spacing.lg },
    field: { gap: spacing.sm },
    label: {
      color: colors.textMuted, fontSize: fontSize.caption, fontWeight: fontWeight.semibold,
      letterSpacing: 0.5, textTransform: 'uppercase',
    },
    input: {
      backgroundColor: colors.surface, borderRadius: radius.md,
      paddingHorizontal: spacing.md, paddingVertical: spacing.md,
      color: colors.text, fontSize: fontSize.body,
      borderWidth: 1, borderColor: colors.divider,
    },
    hint: { color: colors.textDim, fontSize: fontSize.caption },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
      paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
      borderRadius: radius.full, backgroundColor: colors.surface,
      borderWidth: 1, borderColor: colors.divider,
    },
    chipActive: { backgroundColor: colors.goldGlow, borderColor: colors.gold },
    chipText: { color: colors.textMuted, fontSize: fontSize.caption, fontWeight: fontWeight.semibold },
    chipTextActive: { color: colors.gold },
    error: { color: colors.loss, fontSize: fontSize.caption, marginTop: -spacing.sm },
    primaryBtn: {
      backgroundColor: colors.gold, paddingVertical: spacing.lg,
      borderRadius: radius.lg, alignItems: 'center', marginTop: spacing.sm,
    },
    primaryBtnDisabled: { opacity: 0.6 },
    primaryBtnText: { color: colors.bg, fontSize: fontSize.body, fontWeight: fontWeight.bold },
  });
}
