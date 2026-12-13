/**
 * Worth — Non-color design tokens
 *
 * Spacing, typography, and radius values from DESIGN.md.
 * Use these constants instead of hardcoding numbers anywhere.
 */

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  full: 999,
};

export const fontSize = {
  hero: 44,      // net worth
  display: 28,   // screen titles
  title: 20,
  subtitle: 16,
  body: 15,
  caption: 12,
  eyebrow: 11,
};

export const fontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  extrabold: '800' as const,
};
