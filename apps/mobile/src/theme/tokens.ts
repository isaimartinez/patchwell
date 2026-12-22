import type { TextStyle } from 'react-native';

import { brand } from '@/brand';
import type { Palette } from '@/brand';

// Sizes, spacing, radius and motion come from docs/design/identity.md (Glass) and are shared by
// every brand. Colors and fonts come from the build's brand folder, brands/<id>/brand.json (#14).

export type { Palette };

const { light, dark } = brand.config.colors;

/** `#RRGGBB` at an opacity, for shadows and glass tinted with a brand color. */
function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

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
  light: {
    fill: rgba(light.surface, 0.62),
    edge: 'rgba(255,255,255,0.9)',
    tint: 'light',
    blur: 60,
    /** Web only: CSS `backdrop-filter` and `box-shadow`. */
    backdrop: 'blur(24px) saturate(170%)',
    shadow: `inset 0 1px 0 rgba(255,255,255,0.95), 0 1px 2px ${rgba(light.text, 0.06)}, 0 12px 32px -12px ${rgba(light.primary, 0.3)}`,
  },
  dark: {
    fill: rgba(dark.surface, 0.66),
    edge: 'rgba(255,255,255,0.1)',
    tint: 'dark',
    blur: 60,
    backdrop: 'blur(24px) saturate(170%)',
    shadow:
      'inset 0 1px 0 rgba(255,255,255,0.08), 0 1px 2px rgba(0,0,0,0.3), 0 12px 32px -12px rgba(0,0,0,0.6)',
  },
} as const;

/**
 * The page wash (identity.md, "The wash"): two soft radial gradients over `background`, dimmer by
 * night. Made from the brand's own palette, so every brand gets its own. Web only: the native wash
 * is not decided.
 */
function washOf(palette: Palette, strength: number) {
  return [
    `radial-gradient(130% 55% at 100% 0%, ${rgba(palette.stitchOnPrimary, 0.5 * strength)}, transparent 70%)`,
    `radial-gradient(110% 45% at 0% 100%, ${rgba(palette.focus, 0.12 * strength)}, transparent 75%)`,
  ].join(', ');
}

export const washes = { light: washOf(light, 1), dark: washOf(dark, 0.6) } as const;

/** How strong the two lights are: from the top right, and from the bottom left. */
export const heroLights = { far: 0.3, near: 0.4 } as const;

/**
 * The panel a visit opens with on a wide web window (#71): two soft lights over `primary`, from the
 * brand's own palette, dim enough that `onPrimary` text reads on all of it.
 */
function heroOf(palette: Palette) {
  return [
    `radial-gradient(90% 140% at 100% 0%, ${rgba(palette.stitchOnPrimary, heroLights.far)}, transparent 62%)`,
    `radial-gradient(60% 90% at 0% 110%, ${rgba(palette.focus, heroLights.near)}, transparent 70%)`,
  ].join(', ');
}

export const heroes = { light: heroOf(light), dark: heroOf(dark) } as const;

/**
 * The fade under the floating top bar, so content does not collide with the back capsule. Web only;
 * natively the bar sits on a solid `background`.
 */
export const fades = {
  light: `linear-gradient(${rgba(light.background, 0.92)} 55%, ${rgba(light.background, 0)})`,
  dark: `linear-gradient(${rgba(dark.background, 0.92)} 55%, ${rgba(dark.background, 0)})`,
} as const;

/**
 * On a wide web window the app is one centered column this wide: the widest phone in use, so every
 * screen keeps the shape it was designed in. Narrower windows and native use their full width. From
 * `wide` up there is room for two of them (#71). There a visit keeps to `pane`, and the page to `page`.
 */
export const layout = {
  column: 440,
  wide: 1024,
  pane: 880,
  roomy: 1280,
  page: 1440,
  /**
   * The entry's two parts (#71): their shares of the page, and the people's part at its widest. In a
   * window lower than `low`, as on most laptops, the panel gives up some of its space.
   */
  entry: { panel: 1.6, people: 1, peopleMax: 860, low: 860 },
} as const;

/** Font family names, as the brand's files are loaded in the root layout. */
export const fonts = {
  display: brand.config.fonts.display.family,
  regular: brand.config.fonts.regular.family,
  semibold: brand.config.fonts.semibold.family,
  bold: brand.config.fonts.bold.family,
  mono: brand.config.fonts.mono.family,
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, letterSpacing: -1.4 },
  title: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 31, letterSpacing: -0.65 },
  heading: { fontFamily: fonts.semibold, fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
  dateNumber: { fontFamily: fonts.bold, fontSize: 60, lineHeight: 60, letterSpacing: -2.7 },
  dateCard: { fontFamily: fonts.bold, fontSize: 48, lineHeight: 48, letterSpacing: -1.9 },
  dateHero: { fontFamily: fonts.bold, fontSize: 76, lineHeight: 72, letterSpacing: -3.8 },
  /** The day number in a visit row's date tile (screens.html, `.vis .num`): 30 / 32, -0.04em. */
  dateTile: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 32, letterSpacing: -1.2 },
  /** A day in the strip on a wide web window (#71): one that can be picked, and one that cannot. */
  dateStrip: { fontFamily: fonts.bold, fontSize: 38, lineHeight: 40, letterSpacing: -1.7 },
  dateStripQuiet: { fontFamily: fonts.regular, fontSize: 38, lineHeight: 40, letterSpacing: -1.7 },
  /** The date of the open visit on a wide web window (#71). Under `roomy` it is `dateHero`. */
  dateGiant: { fontFamily: fonts.bold, fontSize: 190, lineHeight: 164, letterSpacing: -12.3 },
  /** The letter in a mark: the assistant's, or a person's initials (#64). */
  mark: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 18 },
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

