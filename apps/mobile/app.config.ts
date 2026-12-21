import type { ExpoConfig } from 'expo/config';

import { BrandConfigError, chooseBrand, generatedFileProblems, loadBrands } from './brands/load';
import { appId } from './brands/schema';

// The build's brand is EXPO_PUBLIC_BRAND, or the brand folder marked "default": true (#14).
// loadBrands() checks every folder against brands/schema.js and throws with each problem, so a
// config that does not match stops `expo start` and `expo export` before anything is bundled. So
// does an index.generated.ts written from other folders or fonts, which the bundle reads.
const configs = loadBrands();
const stale = generatedFileProblems(configs);
if (stale.length > 0) throw new BrandConfigError(stale);
const id = chooseBrand(configs, process.env.EXPO_PUBLIC_BRAND);
const brand = configs[id]!;

const config: ExpoConfig = {
  name: brand.name,
  slug: id,
  version: '1.0.0',
  orientation: 'portrait',
  scheme: id,
  userInterfaceStyle: 'light',
  ios: { bundleIdentifier: appId(id) },
  android: { package: appId(id), predictiveBackGestureEnabled: false },
  web: {
    bundler: 'metro',
    output: 'single',
    name: brand.name,
    favicon: `./brands/${id}/${brand.icon}`,
  },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { backgroundColor: brand.colors.light.background }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  backgroundColor: brand.colors.light.background,
};

export default config;
