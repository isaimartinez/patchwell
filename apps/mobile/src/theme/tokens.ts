import type { TextStyle } from 'react-native';

// Every value comes from docs/design/identity.md (Glass). Change it there first.

const light = {
  background: '#EEF0F6',
  surface: '#FFFFFF',
  text: '#151829',
  textMuted: '#4A5068',
  primary: '#2B2A66',
  primaryPressed: '#1E1D4D',
  onPrimary: '#FFFFFF',
  primarySoft: '#E5E5F5',
  stitchOnPrimary: '#B4B3E4',
  border: '#6C7290',
  divider: '#D9DCE6',
  disabled: '#E2E4EB',
  success: '#17604B',
  successSoft: '#DCEEE6',
  warning: '#694600',
  warningSoft: '#F5E9CC',
  error: '#9E1F36',
  errorSoft: '#F9E2E6',
  focus: '#0B6A80',
} as const;

export type Palette = { readonly [Role in keyof typeof light]: string };

const dark: Palette = {
  background: '#10121C',
  surface: '#1A1D2B',
  text: '#ECEEF7',
  textMuted: '#A7ACC2',
  primary: '#C3C2FF',
  primaryPressed: '#ADACF5',
  onPrimary: '#14142E',
  primarySoft: '#26264A',
  stitchOnPrimary: '#4B4A9E',
  border: '#7D83A0',
  divider: '#2A2E3E',
  disabled: '#2A2D3B',
  success: '#86D8B4',
  successSoft: '#13302A',
  warning: '#EAC37C',
  warningSoft: '#33280F',
  error: '#FF9EAD',
  errorSoft: '#3B1B24',
  focus: '#8FD3EE',
};

/** Day and night. Screens read the one in use from useTheme(). */
export const palettes = { light, dark } as const satisfies Record<string, Palette>;

/** The day palette. Prefer useTheme().colors in screens, so night works too. */
export const colors: Palette = palettes.light;

/**
 * The floating layer for controls and navigation only: the back button, the links group and the
 * message composer. Content is never glass. On iOS it is a BlurView; on Android, or with Reduce
 * Transparency on, it is a solid surface.
 */
export const glass = {
  light: { fill: 'rgba(255,255,255,0.62)', edge: 'rgba(255,255,255,0.9)', tint: 'light', blur: 60 },
  dark: { fill: 'rgba(30,33,48,0.66)', edge: 'rgba(255,255,255,0.1)', tint: 'dark', blur: 60 },
} as const;

export const fonts = {
  display: 'Geist_700Bold',
  regular: 'Geist_400Regular',
  semibold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
  mono: 'GeistMono_500Medium',
} as const;

export const type = {
  display: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 44, letterSpacing: -1.4 },
  title: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 31, letterSpacing: -0.65 },
  heading: { fontFamily: fonts.semibold, fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
  dateNumber: { fontFamily: fonts.bold, fontSize: 60, lineHeight: 60, letterSpacing: -2.7 },
  dateCard: { fontFamily: fonts.bold, fontSize: 48, lineHeight: 48, letterSpacing: -1.9 },
  dateHero: { fontFamily: fonts.bold, fontSize: 76, lineHeight: 72, letterSpacing: -3.8 },
  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 26 },
  bodyStrong: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 26 },
  button: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24 },
  label: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20 },
  small: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  monoLabel: {
    fontFamily: fonts.mono,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.75,
    textTransform: 'uppercase',
  },
} as const satisfies Record<string, TextStyle>;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, '2xl': 32, '3xl': 48 } as const;

/** The names Phase 1 used stay: sm, md, lg and patch. */
export const radius = {
  sm: 10, // tags
  md: 16, // buttons, never a full pill, and the stitch inside the patch
  input: 18, // inputs and the back capsule
  chip: 20, // date chips
  patch: 22, // the name patch
  lg: 24, // cards
  tray: 26, // the composer tray
  newDate: 28, // the new date after a visit moved
  picked: 32, // a picked date chip
  sheet: 32, // the top corners of a sheet
} as const;

export const border = { hairline: 1, control: 1.5, strong: 2 } as const;

export const size = { touch: 48, control: 56, dateChip: 132 } as const;

/**
 * Widths in the chat, as a share of the column (screens.html, the assistant group): a bubble, the
 * answer's placeholder and its second line, and the still blocks while the chat loads.
 */
export const chatWidth = {
  bubble: '88%',
  working: '70%',
  workingLine: '60%',
  loadingQuestion: '70%',
  loadingMine: '55%',
  loadingAnswer: '80%',
} as const;

/** What a sheet dims behind it, by day and by night. */
export const veils = {
  light: { color: palettes.light.text, opacity: 0.42 },
  dark: { color: '#000000', opacity: 0.6 },
} as const;

/** The day veil. Prefer useTheme().veil in screens, so night works too. */
export const veil = veils.light;

/** Web box-shadow values, by day and by night. Native uses shadowColor and elevation, as identity.md says. */
export const elevations = {
  light: {
    card: '0 1px 2px rgba(21,24,41,0.06), 0 10px 28px -14px rgba(43,42,102,0.26)',
    cardAsk: '0 1px 2px rgba(21,24,41,0.07), 0 22px 44px -18px rgba(43,42,102,0.38)',
    sheet: '0 -10px 40px rgba(21,24,41,0.2)',
  },
  dark: {
    card: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 10px 28px -14px rgba(0,0,0,0.7)',
    cardAsk: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 22px 44px -18px rgba(0,0,0,0.8)',
    sheet: '0 -10px 40px rgba(0,0,0,0.55)',
  },
} as const;

/** The day elevation. Prefer useTheme().elevation in screens, so night works too. */
export const elevation = elevations.light;
