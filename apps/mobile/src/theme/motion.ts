import { Easing, FadeOut, ReduceMotion } from 'react-native-reanimated';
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

/** From the "What each moment does" table in docs/design/identity.md. */
export const pressScale = 0.97;
/** A picked date's check grows from this scale, with spring.settle. */
export const pickCheckFrom = 0.6;
/** Pixels. A card rises 8 into place; an error drops 4. */
export const travel = { rise: 8, drop: 4 } as const;

/**
 * A row whose date just moved stays lit this long. It is a rest and not a movement, so the limits of
 * `duration` are for the fades on each side of it.
 */
export const litFor = 1400;
/** The whole moment on the list, with room for its last frames: after it, the row is a plain one. */
export const movedFor = duration.confirm + litFor + duration.confirm;

/**
 * A card or list item leaves: it fades out in `quick` with `easing.exit`, on the UI thread, as a
 * Reanimated `exiting` animation. Taps already reach what is left on screen.
 */
export const leave = FadeOut.duration(duration.quick).easing(easing.exit);

/** The same exit when useReducedMotion() is true: the `reducedFade`, kept even when the OS asks. */
export const reducedLeave = FadeOut.duration(reducedFade.duration)
  .easing(reducedFade.easing)
  .reduceMotion(reducedFade.reduceMotion);
