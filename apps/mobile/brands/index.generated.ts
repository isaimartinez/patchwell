// Written by scripts/brands.mjs from the folders in brands/. Do not edit it: run `npm run brands`.
// inputs: 7c27c9e1bb2c5550
import type { Brand, BrandConfig } from './schema';

import patchwellConfig from './patchwell/brand.json';
import patchwellFont0 from './patchwell/fonts/Geist_700Bold.ttf';
import patchwellFont1 from './patchwell/fonts/Geist_400Regular.ttf';
import patchwellFont2 from './patchwell/fonts/Geist_600SemiBold.ttf';
import patchwellFont3 from './patchwell/fonts/GeistMono_500Medium.ttf';
import quillmoorConfig from './quillmoor/brand.json';
import quillmoorFont0 from './quillmoor/fonts/SpaceGrotesk_700Bold.ttf';
import quillmoorFont1 from './quillmoor/fonts/SpaceGrotesk_400Regular.ttf';
import quillmoorFont2 from './quillmoor/fonts/SpaceGrotesk_600SemiBold.ttf';
import quillmoorFont3 from './quillmoor/fonts/SpaceMono_400Regular.ttf';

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
  quillmoor: {
    id: 'quillmoor',
    config: quillmoorConfig as BrandConfig,
    fonts: {
      SpaceGrotesk_700Bold: quillmoorFont0,
      SpaceGrotesk_400Regular: quillmoorFont1,
      SpaceGrotesk_600SemiBold: quillmoorFont2,
      SpaceMono_400Regular: quillmoorFont3,
    },
  },
};

/** The brand whose brand.json says "default": true. */
export const defaultBrand = 'patchwell';
