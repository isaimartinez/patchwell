import { brands, defaultBrand } from '../../brands/index.generated';
import type { Brand } from '../../brands/schema';

export type { Brand, BrandConfig, Palette } from '../../brands/schema';

/** Every bundled brand, by id. Tests use it to run once per brand. */
export const allBrands: readonly Brand[] = Object.values(brands);

/**
 * The brand `EXPO_PUBLIC_BRAND` names, or the default one. The build fixes it, so it never
 * changes while the app runs. app.config.ts refuses an unknown id before the bundle is built.
 */
export function brandFor(requested: string | undefined): Brand {
  const id = requested || defaultBrand;
  const brand = brands[id];
  if (!brand) {
    throw new Error(
      `EXPO_PUBLIC_BRAND is "${id}", which is not a folder in brands/. Known brands: ${Object.keys(brands).join(', ')}`,
    );
  }
  return brand;
}

export const brand: Brand = brandFor(process.env.EXPO_PUBLIC_BRAND);
