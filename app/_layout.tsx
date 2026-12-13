/**
 * Root layout for the Worth app.
 *
 * Three jobs:
 *   1. Provide app-wide context (theme + auth + safe area).
 *   2. Run the **auth gate** — redirect users to the right screen for
 *      their auth state (logged-in user shouldn't see Welcome; logged-out
 *      user shouldn't reach Dashboard).
 *   3. Show a brief splash spinner while Firebase restores the session
 *      from AsyncStorage on cold start (~100ms). Without this we'd
 *      flash the Welcome screen to users who are actually signed in.
 */

import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { ThemeProvider, useTheme } from '../contexts/ThemeContext';

// Routes the user is allowed to be on while signed OUT. Everything
// else is treated as protected and bounces back to '/'.
//
// useSegments() returns an array of route segments:
//   '/'         → []
//   '/login'    → ['login']
//   '/signup'   → ['signup']
//   '/dashboard'→ ['dashboard']
//
// So the "public" set is: empty array (welcome), 'login', 'signup'.
const PUBLIC_ROUTES = new Set(['', 'login', 'signup']);

/**
 * The actual auth-gating logic. Lives in its own component because it
 * needs to call useAuth(), useSegments(), useRouter() — which all
 * require being **inside** the providers.
 */
function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, initializing } = useAuth();
  const { colors } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    // Don't redirect until Firebase has told us whether there's a user.
    if (initializing) return;

    // The first segment ('' for the index route, 'login' for /login, etc.)
    const firstSegment = (segments[0] as string) ?? '';
    const onPublicRoute = PUBLIC_ROUTES.has(firstSegment);

    if (!user && !onPublicRoute) {
      // Signed-out user trying to access a protected screen → boot to Welcome.
      router.replace('/');
    } else if (user && onPublicRoute) {
      // Signed-in user is on Welcome / Login / Signup → send them to Dashboard.
      router.replace('/dashboard');
    }
    // (otherwise: state and route already agree — no redirect needed)
  }, [user, initializing, segments, router]);

  // While Firebase reads AsyncStorage, render a tiny splash so we don't
  // flash a wrong screen at the user.
  if (initializing) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator color={colors.gold} size="large" />
      </View>
    );
  }

  return <>{children}</>;
}

export default function RootLayout() {
  return (
    // GestureHandlerRootView must wrap the whole app for swipe gestures
    // (swipe-to-delete on the dashboard) to work.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <SafeAreaProvider>
          <AuthProvider>
            <StatusBar style="light" />
            <AuthGate>
              <Stack
                screenOptions={{
                  headerShown: false, // we design our own headers
                }}
              />
            </AuthGate>
          </AuthProvider>
        </SafeAreaProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
