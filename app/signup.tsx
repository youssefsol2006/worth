/**
 * Worth — Sign Up Screen (app/signup.tsx)
 *
 * Stage 3.2. The user lands here after tapping "Get Started" on Welcome.
 *
 * Design goal (Joe's brief): EASY, SIMPLE, WELCOMING. Egyptian users don't
 * like complicated forms — so this screen has:
 *   - back arrow + theme toggle (top)
 *   - title + soft subtitle
 *   - exactly TWO fields: email, password (with eye toggle)
 *   - ONE big gold button: "Create account"
 *   - one quiet link at the bottom: "Already have an account? Log in"
 *
 * No phone number, no name, no terms checkbox — nothing extra. We capture
 * profile details later inside the app, after the user already trusts us.
 *
 * How Firebase fits in:
 *   When the form submits, we call createUserWithEmailAndPassword(auth, …).
 *   Firebase creates the account on their servers and returns a User object.
 *   Our Auth instance (services/firebase.ts) automatically saves the session
 *   to AsyncStorage, so the user stays signed in across app restarts.
 *
 * On success → push to /dashboard with router.replace (not push) so the
 * back gesture doesn't bounce them back into the signup form.
 */

import { useRouter } from 'expo-router';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff, Moon, Sun } from 'lucide-react-native';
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
import { useTheme } from '../contexts/ThemeContext';
import { auth } from '../services/firebase';

/**
 * Translate cryptic Firebase error codes into plain-language messages.
 * Firebase returns errors like "auth/email-already-in-use" — we never
 * want to show that to a user.
 */
function friendlyAuthError(code: string): string {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'This email is already in use. Try logging in instead.';
    case 'auth/invalid-email':
      return "That email doesn't look right. Please check it.";
    case 'auth/weak-password':
      return 'Password is too short. Use at least 6 characters.';
    case 'auth/network-request-failed':
      return 'No internet connection. Please try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

export default function SignUp() {
  const { colors, mode, toggle } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // ─── Form state ────────────────────────────────────────
  // We track each piece of the form in its own useState. React will
  // re-render the screen whenever any of these change.
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Runs when the user taps "Create account".
   *   1. Light client-side check so we don't waste a network call
   *   2. Ask Firebase to create the account
   *   3. On success → go to dashboard
   *   4. On failure → show a friendly error
   */
  async function handleSignUp() {
    setError(null);

    // ── Step 1: simple checks first ─────────────────────
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please fill in both fields.');
      return;
    }
    if (password.length < 6) {
      setError('Password is too short. Use at least 6 characters.');
      return;
    }

    // ── Step 2: ask Firebase to create the user ─────────
    try {
      setLoading(true);
      await createUserWithEmailAndPassword(auth, trimmedEmail, password);

      // ── Step 3: success → go to dashboard ─────────────
      // .replace (not .push) erases the signup screen from history so
      // the back button won't return the user to an empty form.
      router.replace('/dashboard');
    } catch (e: any) {
      // ── Step 4: friendly error ──────────────────────
      setError(friendlyAuthError(e?.code ?? ''));
    } finally {
      setLoading(false);
    }
  }

  return (
    // KeyboardAvoidingView slides the form up when the keyboard opens
    // (iOS uses 'padding', Android handles it natively via resize).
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
        {/* ── Top bar: back arrow (left), theme toggle (right) ── */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.iconBtn}
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={toggle}
            style={styles.iconBtn}
            accessibilityLabel="Toggle light or dark mode"
          >
            {mode === 'dark' ? (
              <Sun size={20} color={colors.textMuted} />
            ) : (
              <Moon size={20} color={colors.textMuted} />
            )}
          </TouchableOpacity>
        </View>

        {/* ── Title block ── */}
        <View style={styles.titleBlock}>
          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>It only takes a moment.</Text>
        </View>

        {/* ── Form ── */}
        <View style={styles.form}>
          {/* Email */}
          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textDim}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
            />
          </View>

          {/* Password — with eye toggle on the right */}
          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, { flex: 1, paddingRight: 44 }]}
                value={password}
                onChangeText={setPassword}
                placeholder="At least 6 characters"
                placeholderTextColor={colors.textDim}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="password-new"
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword((v) => !v)}
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff size={18} color={colors.textMuted} />
                ) : (
                  <Eye size={18} color={colors.textMuted} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Error message — only shown if there's actually an error */}
          {error && <Text style={styles.error}>{error}</Text>}

          {/* Primary CTA */}
          <TouchableOpacity
            style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
            activeOpacity={0.85}
            onPress={handleSignUp}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <Text style={styles.primaryBtnText}>Create account</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* ── Bottom link to Login ── */}
        <TouchableOpacity
          style={styles.bottomLink}
          activeOpacity={0.7}
          onPress={() => router.replace('/login')}
        >
          <Text style={styles.bottomLinkText}>
            Already have an account? <Text style={styles.bottomLinkAccent}>Log in</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    screen: {
      flexGrow: 1,
      paddingHorizontal: spacing.xl,
    },

    // Top bar
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Title
    titleBlock: {
      marginTop: spacing.xl,
      marginBottom: spacing.xl,
    },
    title: {
      color: colors.text,
      fontSize: fontSize.display,
      fontWeight: fontWeight.extrabold,
    },
    subtitle: {
      color: colors.textMuted,
      fontSize: fontSize.body,
      marginTop: spacing.xs,
    },

    // Form
    form: {
      gap: spacing.lg,
    },
    field: {
      gap: spacing.sm,
    },
    label: {
      color: colors.textMuted,
      fontSize: fontSize.caption,
      fontWeight: fontWeight.semibold,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      position: 'relative',
    },
    input: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      color: colors.text,
      fontSize: fontSize.body,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    eyeBtn: {
      position: 'absolute',
      right: 0,
      height: '100%',
      width: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Error
    error: {
      color: colors.loss,
      fontSize: fontSize.caption,
      marginTop: -spacing.sm,   // pull a little closer to the field above
    },

    // Primary CTA
    primaryBtn: {
      backgroundColor: colors.gold,
      paddingVertical: spacing.lg,
      borderRadius: radius.lg,
      alignItems: 'center',
      marginTop: spacing.sm,
    },
    primaryBtnDisabled: {
      opacity: 0.6,
    },
    primaryBtnText: {
      color: colors.bg,
      fontSize: fontSize.body,
      fontWeight: fontWeight.bold,
    },

    // Bottom link
    bottomLink: {
      marginTop: 'auto',          // pushes link to bottom of the scroll view
      alignItems: 'center',
      paddingTop: spacing.xl,
    },
    bottomLinkText: {
      color: colors.textMuted,
      fontSize: fontSize.caption,
    },
    bottomLinkAccent: {
      color: colors.gold,
      fontWeight: fontWeight.semibold,
    },
  });
}
