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

The app calls the API at `EXPO_PUBLIC_API_URL`, `http://localhost:8000/api/v1` by default. Sign-in offers the seeded sample people from `src/demo-people.ts` and sends the build's brand, `EXPO_PUBLIC_BRAND` (`patchwell` by default); the API only finds people of that brand. The token is kept in memory only.

Colors, type and motion live in `src/theme` and come from `docs/design/identity.md`.
