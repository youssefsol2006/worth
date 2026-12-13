/**
 * Worth — Welcome Screen (app/index.tsx)
 *
 * The very first screen a brand-new user sees. Because this file is named
 * `index.tsx`, Expo Router treats it as the "/" route — the app opens here.
 *
 * Design goal (Joe's brief): EASY, SIMPLE, WELCOMING.
 * Egyptian users like a frictionless entry — so this screen is just:
 *   - the Worth logo mark + name
 *   - one warm line of text
 *   - ONE big obvious button ("Get Started")
 *   - a small "Log in" link for people who already have an account
 *
 * No forms, no clutter. The actual sign-up form comes on the next screen.
 *
 * NOTE (temporary): both buttons currently jump to /dashboard so you can
 * still reach the dashboard while we build. In the next step we'll point
 * "Get Started" → /signup and "Log in" → /login.
 */

import { useRouter } from 'expo-router';
import { Moon, Sun } from 'lucide-react-native';
import { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeColors } from '../constants/colors';
import { fontSize, fontWeight, radius, spacing } from '../constants/theme';
import { useTheme } from '../contexts/ThemeContext';

export default function Welcome() {
  // Pull theme colors + the toggle so the welcome screen respects dark/light
  const { colors, mode, toggle } = useTheme();
  // Safe-area insets keep content clear of the notch (top) and home bar (bottom)
  const insets = useSafeAreaInsets();
  // router lets us move to other screens when a button is tapped
  const router = useRouter();
  // Build the stylesheet from the current colors (re-runs only if colors change)
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View
      style={[
        styles.screen,
        // Respect the safe area top/bottom so nothing hides under the notch
        { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      {/* ── Top-right: small theme toggle (sun in dark mode, moon in light) ── */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={toggle}
          style={styles.toggleBtn}
          accessibilityLabel="Toggle light or dark mode"
        >
          {mode === 'dark' ? (
            <Sun size={20} color={colors.textMuted} />
          ) : (
            <Moon size={20} color={colors.textMuted} />
          )}
        </TouchableOpacity>
      </View>

      {/* ── Middle: logo mark + name + tagline (the welcoming part) ── */}
      <View style={styles.hero}>
        {/* Gold circular logo mark with a "W" — our simple brand badge */}
        <View style={styles.logoMark}>
          <Text style={styles.logoLetter}>W</Text>
        </View>

        <Text style={styles.appName}>Worth</Text>

        <Text style={styles.tagline}>
          Welcome.{'\n'}Everything you own, in one place.
        </Text>
      </View>

      {/* ── Bottom: the call-to-action buttons ── */}
      <View style={styles.actions}>
        {/* PRIMARY — big gold button. The one thing we want new users to tap. */}
        <TouchableOpacity
          style={styles.primaryBtn}
          activeOpacity={0.85}
          onPress={() => router.push('/signup')}
        >
          <Text style={styles.primaryBtnText}>Get Started</Text>
        </TouchableOpacity>

        {/* SECONDARY — quiet text link for returning users */}
        <TouchableOpacity
          style={styles.secondaryBtn}
          activeOpacity={0.7}
          onPress={() => router.push('/login')}
        >
          <Text style={styles.secondaryText}>
            Already have an account? <Text style={styles.secondaryLink}>Log in</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/**
 * makeStyles(colors) — we build styles inside a function that takes the
 * current theme colors. This is the same pattern as the dashboard: it lets
 * the screen restyle instantly when the user flips dark/light mode.
 */
function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bg,
      paddingHorizontal: spacing.xl,
    },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
    },
    toggleBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Middle hero block — flex:1 pushes the buttons to the bottom and
    // keeps the logo/name vertically centered in the remaining space.
    hero: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    logoMark: {
      width: 96,
      height: 96,
      borderRadius: radius.full,
      backgroundColor: colors.gold,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xl,
      // a soft gold glow so the badge feels premium
      shadowColor: colors.gold,
      shadowOpacity: 0.4,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 6 },
      elevation: 8,
    },
    logoLetter: {
      color: colors.bg, // dark letter on gold badge
      fontSize: 52,
      fontWeight: fontWeight.extrabold,
    },
    appName: {
      color: colors.text,
      fontSize: fontSize.hero,
      fontWeight: fontWeight.bold,
      letterSpacing: 1,
    },
    tagline: {
      color: colors.textMuted,
      fontSize: fontSize.body,
      fontWeight: fontWeight.regular,
      textAlign: 'center',
      lineHeight: 24,
      marginTop: spacing.md,
    },

    // Bottom action area
    actions: {
      gap: spacing.lg,
    },
    primaryBtn: {
      backgroundColor: colors.gold,
      paddingVertical: spacing.lg,
      borderRadius: radius.lg,
      alignItems: 'center',
    },
    primaryBtnText: {
      color: colors.bg, // dark text on gold = high contrast, premium
      fontSize: fontSize.body,
      fontWeight: fontWeight.bold,
    },
    secondaryBtn: {
      alignItems: 'center',
      paddingVertical: spacing.sm,
    },
    secondaryText: {
      color: colors.textMuted,
      fontSize: fontSize.caption,
    },
    secondaryLink: {
      color: colors.gold,
      fontWeight: fontWeight.semibold,
    },
  });
}
