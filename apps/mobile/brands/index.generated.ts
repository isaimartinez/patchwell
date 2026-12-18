// Written by scripts/brands.mjs from the folders in brands/. Do not edit it: run `npm run brands`.
// inputs: cd5ae80c38c3ea55
import type { Brand, BrandConfig } from './schema';

import patchwellConfig from './patchwell/brand.json';
import patchwellFont0 from './patchwell/fonts/Geist_700Bold.ttf';
import patchwellFont1 from './patchwell/fonts/Geist_400Regular.ttf';
import patchwellFont2 from './patchwell/fonts/Geist_600SemiBold.ttf';
import patchwellFont3 from './patchwell/fonts/GeistMono_500Medium.ttf';

/** Every brand folder, by id. */
export const brands: Readonly<Record<string, Brand>> = {
  patchwell: {
    id: 'patchwell',
    config: patchwellConfig as BrandConfig,
    fonts: {
      Geist_700Bold: patchwellFont0,
      Geist_400Regular: patchwellFont1,
      Geist_600SemiBold: patchwellFont2,
      GeistMono_500Medium: patchwellFont3,
    },
  },
};

/** The brand whose brand.json says "default": true. */
export const defaultBrand = 'patchwell';
