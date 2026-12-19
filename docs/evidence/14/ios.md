# iOS evidence for #14

`main` at `5838b4c`, two Debug builds from `expo prebuild` (the `ios/` folder is generated and ignored by git), one per brand, with CocoaPods 1.16.2 and Xcode 27.1, run on the iOS Simulator (iOS 27.0). Metro served the JavaScript with the same `EXPO_PUBLIC_BRAND` as the build. The API was `php artisan serve` on a freshly seeded database (`migrate:fresh --seed`), behind the same small local proxy as PR #31 (`../12/ios.md`). Run on 2026-12-18 between 22:54 and 23:29 UTC. No app code was changed.

- Patchwell: `EXPO_PUBLIC_BRAND=patchwell npx expo prebuild --platform ios`, built as the `Patchwell` scheme.
- Quillmoor: the same with `EXPO_PUBLIC_BRAND=quillmoor` and `--clean`, built as the `Quillmoor` scheme.

Devices: iPhone 18 Pro for both walks, iPhone 17e and iPhone 18 Pro Max for sizes. Screenshots are scaled to 900 px tall.

## One build per brand

| Check | Patchwell | Quillmoor |
| --- | --- | --- |
| The installed app (read from its `Info.plist` on the simulator) | Display name `Patchwell`, bundle id `com.patchwell.app` | Display name `Quillmoor`, bundle id `com.quillmoor.app`, URL scheme `quillmoor`. Both apps were installed side by side on the same simulator |
| Sign-in: name, wordmark, heading and the brand's sample people | pass: the boxed Patchwell wordmark, "Who’s using the app?", Morgan, Dana and Kai ![](ios/patchwell-sign-in.png) | pass: the plain plum Quillmoor wordmark, "Who’s signing in?", Rowan, Avery and Jules ![](ios/quillmoor-sign-in.png) |
| Colors and fonts | pass: indigo primary and Geist, as in #31 | pass: the primary button is `#5A1F5E` and the background `#F3EFF2`, both sampled from the screenshot's pixels, and the text is Space Grotesk, with the mono font on the date cards' weekdays (read by eye). No Patchwell color or font on any screen walked |
| Sign-in uses the brand | pass: Morgan's token was issued for user 1 (`patchwell`) | pass: tapping Rowan issued a token for user 4, Rowan, brand `quillmoor`. Against the same server, Rowan with brand `patchwell` and Morgan with brand `quillmoor` both got 404 |
| Customer list | pass ![](ios/patchwell-list-customer.png) | pass ![](ios/quillmoor-list-customer.png) |
| Pro list | pass: Dana ![](ios/patchwell-list-pro.png) | pass: Avery, with Rowan's moved visit ![](ios/quillmoor-list-pro.png) |
| Empty list | Kai, in #31 (`../12/ios/8-empty-pro.png`) | pass: Jules ![](ios/quillmoor-empty-pro.png) |
| Open proposal (#13) | in #31 and `../15/ios/6-proposal-open.png` | pass: Avery's dates, "Answer Avery’s dates first" ![](ios/quillmoor-dates.png) |
| Change the date (#15) | `../15/ios.md` | pass: Avery's open days, then "Done. Avery is coming Monday, December 28." The newest event was `Visit Moved` with brand `quillmoor` for user 4 ![](ios/quillmoor-move-picker.png) ![](ios/quillmoor-moved.png) |
| The pro sees the move | `../15/ios/3-pro-sees-the-move.png` | pass: "Rowan moved it to Tuesday, December 29" ![](ios/quillmoor-pro-sees-move.png) |
| "Ask for a person" names the brand's team | `../16/ios/5-ask-person-sheet.png` | pass: "Someone from the Quillmoor team will see this visit…" ![](ios/quillmoor-ask-person.png) |
| The assistant (#16) | `../16/ios.md` | pass, see `../16/ios.md`: the draft, the confirm and three events with brand `quillmoor` |
| Launch screen color | not checked | The generated `SplashScreenBackground` color is `#F3EFF2`, Quillmoor's day background (read from `ios/Quillmoor/Images.xcassets`). Seeing it on screen is **unverified**: a Debug build shows Metro's "Bundling" view first |

Reduce Motion was on for the whole Quillmoor walk. The picked date's look and the moved screen behaved as in Patchwell (`../15/ios.md`). `src/theme/motion.ts` has no brand value.

## Text size

Dynamic Type at XXXL on the iPhone 17e, Patchwell, after restarting the app (a running app kept the old size): the sign-in grows and wraps, and nothing is clipped. The first button's label wraps to two lines with little room above and below, the same as in #31 ![](ios/size-small-sign-in-text-xxxl.png). The other screens at XXXL are in `../15/ios.md` and `../16/ios.md`. Quillmoor was not checked at XXXL or on the small and large phones: **unverified**. Its font is wider than Geist, so its wrapping can differ.

## Not covered

- Offline, haptics, Android, a release build and a real phone: **unverified**.
- A Quillmoor build at other text sizes and phone sizes: **unverified** (see above).
