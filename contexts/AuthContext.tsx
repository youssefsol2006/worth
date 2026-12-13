/**
 * Worth — Auth Context
 *
 * Tracks the *current* Firebase auth state across the entire app.
 *
 * Why a context? Because tons of places need to know "is someone
 * logged in right now?" — the gate in _layout.tsx, the dashboard
 * (to greet the user), Stage 4 (to know which user's assets to
 * load from Firestore), etc. We subscribe ONCE here and let every
 * component read the same value via useAuth().
 *
 * Two values it exposes:
 *   user          — the Firebase User object, or null if signed out
 *   initializing  — true for the first ~100ms while Firebase reads
 *                   the refresh token from AsyncStorage. We MUST wait
 *                   for this to flip false before deciding whether to
 *                   show login screens, otherwise we'd briefly flash
 *                   the Welcome screen to a user who's actually logged in.
 *
 * How it works under the hood:
 *   onAuthStateChanged is a Firebase subscription. It fires:
 *     - once on mount with the restored user (or null)
 *     - again whenever the user logs in / out / token refreshes
 *   It returns an "unsubscribe" function that we call on unmount
 *   so we don't leak listeners.
 */

import { onAuthStateChanged, User } from 'firebase/auth';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth } from '../services/firebase';

type AuthContextValue = {
  user: User | null;
  initializing: boolean;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Wrap the app with this once, near the top of the tree (in _layout.tsx).
 * Everything inside can then call useAuth().
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  // Start as `true` — we don't yet know who the user is on app boot.
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    // Subscribe. Firebase calls our callback on every auth state change.
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      // First fire = we now know the truth, so we can stop "initializing".
      setInitializing(false);
    });

    // Clean up the subscription when this provider unmounts (rare —
    // it only unmounts when the whole app unmounts — but it's good
    // habit so React doesn't yell about a memory leak).
    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider value={{ user, initializing }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook used by any component that needs the current user.
 * Throws if you forgot to wrap with <AuthProvider>.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an <AuthProvider>');
  }
  return ctx;
}
