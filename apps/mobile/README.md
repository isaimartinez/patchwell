# Patchwell mobile

Expo SDK 58 (React Native 0.88) with expo-router. One app for customers and pros, on iOS, Android and web. Needs Node 24.

```bash
npm ci
npm run web        # http://localhost:8081
npm test
npm run lint       # `npm run format` fixes what it can
npm run typecheck
npm run build:web  # static build in dist/
```

The app calls the API at `EXPO_PUBLIC_API_URL`, `http://localhost:8000/api/v1` by default. The token is kept in memory only.

## Brands

The code holds no brand (#14). Each brand is a folder in `brands/<id>/`: `brand.json` (name, wordmark, every color role by day and by night, font families, the brand strings and the sample people to sign in as), its font files and their license. `EXPO_PUBLIC_BRAND` picks one when the app is built; without it, the build uses the folder whose `brand.json` says `"default": true`. Sign-in sends the brand, and the API only finds people of that brand.

```bash
EXPO_PUBLIC_BRAND=patchwell npm run web
npm run brands      # after adding or changing a brand folder: checks it and writes brands/index.generated.ts
```

`brands/schema.js` is the schema: every color role of `docs/design/identity.md` in both themes, the contrast pairs of its "Measured contrast" table, and a primary that is not green, yellow-green, yellow or orange. `app.config.ts` runs the same check, so a config that breaks it, or an unknown `EXPO_PUBLIC_BRAND`, stops `expo start` and `expo export` with the list of problems. The gate fails if `index.generated.ts` is out of date, and `scripts/brand-scan.mjs` fails if a brand's name, colors or fonts appear in `src/` or in the API's `app/`.

To add a brand: copy a folder, change its values and fonts (open-licensed, with the license file), run `npm run brands`, and seed its people in the API's `DemoSeeder`. No hand-written code changes.

Sizes, spacing, radius and motion live in `src/theme` and come from `docs/design/identity.md`, shared by every brand.
