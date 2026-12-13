/**
 * Worth — Login Screen (app/login.tsx)
 *
 * Stage 3.3. The twin of Sign Up. Structurally identical, but calls
 * signInWithEmailAndPassword instead of createUserWithEmailAndPassword.
 *
 * What actually happens under the hood (recap):
 *   1. We send {email, password} to Firebase over HTTPS.
 *   2. Firebase looks up the user by email, re-hashes the password
 *      using the same scrypt + salt it stored at signup, and compares
 *      to the saved hash.
 *   3. If they match → Firebase returns an ID token + refresh token.
 *      The SDK stashes the refresh token in AsyncStorage (set up in
 *      services/firebase.ts) so the user stays logged in across
 *      app restarts.
 *   4. If not → Firebase returns an error code like "auth/wrong-password"
 *      that we translate into a plain-language message.
 *
 * On success → router.replace('/dashboard') so the back gesture
 * doesn't return to the login form.
 */

import { useRouter } from 'expo-router';
import { signInWithEmailAndPassword } from 'firebase/auth';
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
 * Translate Firebase login error codes into plain-language messages.
 *
 * Note: modern Firebase (v9+) often returns the generic
 * 'auth/invalid-credential' for both wrong-email and wrong-password
 * to avoid leaking which one is wrong (a small security win — a
 * stranger can't probe whether an email exists in our system).
 */
function friendlyLoginError(code: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.';
    case 'auth/invalid-email':
      return "That email doesn't look right. Please check it.";
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support.';
    case 'auth/network-request-failed':
      return 'No internet connection. Please try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

export default function Login() {
  const { colors, mode, toggle } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // ─── Form state ────────────────────────────────────────
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Runs when the user taps "Log in".
   *   1. Light client-side check so we don't waste a network call
   *   2. Ask Firebase to verify the credentials
   *   3. On success → go to dashboard (replace, not push)
   *   4. On failure → show a friendly error
   */
  async function handleLogin() {
    setError(null);

    // ── Step 1: simple checks ────────────────────────────
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please fill in both fields.');
      return;
    }

    // ── Step 2: ask Firebase to verify ──────────────────
    try {
      setLoading(true);
      await signInWithEmailAndPassword(auth, trimmedEmail, password);

      // ── Step 3: success → go to dashboard ─────────────
      router.replace('/dashboard');
    } catch (e: any) {
      // ── Step 4: friendly error ──────────────────────
      setError(friendlyLoginError(e?.code ?? ''));
    } finally {
      setLoading(false);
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
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>Sign in to continue.</Text>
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

          {/* Password — with eye toggle */}
          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, { flex: 1, paddingRight: 44 }]}
                value={password}
                onChangeText={setPassword}
                placeholder="Your password"
                placeholderTextColor={colors.textDim}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="password"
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

          {/* Error message — only shown when there is one */}
          {error && <Text style={styles.error}>{error}</Text>}

          {/* Primary CTA */}
          <TouchableOpacity
            style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
            activeOpacity={0.85}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <Text style={styles.primaryBtnText}>Log in</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* ── Bottom link to Sign Up ── */}
        <TouchableOpacity
          style={styles.bottomLink}
          activeOpacity={0.7}
          onPress={() => router.replace('/signup')}
        >
          <Text style={styles.bottomLinkText}>
            New here? <Text style={styles.bottomLinkAccent}>Create an account</Text>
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
      marginTop: -spacing.sm,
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
      marginTop: 'auto',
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
