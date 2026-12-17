import type { TextStyle } from 'react-native';

// Every value comes from docs/design/identity.md. Change it there first.

export const colors = {
  background: '#EDEFEA',
  surface: '#FFFFFF',
  text: '#231A2C',
  textMuted: '#5A5164',
  primary: '#4A2A6A',
  primaryPressed: '#371D52',
  onPrimary: '#FFFFFF',
  primarySoft: '#E7E0F0',
  stitchOnPrimary: '#CDBCE0',
  border: '#857C90',
  divider: '#D3D6CF',
  disabled: '#DFE1DB',
  success: '#1C5F4C',
  successSoft: '#DCEBE5',
  warning: '#6F4A00',
  warningSoft: '#F7E8C6',
  error: '#9C2230',
  errorSoft: '#F9E0E1',
  focus: '#1D5FD1',
} as const;

export const fonts = {
  display: 'BricolageGrotesque_700Bold',
  regular: 'AtkinsonHyperlegibleNext_400Regular',
  semibold: 'AtkinsonHyperlegibleNext_600SemiBold',
  bold: 'AtkinsonHyperlegibleNext_700Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 36, lineHeight: 40, letterSpacing: -0.7 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.5 },
  heading: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  dateNumber: { fontFamily: fonts.display, fontSize: 36, lineHeight: 36, letterSpacing: -0.7 },
  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 26 },
  bodyStrong: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 26 },
  button: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24 },
  label: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20 },
  small: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
} as const satisfies Record<string, TextStyle>;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, '2xl': 32, '3xl': 48 } as const;

export const radius = { sm: 6, md: 12, lg: 16, patch: 20 } as const;

export const border = { control: 1.5, strong: 2 } as const;

export const size = { touch: 48, control: 56, dateChip: 104 } as const;

/** What a sheet dims behind it: `text` at half strength, as on the screens page. */
export const veil = { color: colors.text, opacity: 0.5 } as const;

export const elevation = {
  card: '0 1px 0 rgba(35,26,44,0.10), 0 6px 18px -8px rgba(35,26,44,0.22)',
  sheet: '0 -2px 24px rgba(35,26,44,0.24)',
} as const;
