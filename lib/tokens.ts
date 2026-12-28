/**
 * Doorstep Design Tokens
 * Extracted from the existing Doorstep stylesheet to keep colours,
 * typography, spacing, radii, shadows, and touch targets consistent.
 */

export const tokens = {
  colors: {
    bg: '#FAFAF8',
    surface: '#FFFFFF',
    surfaceSubtle: '#F0FDF7',
    surfaceMuted: '#F1F5F9',
    surfaceChip: '#F0F1EF',
    ink: '#0F172A',
    muted: '#526071',
    subtle: '#64748B',
    border: '#E5E7EB',
    borderStrong: '#CBD5E1',
    borderInput: '#D8DEE5',
    primary: '#059669',
    primaryDark: '#047857',
    primaryDeep: '#065F46',
    primaryText: '#087652',
    primaryTint: '#ECFDF5',
    primaryTintBorder: '#A7F3D0',
    primaryBadgeBg: '#D1FAE5',
    tealBg: '#CCFBF1',
    tealInk: '#115E59',
    blueBg: '#DBEAFE',
    blueInk: '#1D4ED8',
    amberBg: '#FEF3C7',
    amberInk: '#92400E',
    amberBorder: '#D97706',
    orangeBg: '#FFEDD5',
    orangeInk: '#9A3412',
    dangerBg: '#FEF2F2',
    dangerInk: '#991B1B',
    dangerBorder: '#FECACA',
    skeleton: '#E9EDF0',
  },
  fonts: {
    sans: 'Inter, Arial, sans-serif',
  },
  radii: {
    xs: '7px',
    sm: '8px',
    md: '10px',
    lg: '12px',
    xl: '16px',
    xxl: '18px',
    sheet: '22px',
    pill: '999px',
    full: '50%',
  },
  spacing: {
    xs: '4px',
    sm: '8px',
    md: '12px',
    lg: '16px',
    xl: '24px',
    xxl: '32px',
  },
  layout: {
    maxWidth: '920px',
    topBarHeightDesktop: '68px',
    topBarHeightMobile: '62px',
    minTouchTarget: '44px',
  },
  shadows: {
    card: '0 3px 12px rgba(15, 23, 42, 0.04)',
    cardHover: '0 12px 28px rgba(16, 39, 26, 0.07)',
    sheet: '-16px 0 48px rgba(15, 23, 42, 0.15)',
    focus: '0 0 0 3px rgba(5, 150, 105, 0.10)',
  },
} as const

export type DesignTokens = typeof tokens