/**
 * The entry on a wide web window (#71): sizes as a share of the window, whichever of its width and
 * height gives less. `line` and `spacing` are shares of the size. Read with fluidType().
 */
export const fluid = {
  /** The question over the people. At its smallest it is `type.title`. */
  question: {
    fontFamily: fonts.bold,
    min: 26,
    max: 46,
    ofWidth: 0.02,
    ofHeight: 0.04,
    line: 1.2,
    spacing: -0.025,
  },
  headline: {
    fontFamily: fonts.display,
    min: 52,
    max: 150,
    ofWidth: 0.057,
    ofHeight: 0.097,
    line: 1,
    spacing: -0.045,
  },
  lead: {
    fontFamily: fonts.regular,
    min: 18,
    max: 31,
    ofWidth: 0.0135,
    ofHeight: 0.025,
    line: 1.45,
    spacing: 0,
  },
  dateWas: {
    fontFamily: fonts.bold,
    min: 40,
    max: 108,
    ofWidth: 0.044,
    ofHeight: 0.072,
    line: 1,
    spacing: -0.05,
  },
  dateNow: {
    fontFamily: fonts.bold,
    min: 88,
    max: 240,
    ofWidth: 0.1,
    ofHeight: 0.155,
    line: 1,
    spacing: -0.05,
  },
} as const;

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
  phone: 44, // a side of /both
} as const;

export const border = { hairline: 1, control: 1.5, strong: 2 } as const;

/** The running stitch between two dates (identity.md, Motion): dashes, gaps, thickness and its end dots. */
export const stitch = { dash: 8, gap: 6, thick: 3, dot: 8 } as const;

/**
 * `mark` is the small brand patch beside the assistant's messages and on its buttons, `avatar` a
 * person's initials, and `icon` and `iconSmall` the line icons: small ones sit in tags and quiet
 * lines (#64).
 */
export const size = {
  touch: 48,
  control: 56,
  dateChip: 132,
  chatDay: 96,
  dateTile: 72,
  /** A day in the strip on a wide web window (#71). */
  dayCell: 112,
  mark: 32,
  avatar: 44,
  icon: 20,
  iconSmall: 16,
  /** The list beside the open visit, on a wide web window (#71). */
  side: 392,
  /** A side of /both (#71): the frame at its largest, its edge, and the story between the two. */
  phone: { width: 408, height: 860, edge: 9, story: 248 },
} as const;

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
  dark: { color: 'black', opacity: 0.6 },
} as const;

/** The day veil. Prefer useTheme().veil in screens, so night works too. */
export const veil = veils.light;

/** Web box-shadow values, by day and by night. Native uses shadowColor and elevation, as identity.md says. */
export const elevations = {
  light: {
    card: `0 1px 2px ${rgba(light.text, 0.06)}, 0 10px 28px -14px ${rgba(light.primary, 0.26)}`,
    cardAsk: `0 1px 2px ${rgba(light.text, 0.07)}, 0 22px 44px -18px ${rgba(light.primary, 0.38)}`,
    sheet: `0 -10px 40px ${rgba(light.text, 0.2)}`,
    /** Buttons (screens.html, `.btn`): a secondary one barely lifts, the main one casts ink. */
    control: `0 1px 2px ${rgba(light.text, 0.06)}`,
    main: `inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px ${rgba(light.text, 0.12)}, 0 12px 24px -12px ${rgba(light.primary, 0.6)}`,
    /** The web column's edges over the wash. */
    column: `0 0 0 1px ${rgba(light.divider, 0.6)}, 0 24px 64px -24px ${rgba(light.primary, 0.28)}`,
  },
  dark: {
    card: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 10px 28px -14px rgba(0,0,0,0.7)',
    cardAsk: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 22px 44px -18px rgba(0,0,0,0.8)',
    sheet: '0 -10px 40px rgba(0,0,0,0.55)',
    control: '0 1px 2px rgba(0,0,0,0.3)',
    main: 'inset 0 1px 0 rgba(255,255,255,0.1), 0 12px 24px -12px rgba(0,0,0,0.6)',
    column: '0 0 0 1px rgba(255,255,255,0.06), 0 24px 64px -24px rgba(0,0,0,0.7)',
  },
} as const;

/** The day elevation. Prefer useTheme().elevation in screens, so night works too. */
export const elevation = elevations.light;
