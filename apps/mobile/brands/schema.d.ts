// Types for schema.js and for every brands/<id>/brand.json.

export type ColorRole =
  | 'background'
  | 'surface'
  | 'text'
  | 'textMuted'
  | 'primary'
  | 'primaryPressed'
  | 'onPrimary'
  | 'primarySoft'
  | 'stitchOnPrimary'
  | 'border'
  | 'divider'
  | 'disabled'
  | 'success'
  | 'successSoft'
  | 'warning'
  | 'warningSoft'
  | 'error'
  | 'errorSoft'
  | 'focus';

export type Scheme = 'light' | 'dark';
export type FontRole = 'display' | 'regular' | 'semibold' | 'bold' | 'mono';
export type Palette = { readonly [Role in ColorRole]: string };

export type BrandConfig = {
  readonly name: string;
  readonly default?: boolean;
  readonly wordmark: {
    readonly text: string;
    readonly font: FontRole;
    readonly letterSpacing: number;
    readonly style: 'patch' | 'plain';
  };
  readonly fonts: {
    readonly [Role in FontRole]: { readonly family: string; readonly file: string };
  };
  readonly fontLicense: string;
  /** The browser tab's icon, a square .png in the brand's folder (#71). */
  readonly icon: string;
  readonly colors: { readonly [S in Scheme]: Palette };
  readonly strings: { readonly signInHeading: string; readonly personTeam: string };
  readonly demoPeople: readonly {
    readonly name: string;
    readonly role: 'customer' | 'pro';
    readonly email: string;
  }[];
};

/** A brand as the app bundles it: its config and its font files, by family name. */
export type Brand = {
  readonly id: string;
  readonly config: BrandConfig;
  readonly fonts: Readonly<Record<string, number | string>>;
};

export const colorRoles: readonly ColorRole[];
export const schemes: readonly Scheme[];
export const fontRoles: readonly FontRole[];
export const wordmarkStyles: readonly ('patch' | 'plain')[];
export const stringKeys: readonly string[];
export const contrastPairs: readonly (readonly [ColorRole, ColorRole, number])[];
export function contrastRatio(a: string, b: string): number;
export function hsl(hex: string): { hue: number; saturation: number; lightness: number };
export const avoidedHue: {
  readonly from: number;
  readonly to: number;
  readonly minSaturation: number;
};
export function avoidedPrimary(hex: string): string | null;
export function importName(id: string): string;
export function appId(id: string): string;
export function contrastFailures(palette: Palette): string[];
export function validateBrand(
  id: string,
  config: unknown,
  fileExists?: (path: string) => boolean,
): string[];
export function validateBrandSet(configs: Record<string, unknown>): string[];
