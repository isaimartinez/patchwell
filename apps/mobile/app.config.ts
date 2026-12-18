import type { ExpoConfig } from 'expo/config';

import { chooseBrand, loadBrands } from './brands/load';

// The build's brand is EXPO_PUBLIC_BRAND, or the brand folder marked "default": true (#14).
// loadBrands() checks every folder against brands/schema.js and throws with each problem, so a
// config that does not match stops `expo start` and `expo export` before anything is bundled.
const configs = loadBrands();
const id = chooseBrand(configs, process.env.EXPO_PUBLIC_BRAND);
const brand = configs[id]!;

const config: ExpoConfig = {
  name: brand.name,
  slug: id,
  version: '1.0.0',
  orientation: 'portrait',
  scheme: id,
  userInterfaceStyle: 'light',
  ios: { bundleIdentifier: `com.${id.replace(/-/g, '')}.app` },
  android: { package: `com.${id.replace(/-/g, '')}.app`, predictiveBackGestureEnabled: false },
  web: { bundler: 'metro', output: 'single', name: brand.name },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { backgroundColor: brand.colors.light.background }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  backgroundColor: brand.colors.light.background,
};

export default config;
