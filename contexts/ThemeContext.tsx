/**
 * Worth — Theme Context
 *
 * Provides the current theme (dark/light) to every component in the app.
 * Persists the user's choice to AsyncStorage so it survives app restarts.
 *
 * Usage in any component:
 *   const { colors, mode, toggle } = useTheme();
 *   <View style={{ backgroundColor: colors.bg }}>
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { darkColors, lightColors, ThemeColors } from '../constants/colors';

// What the rest of the app sees when it calls useTheme()
type ThemeContextValue = {
  mode: 'dark' | 'light';
  colors: ThemeColors;
  toggle: () => void;        // flip dark <-> light
  setMode: (m: 'dark' | 'light') => void;
};

// Create the actual Context object (starts undefined; provider fills it in)
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

// The key we use in AsyncStorage to remember the choice across launches
const STORAGE_KEY = 'worth.themeMode';

/**
 * Wrap your app with this provider so all children can call useTheme().
 * Place it at the very top of the tree (in app/_layout.tsx).
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Default to dark — that's our brand mode
  const [mode, setModeState] = useState<'dark' | 'light'>('dark');

  // On first load, check storage to see if the user previously chose a mode
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark') {
        setModeState(saved);
      }
    });
  }, []);

  // Save and set
  const setMode = (m: 'dark' | 'light') => {
    setModeState(m);
    AsyncStorage.setItem(STORAGE_KEY, m);
  };

  const toggle = () => setMode(mode === 'dark' ? 'light' : 'dark');

  // The actual color set we hand out to everyone
  const colors = mode === 'dark' ? darkColors : lightColors;

  return (
    <ThemeContext.Provider value={{ mode, colors, toggle, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

/**
 * Hook used by every component that needs theme access.
 * Throws if you forgot to wrap with <ThemeProvider>.
 */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside a <ThemeProvider>');
  }
  return ctx;
}
