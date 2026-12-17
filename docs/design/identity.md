# Visual identity: Mend

Picked on 2026-12-17 from three directions. The board that shows these tokens running is [`identity.html`](identity.html). Open it in any browser; it needs no network.

This file covers the identity only. The product screens are in [`screens.html`](screens.html), built from these tokens.

## Idea

A patch is a repair you can see and trust. The look comes from workwear: the stitched name patch on a chore coat.

- **One signature: the running stitch.** It edges the name patch. Anywhere else, it means one thing: an old date was joined to a new one. Never use it as a border, a divider or decoration.
- **Calm by default.** One brand color. Everything else is neutral, or is a status.
- **Built for outdoors.** High contrast, large type and large targets.

Avoid: lawn green, lime, orange or yellow buttons, bright blue, leaf or grass marks, pill-shaped buttons, and a colored stripe on the side of a card. The brands in the [product notes](../research/product-notes.md) already use them.

## Wordmark

- "Patchwell" in Bricolage Grotesque Bold, capital P, letter spacing -2%.
- **Patch version:** white on `primary`, with a dashed inner edge in `stitchOnPrimary`. Use it once per screen at most.
- **Plain version:** `text` or `primary`, no stitch. Use it when the patch would be under 120 px wide, because the stitch stops being readable.
- Keep clear space around it equal to the height of the "P".

## Colors

Light theme only. A dark theme is not designed.

| Role | Hex | Use |
|---|---|---|
| `background` | `#EDEFEA` | Page |
| `surface` | `#FFFFFF` | Cards, inputs, chips |
| `text` | `#231A2C` | Main text |
| `textMuted` | `#5A5164` | Secondary text |
| `primary` | `#4A2A6A` | Main action, picked date, stitch |
| `primaryPressed` | `#371D52` | Main action while pressed |
| `onPrimary` | `#FFFFFF` | Text on `primary` |
| `primarySoft` | `#E7E0F0` | Quiet highlight, pressed secondary button |
| `stitchOnPrimary` | `#CDBCE0` | Stitch on the patch |
| `border` | `#857C90` | Edge of anything you can tap or type in |
| `divider` | `#D3D6CF` | Decorative lines only, never the edge of a control |
| `disabled` | `#DFE1DB` | Fill of unavailable controls |
| `success` / `successSoft` | `#1C5F4C` / `#DCEBE5` | Confirmed |
| `warning` / `warningSoft` | `#6F4A00` / `#F7E8C6` | Waiting for someone |
| `error` / `errorSoft` | `#9C2230` / `#F9E0E1` | Not done, or needs a fix |
| `focus` | `#1D5FD1` | Focus ring only: 3 px, 3 px away from the control |

### Measured contrast

Computed with the WCAG 2.x formula and rounded down. The board computes them again from its own colors.

| Pair | Ratio | Needs |
|---|---|---|
| `text` on `background` | 14.44 | 4.5 |
| `text` on `surface` | 16.72 | 4.5 |
| `text` on `primarySoft` | 12.99 | 4.5 |
| `textMuted` on `background` | 6.48 | 4.5 |
| `textMuted` on `surface` | 7.51 | 4.5 |
| `textMuted` on `disabled` | 5.69 | 4.5 |
| `onPrimary` on `primary` | 11.47 | 4.5 |
| `onPrimary` on `primaryPressed` | 14.38 | 4.5 |
| `primary` on `background` | 9.90 | 4.5 |
| `primary` on `surface` | 11.47 | 4.5 |
| `primary` on `primarySoft` | 8.91 | 4.5 |
| `success` on `successSoft` | 6.11 | 4.5 |
| `warning` on `warningSoft` | 6.51 | 4.5 |
| `error` on `errorSoft` | 6.24 | 4.5 |
| `error` on `surface` | 7.82 | 4.5 |
| `error` on `background` | 6.75 | 4.5 |
| `border` on `surface` | 3.97 | 3 |
| `border` on `background` | 3.43 | 3 |
| `stitchOnPrimary` on `primary` | 6.48 | 3 |
| `focus` on `surface` | 5.81 | 3 |
| `focus` on `background` | 5.02 | 3 |

### Status is never color alone

