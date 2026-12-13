/**
 * Worth — Dashboard Screen
 *
 * The home screen. Shows:
 *   - Big gold net worth number (real, summed from Firestore)
 *   - Smooth gold line chart (still placeholder — needs history, Stage 6+)
 *   - Allocation breakdown bar + legend (derived from real categories)
 *   - Asset list (live from Firestore via onSnapshot)
 *   - FAB (+ button) → opens Add Asset screen
 *
 * Stage 4c — net worth, allocation, and the asset list are now LIVE.
 * The change pill ("+3.2% this month") and the chart line are visual
 * placeholders until Stage 5 lands historical price snapshots.
 */

import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { signOut } from 'firebase/auth';
import {
  ArrowLeftRight,
  Box,
  Car,
  CreditCard,
  Home,
  LogOut,
  Moon,
  Plus,
  Sparkles,
  Sun,
  TrendingUp,
  Trash2,
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { ThemeColors } from '../constants/colors';
import { fontSize, fontWeight, radius, spacing } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { auth } from '../services/firebase';
import {
  Asset,
  AssetCategory,
  CATEGORY_META,
  deleteAsset,
  subscribeToAssets,
} from '../services/firestore';
import { getPriceContextCached, PriceContext } from '../services/priceService';
import { computeAssetEgp, nativeLabel } from '../services/calculationService';

// ────────────────────────────────────────────────────────────
// Icon lookup (category iconName → Lucide component)
// Kept in the screen because services/ shouldn't depend on React.
// ────────────────────────────────────────────────────────────
const ICONS: Record<string, React.ComponentType<{ size: number; color: string; strokeWidth?: number }>> = {
  Home,
  Sparkles,
  CreditCard,
  ArrowLeftRight,
  Car,
  TrendingUp,
  Box,
};

// ────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────
function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/**
 * Group assets by category, sum each, compute % of total. Returns
 * the slices ordered largest first so the bar reads naturally.
 */
type AllocationSlice = {
  category: AssetCategory;
  label: string;
  percent: number;
  colorKey: keyof ThemeColors;
};
function computeAllocation(items: { category: AssetCategory; egp: number }[]): AllocationSlice[] {
  const totals = new Map<AssetCategory, number>();
  let grand = 0;
  for (const it of items) {
    totals.set(it.category, (totals.get(it.category) ?? 0) + it.egp);
    grand += it.egp;
  }
  if (grand === 0) return [];
  return Array.from(totals.entries())
    .map(([cat, sum]) => ({
      category: cat,
      label: CATEGORY_META[cat].label,
      percent: Math.round((sum / grand) * 100),
      colorKey: CATEGORY_META[cat].colorKey as keyof ThemeColors,
    }))
    .sort((a, b) => b.percent - a.percent);
}

// ────────────────────────────────────────────────────────────
// MAIN SCREEN
// ────────────────────────────────────────────────────────────
export default function DashboardScreen() {
  const { colors, mode, toggle } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const styles = makeStyles(colors);

  // ─── Live asset list from Firestore ──────────────────
  // We start with `null` instead of `[]` so we can tell "loading" apart
  // from "loaded and the user genuinely has 0 assets" (different UI states).
  const [assets, setAssets] = useState<Asset[] | null>(null);

  useEffect(() => {
    // The AuthGate guarantees user is non-null on this screen, but
    // the hook still has to handle the brief moment before user is set.
    if (!user) return;

    const unsubscribe = subscribeToAssets(
      user.uid,
      (next) => setAssets(next),
      (err) => {
        console.warn('[dashboard subscribeToAssets]', err);
        setAssets([]); // fall back to empty rather than spin forever
      },
    );
    // Cleanup: tear down the listener when the user logs out or
    // the screen unmounts, so we don't leak a Firestore connection.
    return unsubscribe;
  }, [user]);

  // ─── Live prices (rates + gold) ──────────────────────
  const [priceCtx, setPriceCtx] = useState<PriceContext | null>(null);
  useEffect(() => {
    getPriceContextCached()
      .then(setPriceCtx)
      .catch((err) => console.warn('[dashboard price context]', err));
  }, []);

  // ─── Delete with "Undo" (Gmail / iOS-recents style) ──
  // Swipe a row → tap Delete → it vanishes instantly and a toast shows for
  // 4 seconds. If you don't tap Undo, we commit the delete to Firestore.
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const deleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function commitDelete(id: string) {
    if (user) deleteAsset(user.uid, id).catch((e) => console.warn('[deleteAsset]', e));
  }

  function startDelete(id: string, name: string) {
    // If a delete is already pending, commit it now before starting a new one.
    if (pendingDelete && deleteTimer.current) {
      clearTimeout(deleteTimer.current);
      commitDelete(pendingDelete.id);
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setPendingDelete({ id, name });
    deleteTimer.current = setTimeout(() => {
      commitDelete(id);
      setPendingDelete(null);
      deleteTimer.current = null;
    }, 4000);
  }

  function undoDelete() {
    if (deleteTimer.current) clearTimeout(deleteTimer.current);
    deleteTimer.current = null;
    Haptics.selectionAsync().catch(() => {});
    setPendingDelete(null);
  }

  // ─── Derived values (each asset valued live in EGP) ──
  // Hide the row that's pending deletion so the total updates instantly.
  const safeAssets = (assets ?? []).filter((a) => a.id !== pendingDelete?.id);
  const priced = safeAssets.map((a) => ({ asset: a, egp: computeAssetEgp(a, priceCtx) }));
  const totalNetWorth = priced.reduce((sum, p) => sum + p.egp, 0);
  const allocation = computeAllocation(
    priced.map((p) => ({ category: p.asset.category, egp: p.egp })),
  );
  const hasAssets = safeAssets.length > 0;

  /**
   * Sign the user out of Firebase. The auth-state gate auto-bounces
   * to '/' once the session clears.
   */
  function handleLogout() {
    Alert.alert(
      'Log out?',
      'You can log back in anytime.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log out', style: 'destructive', onPress: () => signOut(auth) },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Top bar: avatar + theme toggle + log out ──────── */}
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {user?.email?.[0]?.toUpperCase() ?? 'W'}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <Pressable style={styles.iconBtn} onPress={toggle}>
              {mode === 'dark'
                ? <Sun  size={18} color={colors.textMuted} />
                : <Moon size={18} color={colors.textMuted} />}
            </Pressable>
            <Pressable
              style={[styles.iconBtn, { backgroundColor: colors.goldGlow }]}
              onPress={() => router.push('/ai')}
              accessibilityLabel="Worth AI"
            >
              <Sparkles size={18} color={colors.gold} />
            </Pressable>
            <Pressable style={styles.iconBtn} onPress={handleLogout} accessibilityLabel="Log out">
              <LogOut size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>

        {/* ─── Hero: Net worth number ────────────────────────── */}
        <View style={styles.netWorthBlock}>
          <Text style={styles.netWorthLabel}>Total Net Worth</Text>
          <Text style={styles.netWorthNumber}>
            EGP {formatNumber(totalNetWorth)}
          </Text>
          {/*
            Change pill ("+3.2% this month") removed until Stage 5/6 —
            we need historical net-worth snapshots to compute it for real.
            We don't show a fake one because it would mislead the user.
          */}

          {!priceCtx && hasAssets && (
            <Text style={{ color: colors.textDim, fontSize: 12, marginTop: 6 }}>
              Updating live prices…
            </Text>
          )}
        </View>

        {/* ─── Gold line chart card (PLACEHOLDER until history exists) ─── */}
        <View style={styles.chartCard}>
          <Svg width="100%" height={100} viewBox="0 0 300 100" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="goldFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%"   stopColor={colors.gold} stopOpacity={0.3} />
                <Stop offset="100%" stopColor={colors.gold} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path
              d="M 0,75 C 30,70 50,60 80,55 C 110,50 130,68 160,52 C 190,38 210,42 240,28 C 270,18 285,22 300,12 L 300,100 L 0,100 Z"
              fill="url(#goldFade)"
            />
            <Path
              d="M 0,75 C 30,70 50,60 80,55 C 110,50 130,68 160,52 C 190,38 210,42 240,28 C 270,18 285,22 300,12"
              stroke={colors.gold}
              strokeWidth={2.5}
              strokeLinecap="round"
              fill="none"
            />
            <Circle cx="298" cy="12" r="8" fill={colors.gold} opacity={0.3} />
            <Circle cx="298" cy="12" r="4" fill={colors.gold} />
          </Svg>

          <View style={styles.timeToggle}>
            {['1W','1M','3M','6M','1Y','ALL'].map((t) => (
              <View
                key={t}
                style={[styles.timePill, t === '3M' && styles.timePillActive]}
              >
                <Text style={[styles.timePillText, t === '3M' && styles.timePillTextActive]}>
                  {t}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* ─── Allocation bar + legend (only when there's data) ── */}
        {hasAssets && (
          <>
            <Text style={styles.eyebrow}>Allocation</Text>
            <View style={styles.allocBar}>
              {allocation.map((a, i) => (
                <View
                  key={a.category}
                  style={{
                    flex: a.percent,
                    backgroundColor: colors[a.colorKey] as string,
                    marginRight: i < allocation.length - 1 ? 2 : 0,
                  }}
                />
              ))}
            </View>
            <View style={styles.allocLegend}>
              {allocation.map((a) => (
                <View key={a.category} style={styles.allocRow}>
                  <View style={[styles.dot, { backgroundColor: colors[a.colorKey] as string }]} />
                  <Text style={styles.allocLabel}>{a.label}</Text>
                  <Text style={styles.allocPct}>{a.percent}%</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* ─── Asset list ────────────────────────────────────── */}
        <Text style={styles.eyebrow}>Your Assets</Text>

        {assets === null ? (
          // Loading state — short blank space, the subscription resolves
          // within milliseconds so this rarely flashes.
          <View style={{ height: 80 }} />
        ) : !hasAssets ? (
          // Empty state — first-run user has no assets yet.
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No assets yet</Text>
            <Text style={styles.emptyBody}>
              Tap the gold + button to add your first one.
            </Text>
          </View>
        ) : (
          priced.map(({ asset, egp }) => {
            const cm = CATEGORY_META[asset.category];
            const Icon = ICONS[cm.iconName];
            const native = nativeLabel(asset);
            const sub = native
              ? native
              : asset.meta
                ? `${asset.meta} · ${cm.label}`
                : cm.label;
            return (
              <Swipeable
                key={asset.id}
                renderRightActions={() => (
                  <Pressable
                    style={styles.swipeDelete}
                    onPress={() => startDelete(asset.id, asset.name)}
                  >
                    <Trash2 size={20} color="#FFFFFF" />
                    <Text style={styles.swipeDeleteText}>Delete</Text>
                  </Pressable>
                )}
                overshootRight={false}
                rightThreshold={40}
              >
                <View style={styles.assetRow}>
                  <View style={styles.assetIconBox}>
                    {Icon && <Icon size={18} color={colors.gold} strokeWidth={2} />}
                  </View>
                  <View style={styles.assetInfo}>
                    <Text style={styles.assetName} numberOfLines={1}>{asset.name}</Text>
                    <Text style={styles.assetMeta} numberOfLines={1}>{sub}</Text>
                  </View>
                  <View style={styles.assetValueBox}>
                    <Text style={styles.assetAmount}>{formatNumber(egp)}</Text>
                    <Text style={styles.assetCurrency}>EGP</Text>
                  </View>
                </View>
              </Swipeable>
            );
          })
        )}

        {/* Spacer so the FAB doesn't cover the last asset row */}
        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ─── Floating "+" button ───────────────────────────── */}
      <Pressable
        style={styles.fab}
        onPress={() => router.push('/add-asset')}
        accessibilityLabel="Add asset"
      >
        <Plus size={24} color={colors.bg} strokeWidth={2.5} />
      </Pressable>

      {/* ─── Undo toast (shows for 4s after a delete) ───────── */}
      {pendingDelete && (
        <View style={styles.toast}>
          <Text style={styles.toastText} numberOfLines={1}>
            Deleted “{pendingDelete.name}”
          </Text>
          <Pressable onPress={undoDelete} hitSlop={8}>
            <Text style={styles.toastUndo}>UNDO</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

// ────────────────────────────────────────────────────────────
// STYLES (function so we get fresh colors per theme)
// ────────────────────────────────────────────────────────────
function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: c.bg,
    },
    scroll: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xl,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.xl,
      marginTop: spacing.sm,
    },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      backgroundColor: c.gold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      color: c.bg,
      fontSize: 14,
      fontWeight: fontWeight.bold,
    },
    headerRight: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    netWorthBlock: {
      marginBottom: spacing.xl,
    },
    netWorthLabel: {
      color: c.textMuted,
      fontSize: fontSize.caption,
      fontWeight: fontWeight.medium,
      marginBottom: spacing.xs,
    },
    netWorthNumber: {
      color: c.gold,
      fontSize: fontSize.hero,
      fontWeight: fontWeight.extrabold,
      letterSpacing: -1,
      marginBottom: spacing.sm,
      fontVariant: ['tabular-nums'],
    },
    chartCard: {
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: spacing.md,
      marginBottom: spacing.xl,
      borderWidth: 1,
      borderColor: c.divider,
    },
    timeToggle: {
      flexDirection: 'row',
      gap: spacing.xs,
      marginTop: spacing.sm,
    },
    timePill: {
      flex: 1,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.sm,
      alignItems: 'center',
    },
    timePillActive: {
      backgroundColor: c.goldGlow,
    },
    timePillText: {
      color: c.textMuted,
      fontSize: fontSize.eyebrow,
      fontWeight: fontWeight.medium,
    },
    timePillTextActive: {
      color: c.gold,
      fontWeight: fontWeight.semibold,
    },
    eyebrow: {
      color: c.textMuted,
      fontSize: fontSize.eyebrow,
      fontWeight: fontWeight.semibold,
      letterSpacing: 1,
      textTransform: 'uppercase',
      marginBottom: spacing.sm + 2,
    },
    allocBar: {
      flexDirection: 'row',
      height: 10,
      borderRadius: 6,
      overflow: 'hidden',
      marginBottom: spacing.sm + 2,
    },
    allocLegend: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginBottom: spacing.xl,
      rowGap: spacing.xs + 2,
    },
    allocRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      width: '50%',
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: radius.full,
    },
    allocLabel: {
      flex: 1,
      color: c.textMuted,
      fontSize: fontSize.caption - 1,
    },
    allocPct: {
      color: c.text,
      fontSize: fontSize.caption - 1,
      fontWeight: fontWeight.semibold,
    },

    // Empty state for the asset list
    emptyBox: {
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: spacing.xl,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: c.divider,
    },
    emptyTitle: {
      color: c.text,
      fontSize: fontSize.subtitle,
      fontWeight: fontWeight.semibold,
      marginBottom: spacing.xs,
    },
    emptyBody: {
      color: c.textMuted,
      fontSize: fontSize.caption,
      textAlign: 'center',
    },

    assetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md - 2,
      borderBottomWidth: 1,
      borderBottomColor: c.divider,
      // Opaque so the red delete action only shows as the row slides away.
      backgroundColor: c.bg,
    },

    // Swipe-to-delete red action revealed behind the row
    swipeDelete: {
      backgroundColor: c.loss,
      width: 88,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    swipeDeleteText: {
      color: '#FFFFFF',
      fontSize: fontSize.eyebrow,
      fontWeight: fontWeight.semibold,
    },

    // Undo toast
    toast: {
      position: 'absolute',
      left: spacing.lg,
      right: spacing.lg,
      bottom: spacing.lg + 72,
      backgroundColor: c.surfaceRaised,
      borderRadius: radius.md,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      borderWidth: 1,
      borderColor: c.divider,
      shadowColor: '#000',
      shadowOpacity: 0.3,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
    },
    toastText: {
      color: c.text,
      fontSize: fontSize.caption,
      flex: 1,
    },
    toastUndo: {
      color: c.gold,
      fontSize: fontSize.caption,
      fontWeight: fontWeight.bold,
      letterSpacing: 0.5,
    },
    assetIconBox: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    assetInfo: {
      flex: 1,
    },
    assetName: {
      color: c.text,
      fontSize: fontSize.body - 1,
      fontWeight: fontWeight.semibold,
      marginBottom: 2,
    },
    assetMeta: {
      color: c.textMuted,
      fontSize: fontSize.caption,
    },
    assetValueBox: {
      alignItems: 'flex-end',
    },
    assetAmount: {
      color: c.text,
      fontSize: fontSize.body - 1,
      fontWeight: fontWeight.bold,
      fontVariant: ['tabular-nums'],
    },
    assetCurrency: {
      color: c.textMuted,
      fontSize: fontSize.eyebrow,
      fontWeight: fontWeight.medium,
      marginTop: 2,
    },
    fab: {
      position: 'absolute',
      bottom: spacing.lg,
      right: spacing.lg,
      width: 56,
      height: 56,
      borderRadius: radius.full,
      backgroundColor: c.gold,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: c.gold,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.4,
      shadowRadius: 16,
      elevation: 8,
    },
  });
}
