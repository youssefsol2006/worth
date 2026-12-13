/**
 * Worth — Color Palette
 *
 * Two complete themes (dark + light). Both share the same KEYS so
 * any component can just read `theme.gold` and get the right shade
 * for whichever mode the user has on.
 *
 * The single source of truth — no color hex codes anywhere else
 * in the app. Always import from here.
 */

export const darkColors = {
  // Backgrounds
  bg: '#0A0E1A',
  surface: '#151B2D',
  surfaceRaised: '#1E2538',
  divider: 'rgba(255, 255, 255, 0.08)',

  // Text
  text: '#F5F7FA',
  textMuted: '#8A92A6',
  textDim: '#5A627A',

  // Brand (gold)
  gold: '#D4AF37',
  goldSoft: '#8A7028',
  goldGlow: 'rgba(212, 175, 55, 0.15)',

  // Status
  success: '#27D396',
  loss: '#FF4757',

  // Allocation chart segments
  allocReal: '#D4AF37',   // real estate (gold)
  allocGold: '#27D396',   // gold (green)
  allocCash: '#5B8DEF',   // cash (blue)
  allocForex: '#A06CD5',  // forex (purple)
  allocVehicle: '#FF6B6B', // vehicles (coral)
  allocInvest: '#FFA94D', // investments (orange)
  allocOther: '#8A92A6',  // other (gray)
};

export const lightColors: typeof darkColors = {
  // Backgrounds
  bg: '#FAFBFC',
  surface: '#FFFFFF',
  surfaceRaised: '#F5F7FA',
  divider: 'rgba(10, 14, 26, 0.08)',

  // Text
  text: '#0A0E1A',
  textMuted: '#5A627A',
  textDim: '#8A92A6',

  // Brand (slightly darker gold for legibility on light bg)
  gold: '#B8941F',
  goldSoft: '#D4AF37',
  goldGlow: 'rgba(184, 148, 31, 0.12)',

  // Status (slightly darker)
  success: '#1FA67A',
  loss: '#E63946',

  // Allocation chart segments (same hues, slightly darker)
  allocReal: '#B8941F',
  allocGold: '#1FA67A',
  allocCash: '#3D6FE0',
  allocForex: '#8049B7',
  allocVehicle: '#E63946',
  allocInvest: '#E68A2E',
  allocOther: '#5A627A',
};

// Type that other files can use to know what a "theme color set" looks like
export type ThemeColors = typeof darkColors;
