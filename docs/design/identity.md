# Visual identity: Glass

Picked on 2026-12-17 from five directions. It replaces Mend. Glass has a day theme and a night theme. The board that shows these tokens running in both themes is [`identity.html`](identity.html). Open it in any browser; it needs no network.

This file covers how the app looks and sounds, and [what a screen shows first](#what-comes-first). The product screens are in [`screens.html`](screens.html), built from these tokens.

## Idea

A calm, cool page under a faint blue-violet wash. The date that matters is set big, in deep ink.

- **A floating glass layer.** Only controls and navigation float: the back capsule, the links group and the message composer. They are frosted, and content scrolls beneath them. Content itself is solid. Never put glass in the content layer.
- **One signature: the running stitch.** It joins the old date to the new one, and only after the visit moved. It also edges the name patch. Never use it as a border, a divider or decoration. One exception, approved on 2026-12-21 (#71): the entry of a wide web window draws it once between two sample dates, to say what the product does before anyone signs in. A draft from the assistant shows "to" between the dates, with no stitch.
- **Calm by default.** One brand color, ink indigo. Everything else is a cool neutral, or is a status.
- **Built for outdoors.** High contrast in both themes, large type, large targets.

Avoid: lawn green, lime, orange or yellow buttons, bright saturated blue, leaf or grass marks, pill-shaped buttons, and a colored stripe on one side of a card. The brands in the [product notes](../research/product-notes.md) already use them. Visits have a day, never an hour.

### What it borrows

Ideas only, never assets.

| From | Idea |
|---|---|
| Apple HIG, Materials and Liquid Glass | A translucent layer that holds only controls and navigation, and floats above content that scrolls beneath it |
| Material 3 Expressive | A spring with a slight overshoot for press and enter. The picked date chip morphs to a rounder shape, radius 20 to 32 |
| Cal.com | Very large, tight numerals for the one date that matters, with almost no other color |
| recent.design | Small, quiet monospace uppercase labels (SAT, WAS THU, NOW SAT) around the big numbers |
| Radix Colors | Cool neutral steps with a job each: page, surface, a 3:1 control edge, and ink for fills and text |

## What comes first

Added on 2026-12-21. A screen can follow every token in this file and still hide the one thing a person has to do. These rules decide the order. The API still says what can be done; they say where it goes.

| Rule | What it means | Where it came from |
|---|---|---|
| **1. What waits for you comes first** | A visit that needs an answer goes above notices, news and history, with its button. One main action on the first view | Three old notices filled the customer's phone, and the visit that needed an answer was under them (#84) |
| **2. Known choices are tapped** | When the app knows the possible answers, it draws them with the control the product already has for them, such as the date chips. Writing is the fallback, one tap away | The assistant listed four dates in a sentence, and the customer had to type one back (#94) |
| **3. What is required is in sight** | A required choice comes before a long list, never after it. Optional fields go last | The reasons the pro must pick from were under every date |
| **4. A button that is off says what is missing** | In words, and in the order of the screen: the first missing thing from the top | "Pick a date first" is only right when the date is the first thing missing |
| **5. A notice that stopped being true is not drawn** | An old request for an answer goes away once it is answered. Other old notices fold behind the newest | "Pick one of two dates" stayed after the customer had picked |

**How to check it.** Open the screen at 390 × 844, and in the phones of `/both`, with old notices and a full list, not only on fresh data. Scroll nothing, and answer:

1. What does this person have to do here?
2. Can they see it, and its button?
3. Is there anything required that they cannot see, and that nothing on screen tells them about?

If the first view does not answer them, the order is wrong, even when every state and every token is right.

## Wordmark

- "Patchwell" in Geist Bold (700), capital P.
- **Patch version:** `onPrimary` on `primary`, radius 22, with a 2 px dashed inner edge in `stitchOnPrimary`, 7 px in from the edge. Use it once per screen at most.
- **Plain version:** `text` or `primary`, no stitch. Use it when the patch would be under 120 px wide, because the stitch stops being readable.
- Keep clear space around it equal to the height of the "P".

## Colors

Two themes with the same roles. The app follows the device setting, and a person can switch.

| Role | Day | Night | Use |
|---|---|---|---|
| `background` | `#EEF0F6` | `#10121C` | Page, under a faint wash |
| `surface` | `#FFFFFF` | `#1A1D2B` | Cards, inputs, chips |
| `text` | `#151829` | `#ECEEF7` | Main text |
| `textMuted` | `#4A5068` | `#A7ACC2` | Secondary text, mono labels |
| `primary` | `#2B2A66` | `#C3C2FF` | Main action, picked date, the new date, stitch |
| `primaryPressed` | `#1E1D4D` | `#ADACF5` | Main action while pressed |
| `onPrimary` | `#FFFFFF` | `#14142E` | Text on `primary` |
| `primarySoft` | `#E5E5F5` | `#26264A` | The proposed date, your own messages, pressed secondary button |
| `stitchOnPrimary` | `#B4B3E4` | `#4B4A9E` | Stitch on the patch |
| `border` | `#6C7290` | `#7D83A0` | Edge of anything you can tap or type in |
| `divider` | `#D9DCE6` | `#2A2E3E` | Lines between rows, loading blocks. Never the edge of a control |
| `disabled` | `#E2E4EB` | `#2A2D3B` | Fill of unavailable controls |
| `success` | `#17604B` | `#86D8B4` | Confirmed |
| `successSoft` | `#DCEEE6` | `#13302A` | Behind a success label |
| `warning` | `#694600` | `#EAC37C` | Waiting for someone |
| `warningSoft` | `#F5E9CC` | `#33280F` | Behind a warning label |
| `error` | `#9E1F36` | `#FF9EAD` | Not done, or needs a fix |
| `errorSoft` | `#F9E2E6` | `#3B1B24` | Behind an error label |
| `focus` | `#0B6A80` | `#8FD3EE` | Focus ring only: 3 px, 3 px away from the control |

### Measured contrast

Computed with the WCAG 2.x formula and rounded down, from the hex values above. All 21 pairs pass in both themes. The board computes them again from its own colors.

| Pair | Day | Night | Needs |
|---|---|---|---|
| `text` on `background` | 15.42 | 16.11 | 4.5 |
| `text` on `surface` | 17.57 | 14.45 | 4.5 |
| `text` on `primarySoft` | 14.11 | 12.43 | 4.5 |
| `textMuted` on `background` | 6.98 | 8.28 | 4.5 |
| `textMuted` on `surface` | 7.95 | 7.43 | 4.5 |
| `textMuted` on `disabled` | 6.26 | 6.06 | 4.5 |
| `onPrimary` on `primary` | 12.91 | 10.67 | 4.5 |
| `onPrimary` on `primaryPressed` | 15.69 | 8.54 | 4.5 |
| `primary` on `background` | 11.33 | 11.09 | 4.5 |
| `primary` on `surface` | 12.91 | 9.94 | 4.5 |
| `primary` on `primarySoft` | 10.36 | 8.55 | 4.5 |
| `success` on `successSoft` | 6.19 | 8.42 | 4.5 |
| `warning` on `warningSoft` | 7.02 | 8.67 | 4.5 |
| `error` on `errorSoft` | 6.30 | 7.85 | 4.5 |
| `error` on `surface` | 7.76 | 8.56 | 4.5 |
| `error` on `background` | 6.81 | 9.54 | 4.5 |
| `border` on `surface` | 4.72 | 4.48 | 3 |
| `border` on `background` | 4.14 | 4.99 | 3 |
| `stitchOnPrimary` on `primary` | 6.46 | 4.50 | 3 |
| `focus` on `surface` | 6.19 | 10.13 | 3 |
| `focus` on `background` | 5.44 | 11.30 | 3 |

Glass sits over moving content, so its contrast changes with what is under it. Text on glass uses `primary` or `text`, and the glass fill keeps it readable. That is not measured.

### Status is never color alone

| Status | Icon | Example label |
|---|---|---|
| Success | Check | Confirmed |
| Warning | Clock | Waiting |
| Error | Triangle with a mark | Not moved |

A picked date shows a check and the word "Picked". A taken date says "Taken".

## Glass layer

Three parts float, and nothing else:

| Part | Shape |
|---|---|
| Back capsule | 48 tall, radius 18 |
| Links group | Rows 56 tall, radius 24 |
| Message composer | A tray with radius 26 and 8 px padding around inputs with radius 18, so the corners are concentric |

| Value | Day | Night |
|---|---|---|
| Fill | the brand's `surface` at 62%: white, `rgb(255 255 255 / .62)` | the brand's `surface` at 66%: `rgb(26 29 43 / .66)` (was `rgb(30 33 48 / .66)` before #14) |
| Edge | 1 px, white at 90% | 1 px, white at 10% |
| Blur | 24, saturate 170% | 24, saturate 170% |
| Shadow | Inner top highlight white at 95%, `0 1px 2px` ink at 6%, `0 12px 32px -12px` `#2B2A66` at 30% | Inner top highlight white at 8%, `0 1px 2px` black at 30%, `0 12px 32px -12px` black at 60% |

- **iOS:** `BlurView` from `expo-blur` (UIVisualEffect, or UIGlassEffect where the OS has it). Tint `light` by day and `dark` by night, intensity about 60.
- **Android, or Reduce Transparency on:** no blur. Use a solid `surface` with a `divider` edge and elevation 3.
- **Web:** `backdrop-filter`. Without it, `@supports` falls back to solid `surface`.
- **Under the top bar:** a fade from `background` to transparent, so content does not collide with the back capsule. On web it uses `color-mix`; natively it is a `LinearGradient`.
- **The wash:** the page has a faint blue-violet wash, two soft radial gradients over `background`. It is dimmer by night. The board draws it in CSS; the native version is not decided.

## Typography

Both families use the SIL Open Font License 1.1 and have an Expo package for iOS, Android and web.

| Family | Package | Weights to load | Use |
|---|---|---|---|
| Geist | `apps/mobile/brands/patchwell/fonts/`, from `@expo-google-fonts/geist` | `Geist_400Regular`, `Geist_600SemiBold`, `Geist_700Bold` | Display and body |
| Geist Mono | `apps/mobile/brands/patchwell/fonts/`, from `@expo-google-fonts/geist-mono` | `GeistMono_500Medium` | Small uppercase labels: weekday, WAS and NOW, "to" |

Letter spacing is given in em, with the value in points for React Native in brackets. Nothing is under 15 px.

| Token | Font | Size / line | Letter spacing | Use |
|---|---|---|---|---|
| `display` | Geist 700 | 40 / 44 | -0.035em (-1.4) | One per screen at most |
| `title` | Geist 700 | 26 / 31 | -0.025em (-0.65) | Screen title, balanced lines |
| `heading` | Geist 600 | 21 / 26 | -0.015em (-0.3) | Card title |
| `dateNumber` | Geist 700 | 60 / 60 | -0.045em (-2.7) | Day number in a date chip |
| `dateCard` | Geist 700 | 48 / 48 | -0.04em (-1.9) | Day numbers in the "Change ready" card |
| `dateHero` | Geist 700 | 76 / 72 | -0.05em (-3.8) | The new date after a visit moved |
| `body` | Geist 400 | 17 / 26 | 0 | Default text |
| `bodyStrong` | Geist 700 | 17 / 26 | 0 | Emphasis inside text |
| `button` | Geist 600 | 17 / 24 | 0 | Buttons and links |
| `label` | Geist 600 | 16 / 20 | 0 | Field labels, status tags |
| `small` | Geist 400 | 15 / 22 | 0 | Secondary text. Nothing goes smaller |
| `monoLabel` | Geist Mono 500 | 15 / 20 | +0.05em (0.75) | Weekday, WAS and NOW, "to". Uppercase |

Sentence case everywhere, buttons included. Only `monoLabel` is uppercase, and it is never a sentence. Let text grow with the OS text size setting.

## Spacing, size, radius and elevation

| Group | Tokens |
|---|---|
| Spacing | `xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24, `2xl` 32, `3xl` 48 |
| Touch targets | 48 minimum, 56 for buttons and inputs, 132 tall for date chips. At least 8 between targets |
| Radius | `sm` 10 for tags, `md` 16 for buttons (never a full pill) and the stitch inside the patch, `input` 18 for inputs and the back capsule, `chip` 20 (`picked` 32), `patch` 22, `lg` 24 for cards, `tray` 26 for the composer, `newDate` 28, `sheet` 32 at the top corners. `sm`, `md`, `lg` and `patch` keep their Phase 1 names |
| Border | 1.5 for controls. 2 in `primary` for the proposed date. Cards have no outline |

Solid cards are separated by tone and a soft shadow, not by an outline. By day the shadows are tinted with ink. By night they are black, and cards get a faint inner top highlight instead.

| Elevation | Day | Night | Use |
|---|---|---|---|
| `flat` | none | none | Everything not listed below |
| `card` | `0 1px 2px rgb(21 24 41 / .06), 0 10px 28px -14px rgb(43 42 102 / .26)` | `inset 0 1px 0 rgb(255 255 255 / .04), 0 10px 28px -14px rgb(0 0 0 / .7)` | Cards and date chips |
| `cardAsk` | `0 1px 2px rgb(21 24 41 / .07), 0 22px 44px -18px rgb(43 42 102 / .38)` | `inset 0 1px 0 rgb(255 255 255 / .06), 0 22px 44px -18px rgb(0 0 0 / .8)` | The card that asks for an answer |
| `sheet` | `0 -10px 40px rgb(21 24 41 / .2)` | `0 -10px 40px rgb(0 0 0 / .55)` | Bottom sheets and dialogs |
| `scrim` | `rgb(21 24 41 / .42)` | `rgb(0 0 0 / .6)` | Behind a sheet |

Natively, shadows map to `shadowColor` `#2B2A66` by day and `#000000` by night, with opacity 0.25 to 0.6 on iOS, and to elevation 2 to 6 on Android.

## Wide web

On a web window of 1024 px or more (#71). Phones, narrow windows and native never see it.

| Piece | Rule |
|---|---|
| Layout | The visits on the left, 392 wide, over the wash. The open one on the right, in a column of 880 at most. The page stops at 1440 |
| The open row | Its date tile takes `primary`. No outline: that is for a proposed date |
| The panel | A visit opens with a panel in `primary`, radius 32, with two soft lights from the brand's palette: `stitchOnPrimary` at 30% from the top right and `focus` at 40% from the bottom left. All its text is `onPrimary`, and a test holds it at 4.5 to 1 where each light is strongest |
| The date | The day in `dateGiant`, 190/164, from 1280 px. Under that it is `dateHero`. The heading beside it says the full date, so the number is hidden from screen readers |
| The stitch | On the panel its line is `stitchOnPrimary` and the new date is `onPrimary` with `primary` text. Same timings, same reduced motion |
| The strip | Days in weeks of seven, from the booked date or the first option, whichever comes first. Each day that means something says so in a word: Booked, Open, Picked, Taken, Offered. A day the API did not list has a thin number, no word and no reason: the app does not know why |
| The month | "Dec" over the first day drawn and over the first of each month |
| The keys | Space picks the day in focus. The arrows pick the next or the one before, past the days that are off |
| The entry | A visit's panel beside the people, filling the window. Its type is a share of the window (`fluid` in `tokens.ts`), whichever of width and height gives less. The wordmark is `title` size in `onPrimary`. A patch keeps only its stitch, because the panel is the patch. The main button is `onPrimary` with `primary` text. The stitch draws once, between two sample dates |
| The window | A line in `stitchOnPrimary` under the customer's days, with its label from the API below. Only when it is longer than a day |

## Motion

Motion shows what changed. It starts from a tap or from new data, never blocks input, and never plays on a loop.

### `motion.ts`

```ts
import { Easing, ReduceMotion } from 'react-native-reanimated';
import type { WithSpringConfig, WithTimingConfig } from 'react-native-reanimated';

/** Milliseconds. Nothing is shorter than 150 or longer than 300. */
export const duration = {
  quick: 150, // press, exit, every reduced-motion fade
  state: 200, // picked, status, error, drawing the stitch
  enter: 240, // cards and list items arriving
  confirm: 300, // the whole confirmed moment
} as const;

export const easing = {
  standard: Easing.bezier(0.3, 0, 0.2, 1),
  enter: Easing.bezier(0.2, 0.8, 0.3, 1),
  exit: Easing.bezier(0.4, 0, 1, 1),
  fade: Easing.linear,
} as const;

/** Set mass every time: the Reanimated 4 default is 4, not 1. The tail past these times is under 1%. */
export const spring = {
  press: { mass: 1, stiffness: 700, damping: 44 }, // within 1% at 161 ms
  settle: { mass: 1, stiffness: 420, damping: 34 }, // within 1% at 206 ms
} as const satisfies Record<string, WithSpringConfig>;

/**
 * Use this when useReducedMotion() is true.
 * ReduceMotion.Never keeps the fade. With the default, Reanimated
 * jumps straight to the end when the OS asks for reduced motion.
 */
export const reducedFade = {
  duration: duration.quick,
  easing: easing.fade,
  reduceMotion: ReduceMotion.Never,
} as const satisfies WithTimingConfig;
```

The boards are plain HTML. identity.html samples the `motion.ts` springs into a CSS `linear()` curve. screens.html stands in for them with a curve that overshoots a little, `cubic-bezier(.25, 1.15, .4, 1)`. Where a board and `motion.ts` differ, `motion.ts` wins.

### What each moment does

| Moment | Normal | Reduced motion |
|---|---|---|
| Press a button, chip or the back capsule | Scales to 0.97 (the back capsule to 0.96) in `quick`, returns with `spring.press`. Color changes at once | Color changes with `reducedFade`. No scale |
| Card or list item enters | Fades in and rises 8 px. `enter`, `easing.enter` | Fades in. `reducedFade` |
| Card or list item leaves | Fades out. `quick`, `easing.exit` | Fades out. `reducedFade` |
| Pick a date | The chip fills in `state` and its radius morphs from 20 to 32 with `spring.settle`. The check grows from 0.6 with `spring.settle` | The picked look fades in. No morph. `reducedFade` |
| Status changes | The new label fades in. `state`, `easing.standard` | Same, with `reducedFade` |
| Error appears | Message fades in and drops 4 px. `state`, `easing.enter`. No shaking | Message fades in. `reducedFade` |
| Visit moved | The stitch draws left to right, from the old date to the new one, in `state`. The new date fills in `quick`, starting at 150. Total `confirm` | The stitch is already drawn. The new date fades in. `reducedFade` |
| A visit on the list moved | The old day rises 8 px and fades out in `quick`. The new day rises into its place in `quick`, starting at 150, while its tile fills with `primary` and its row with `primarySoft`. Total `confirm`. It stays lit for `litFor` (1.4 s), then fades back in `state` | The old day is already gone. The new day and the light fade in and out. `reducedFade` |
| Loading | Still placeholder blocks in `divider`, radius 8, no pulse. Content fades in over `quick` | Same, with `reducedFade` |
| Glass layers | They stay in place while content scrolls beneath. Their blur never animates | Same |

- **The stitch plays only after the API returns the moved visit.** It is the visual form of "a success message needs proof". The entry's sample dates (Wide web) are the one exception: they are no one's visit.
- **The list plays a move once, for whoever is looking.** It compares the day it showed with the day the API sends now, so it plays for the other person's change too. A change that lands while another screen covers the list, or with the app in the background, is drawn plainly: to play it later, the row would first have to go back to the old day. `litFor` is a rest, not a movement: the 300 ms limit is for the fades on each side of it.
- **The stitch:** 8 px dashes with 6 px gaps, 3 px thick, in `primary`, held between two solid 8 px dots, one at each end.
- **Haptics** (iOS and Android): selection when picking a date, success with the stitch, error when a change fails.

## Dark theme notes

- The app follows the device setting. The boards also let you pick day or night by hand.
- In the app today: Patchwell's palettes and fonts are in `apps/mobile/brands/patchwell/brand.json` (#14), and every other brand sets the same roles and passes the same contrast table. `src/theme/tokens.ts` reads both palettes from the build's brand, and `useTheme()` in `src/theme/use-theme.ts` returns the one in use. Night stays off (`followDeviceTheme = false`, and `userInterfaceStyle: 'light'` in `app.config.ts`) until every screen reads its colors from `useTheme()` instead of the static `colors`. Turning it on is those two lines. `expo-blur` is not installed yet; the first screen with a floating control adds it.
- Night is designed, not inverted. Every pair above was measured in both themes.
- `primary` becomes a light lavender, `#C3C2FF`, with dark text on it (`onPrimary` `#14142E`). The main button, the picked chip and the new date are light fills with dark text.
- Surfaces are lighter than the page, so tone does the work that shadows do by day.
- Shadows become black, and cards get a faint white highlight along the top edge.
- Glass becomes dark: a dark fill at 66% with a 10% white edge, and the iOS blur uses the `dark` tint.
- Status colors become light text on dark soft fills.
- The patch keeps its stitch, now in `#4B4A9E` on the light `primary`.

## Voice

A steady neighbor. Says what happened, then what to do.

1. Start with the fact. The reason comes next, in a few words.
2. Always say what still stands. People fear losing the visit they already had.
3. Write full dates with the weekday: "Saturday, April 10". Visits have a day, not an arrival time, so never add hours.
4. The button says what it does: "Move to Saturday", not "Submit".
5. No exclamation marks, no "oops", no blame, no jokes about problems.
6. Use people's names. Use "they" unless the person has stated their pronouns.

### Confirmations

| Say | Not |
|---|---|
| Done. Dana is coming Saturday, April 10. | Success! Your request has been processed. |
| Dates sent. Thursday stays booked until Morgan picks one. | Your proposal was submitted. |

Say "Done" only when the change is saved.

### Errors

| Situation | Say |
|---|---|
| The date was taken | That date was just taken. Your Thursday visit still stands, so pick another when you're ready. |
| No connection | You're offline, so nothing changed. Thursday still stands. Try again when you have signal. |
| A field needs a fix | Enter all 10 digits. |
| Our fault | We couldn't save that. Your Thursday visit still stands. Try again, or talk to a person. |

### Scheduling assistant

It sounds like the rest of the app. It does not pretend to be a person.

| Moment | Say |
|---|---|
| It prepared a change | Here's the change: Thursday, April 8 moves to Saturday, April 10. Nothing moves until you confirm. |
| It needs one detail | Saturday or Sunday? Dana has both days open. |
| The date does not work | Dana isn't free that Sunday. Saturday, April 10 and Monday, April 12 are open. |
| It can't help | I can't change that here. I can pass this chat to a person, so you won't have to repeat it. |

- Before the tap, it says "here's the change". After the API confirms, it says "done". It never mixes them.
- One question at a time.
- It offers a person whenever it is stuck or the customer asks.

## Not verified

- Reading either theme in real sunlight, or using it one-handed outdoors. Contrast is measured, sunlight is not.
- Text contrast on glass, which depends on the content beneath it.
- Blur performance on low-end Android. The plan there is a solid surface, and that is not tested either.
- Both themes on real iOS and Android devices: fonts, blur, shadows, springs and haptics. The boards are plain HTML, and `motion.ts` has only been type-checked.
- Simulation of color blindness. Every status has an icon and a word, so it should hold.