| Status | Icon | Example label |
|---|---|---|
| Success | Check | Confirmed |
| Warning | Clock | Waiting |
| Error | Triangle with a mark | Not moved |

A picked date shows a check and the word "Picked". A taken date says "Taken".

## Typography

Both families use the SIL Open Font License 1.1 and have an Expo package for iOS, Android and web.

| Family | Package | Weights to load |
|---|---|---|
| Bricolage Grotesque | `@expo-google-fonts/bricolage-grotesque` | `BricolageGrotesque_700Bold` |
| Atkinson Hyperlegible Next | `@expo-google-fonts/atkinson-hyperlegible-next` | `AtkinsonHyperlegibleNext_400Regular`, `_600SemiBold`, `_700Bold` |

Bricolage is for headings and date numbers, at 22 px or larger. Atkinson is for everything else. It was drawn for readers with low vision, and its zero has a slash.

| Token | Font | Size / line | Letter spacing | Use |
|---|---|---|---|---|
| `display` | Bricolage 700 | 36 / 40 | -0.7 | One per screen at most |
| `title` | Bricolage 700 | 28 / 32 | -0.5 | Screen title |
| `heading` | Bricolage 700 | 22 / 28 | -0.3 | Card title |
| `dateNumber` | Bricolage 700 | 36 / 36 | -0.7 | Day number in a date chip |
| `body` | Atkinson 400 | 17 / 26 | 0 | Default text |
| `bodyStrong` | Atkinson 700 | 17 / 26 | 0 | Emphasis inside text |
| `button` | Atkinson 600 | 18 / 24 | 0 | Buttons |
| `label` | Atkinson 600 | 16 / 20 | 0 | Field labels, status labels |
| `small` | Atkinson 400 | 15 / 22 | 0 | Secondary text. Nothing goes smaller |

Sentence case everywhere, buttons included. Let text grow with the OS text size setting.

## Spacing, size, radius and elevation

| Group | Tokens |
|---|---|
| Spacing | `xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24, `2xl` 32, `3xl` 48 |
| Touch targets | 48 minimum, 56 for buttons and inputs, 104 tall for date chips. At least 8 between targets |
| Radius | `sm` 6 for labels, `md` 12 for controls, `lg` 16 for cards, `patch` 20 for the name patch |
| Border | 1.5 for controls, 2 for secondary buttons and errors |

| Elevation | Value | Use |
|---|---|---|
| `flat` | none | Everything by default |
| `card` | `0 1px 0 rgba(35,26,44,0.10), 0 6px 18px -8px rgba(35,26,44,0.22)` | A card that asks for an answer |
| `sheet` | `0 -2px 24px rgba(35,26,44,0.24)` | Bottom sheets and dialogs |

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

### What each moment does

| Moment | Normal | Reduced motion |
|---|---|---|
| Press a button or card | Scales to 0.97 in `quick`, returns with `spring.press`. Color changes at once | Color changes at once. No scale |
| Card or list item enters | Fades in and rises 8 px. `enter`, `easing.enter` | Fades in. `reducedFade` |
| Card or list item leaves | Fades out. `quick`, `easing.exit` | Fades out. `reducedFade` |
| Pick a date | Fill changes in `state`. The check grows from 0.6 with `spring.settle` | The picked look fades in. `reducedFade` |
| Status changes | The new label fades in. `state`, `easing.standard` | Same, with `reducedFade` |
| Error appears | Message fades in and drops 4 px. `state`, `easing.enter`. No shaking | Message fades in. `reducedFade` |
| Visit moved | The stitch draws from the old date to the new one in `state`. The new date fills in `quick`, starting at 150. Total `confirm` | The stitch is already drawn. The new date fades in. `reducedFade` |
| Loading | Still placeholder blocks in `divider`, no pulse. Content fades in over `quick` | Same, with `reducedFade` |

- **The stitch plays only after the API returns the moved visit.** It is the visual form of "a success message needs proof".
- **Haptics** (iOS and Android): selection when picking a date, success with the stitch, error when a change fails.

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

- Reading this in real sunlight, or using it one-handed outdoors. Contrast is measured, sunlight is not.
- Fonts, shadows, springs and haptics on iOS, Android or Expo web. The board is plain HTML, and `motion.ts` has only been type-checked.
- Simulation of color blindness. Every status has an icon and a word, so it should hold.
