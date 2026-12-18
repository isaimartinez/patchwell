import { brands, defaultBrand } from '../../brands/index.generated';
import type { Brand } from '../../brands/schema';

export type { Brand, BrandConfig, Palette } from '../../brands/schema';

/** Every bundled brand, by id. Tests use it to run once per brand. */
export const allBrands: readonly Brand[] = Object.values(brands);

/**
 * The brand `EXPO_PUBLIC_BRAND` names, or the default one. The build fixes it, so it never
 * changes while the app runs. app.config.ts refuses an unknown id, or a stale generated file,
 * before the bundle is built.
 */
export function brandFor(requested: string | undefined): Brand {
  const id = requested || defaultBrand;
  const brand = brands[id];
  if (!brand) {
    throw new Error(
      `EXPO_PUBLIC_BRAND is "${id}", which is not in brands/index.generated.ts. Known brands: ${Object.keys(brands).join(', ')}. If brands/${id}/ exists, run \`npm run brands\`.`,
    );
  }
  return brand;
}

export const brand: Brand = brandFor(process.env.EXPO_PUBLIC_BRAND);
