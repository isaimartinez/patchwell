import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Visit } from '@/api/types';
import { AskPersonSheet } from '@/components/ask-person-sheet';
import { DeclineSheet } from '@/components/decline-sheet';
import { Enter } from '@/components/enter';
import { MovedStitch } from '@/components/moved-stitch';
import { PressableScale } from '@/components/pressable-card';
import { ProVisit } from '@/components/pro-visit';
import { ProposalOptions } from '@/components/proposal-options';
import { TopBar } from '@/components/top-bar';
import { VisitRow } from '@/components/visit-row';
import { queryClient } from '@/query';
import {
  duration,
  easing,
  leave,
  litFor,
  movedFor,
  pickCheckFrom,
  reducedFade,
  reducedLeave,
} from '@/theme/motion';
import { type } from '@/theme/tokens';
import { datesSent, keptDate, movedByPro, proposal, proVisit } from '@/testing/fake-api';
import { backToPhone, onWeb } from '@/testing/window';

// Rendered without the router, so Reanimated runs for real on Jest's timers.

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));

beforeEach(() => {
  mockReducedMotion = false;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
type Frame = { opacity?: number; width?: string; transform?: { scale?: number }[] };
/** The animated style right now, as Reanimated reports it in Jest. Marks hidden from screen readers count. */
const frame = (testID: string): Frame =>
  screen.getByTestId(testID, { includeHiddenElements: true }).props.jestAnimatedStyle.value;
const opacity = (testID: string) => frame(testID).opacity;
const scale = () => frame('press-scale').transform?.[0]?.scale;
const hidden = { includeHiddenElements: true };

async function renderButton() {
  await render(
    <PressableScale accessibilityRole="button" style={() => ({})}>
      <Text>Ask for a person</Text>
    </PressableScale>,
  );
  return screen.getByRole('button');
}

it('a list item fades in and rises 8 px, over duration.enter', async () => {
  await render(
    <Enter testID="item">
      <Text>Thursday</Text>
    </Enter>,
  );
  expect(screen.getByTestId('item')).toHaveAnimatedStyle({
    opacity: 0,
    transform: [{ translateY: 8 }],
  });

  await wait(duration.enter / 2);
  expect(opacity('item')).toBeGreaterThan(0);
  expect(opacity('item')).toBeLessThan(1);

  await wait(duration.enter);
  expect(screen.getByTestId('item')).toHaveAnimatedStyle({
    opacity: 1,
    transform: [],
  });
});

it('with reduced motion, a list item only fades, over duration.quick', async () => {
  mockReducedMotion = true;
  await render(
    <Enter testID="item">
      <Text>Thursday</Text>
    </Enter>,
  );
  expect(screen.getByTestId('item')).toHaveAnimatedStyle({
    opacity: 0,
    transform: [],
  });

  await wait(duration.quick + 20);
  expect(screen.getByTestId('item')).toHaveAnimatedStyle({
    opacity: 1,
    transform: [],
  });
});

it('a press scales to 0.97 and springs back', async () => {
  const button = await renderButton();

  await fireEvent(button, 'pressIn');
  await wait(duration.quick + 20);
  expect(screen.getByTestId('press-scale')).toHaveAnimatedStyle({ transform: [{ scale: 0.97 }] });

  await fireEvent(button, 'pressOut');
  await wait(duration.confirm);
  expect(scale()).toBeCloseTo(1, 3);
});

it('with reduced motion, a press does not scale', async () => {
  mockReducedMotion = true;
  const button = await renderButton();

  await fireEvent(button, 'pressIn');
  await wait(duration.quick + 20);
  expect(screen.getByTestId('press-scale')).toHaveAnimatedStyle({ transform: [{ scale: 1 }] });
});

const noInsets = {
  frame: { x: 0, y: 0, width: 0, height: 0 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function Sheet({ visible, kind }: { visible: boolean; kind: 'ask-person' | 'decline' }) {
  const shared = {
    visible,
    sending: false,
    failed: false,
    online: true,
    onConfirm: () => {},
    onClose: () => {},
  };
  return (
    <SafeAreaProvider initialMetrics={noInsets}>
      {kind === 'ask-person' ? (
        <AskPersonSheet {...shared} />
      ) : (
        <DeclineSheet
          {...shared}
          proFirstName="Dana"
          declineLabel="Thursday, January 14 stays booked."
          failedLabel="We couldn’t save that."
        />
      )}
    </SafeAreaProvider>
  );
}

it.each([
  ['ask-person', false],
  ['ask-person', true],
  ['decline', false],
  ['decline', true],
] as const)(
  'the %s sheet fades out over duration.quick when it closes (reduced motion: %s)',
  async (kind, reduced) => {
    mockReducedMotion = reduced;
    const { rerender } = await render(<Sheet kind={kind} visible />);
    await wait(duration.enter);

    await rerender(<Sheet kind={kind} visible={false} />);
    await wait(duration.quick / 2);
    expect(opacity(`${kind}-overlay`)).toBeGreaterThan(0);
    expect(opacity(`${kind}-overlay`)).toBeLessThan(1);
    expect(screen.getByTestId(`${kind}-overlay`)).toHaveProp('pointerEvents', 'none');

    await wait(duration.quick);
    expect(screen.queryByTestId(`${kind}-overlay`)).toBeNull();
  },
);

const thursday = { date: '2027-01-14', label: 'Thursday, January 14' };
const saturday = { date: '2027-01-16', label: 'Saturday, January 16' };
const width = () => parseFloat(frame('stitch-thread').width ?? 'NaN');

it('the stitch draws from the old date to the new one in duration.state, then the new date fills', async () => {
  await render(<MovedStitch from={thursday} to={saturday} play />);
  expect(width()).toBe(0);
  // Nothing draws while the thread has no width: no stub of its border.
  expect(opacity('stitch-thread')).toBe(0);
  expect(opacity('stitch-fill')).toBe(0);

  await wait(duration.state / 2);
  expect(width()).toBeGreaterThan(0);
  expect(width()).toBeLessThan(100);
  expect(opacity('stitch-thread')).toBeGreaterThan(0);
  expect(opacity('stitch-fill')).toBe(0);

  await wait(duration.state / 2 + 10);
  expect(width()).toBe(100);
  await wait(duration.quick / 2);
  expect(opacity('stitch-fill')).toBeGreaterThan(0);
  expect(opacity('stitch-fill')).toBeLessThan(1);

  await wait(duration.confirm - duration.state);
  expect(opacity('stitch-fill')).toBe(1);
  expect(opacity('stitch-new')).toBe(1);
});

it('with reduced motion, the stitch is already drawn and the new date fades in with reducedFade', async () => {
  mockReducedMotion = true;
  await render(<MovedStitch from={thursday} to={saturday} play />);
  expect(width()).toBe(100);
  expect(opacity('stitch-thread')).toBe(1);
  expect(opacity('stitch-fill')).toBe(1);
  expect(opacity('stitch-new')).toBe(0);

  await wait(duration.quick / 2);
  expect(opacity('stitch-new')).toBeGreaterThan(0);
  expect(opacity('stitch-new')).toBeLessThan(1);

  await wait(duration.quick / 2 + 10);
  expect(opacity('stitch-new')).toBe(1);
});

it('draws the old date small and the new one large, joined by 8 px dashes between two dots (#71)', async () => {
  await render(<MovedStitch from={thursday} to={saturday} play={false} />);
  const all = { includeHiddenElements: true };
  const styleOf = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID, all).props.style);

  const was = within(screen.getByTestId('stitch-old', all));
  expect(was.getByText('Was Thu', all)).toBeOnTheScreen();
  expect(was.getByText('January', all)).toBeOnTheScreen();
  const now = within(screen.getByTestId('stitch-new', all));
  expect(now.getByText('Now Sat', all)).toBeOnTheScreen();
  expect(now.getByText('January', all)).toBeOnTheScreen();
  const sizeOf = (text: ReturnType<typeof was.getByText>) =>
    StyleSheet.flatten(text.props.style).fontSize;
  expect(sizeOf(was.getByText('14', all))).toBe(type.dateTile.fontSize);
  expect(sizeOf(now.getByText('16', all))).toBe(type.dateHero.fontSize);

  expect(screen.getAllByTestId('stitch-dot', all)).toHaveLength(2);
  expect(
    StyleSheet.flatten(screen.getAllByTestId('stitch-dash', all)[0]?.props.style),
  ).toMatchObject({
    width: 8,
    height: 3,
  });
  expect(styleOf('stitch-thread')).toMatchObject({ gap: 6, overflow: 'hidden' });
});

it('on the panel of a wide window the stitch keeps its timings, and its fade with reduced motion (#71)', async () => {
  await render(<MovedStitch from={thursday} to={saturday} play onPrimary />);
  expect(width()).toBe(0);
  await wait(duration.state + 10);
  expect(width()).toBe(100);
  await wait(duration.confirm - duration.state);
  expect(opacity('stitch-fill')).toBe(1);

  await screen.unmount();
  mockReducedMotion = true;
  await render(<MovedStitch from={thursday} to={saturday} play onPrimary />);
  expect(width()).toBe(100);
  expect(opacity('stitch-new')).toBe(0);
  await wait(duration.quick + 10);
  expect(opacity('stitch-new')).toBe(1);
});

it('the stitch takes the sizes the entry gives it, with a line that crosses a very wide panel (#71)', async () => {
  onWeb(5120);
  const days = { was: type.dateHero, now: type.dateGiant };
  await render(<MovedStitch from={thursday} to={saturday} play={false} onPrimary days={days} />);
  const all = { includeHiddenElements: true };
  const sizeOf = (testID: string, day: string) =>
    StyleSheet.flatten(within(screen.getByTestId(testID, all)).getByText(day, all).props.style)
      .fontSize;

  expect(sizeOf('stitch-old', '14')).toBe(type.dateHero.fontSize);
  expect(sizeOf('stitch-new', '16')).toBe(type.dateGiant.fontSize);
  // A dash and its gap are 14 px. The line is never wider than the window.
  expect(screen.getAllByTestId('stitch-dash', all).length * 14).toBeGreaterThanOrEqual(5120);
  backToPhone();
});

it('the stitch does not play when the visit was already moved', async () => {
  await render(<MovedStitch from={thursday} to={saturday} play={false} />);

  expect(width()).toBe(100);
  expect(opacity('stitch-thread')).toBe(1);
  expect(opacity('stitch-fill')).toBe(1);
  expect(opacity('stitch-new')).toBe(1);
});

const { options } = proposal();

function Options({ picked }: { picked: string | null }) {
  return <ProposalOptions options={options} picked={picked} disabled={false} onPick={() => {}} />;
}

it('a picked date fills in duration.state and its check grows from 0.6', async () => {
  const { rerender } = await render(<Options picked={null} />);

  await rerender(<Options picked="po_16" />);
  expect(pickCheckFrom).toBe(0.6);
  expect(frame('pick-check').transform?.[0]?.scale).toBeCloseTo(pickCheckFrom, 2);
  expect(opacity('pick-fill-po_16')).toBe(0);

  await wait(duration.state / 2);
  expect(opacity('pick-fill-po_16')).toBeGreaterThan(0);
  expect(opacity('pick-fill-po_16')).toBeLessThan(1);

  await wait(duration.confirm);
  expect(opacity('pick-fill-po_16')).toBe(1);
  expect(frame('pick-check').transform?.[0]?.scale).toBeCloseTo(1, 2);
});

it('with reduced motion, the picked look fades in with reducedFade and nothing grows', async () => {
  mockReducedMotion = true;
  const { rerender } = await render(<Options picked={null} />);

  await rerender(<Options picked="po_16" />);
  expect(frame('pick-check').transform?.[0]?.scale).toBe(1);

  await wait(duration.quick / 2);
  expect(opacity('pick-fill-po_16')).toBeGreaterThan(0);
  expect(opacity('pick-fill-po_16')).toBeLessThan(1);

  await wait(duration.quick / 2 + 10);
  expect(opacity('pick-fill-po_16')).toBe(1);
});

function Several({ picked }: { picked: string[] }) {
  return (
    <ProposalOptions
      multiple
      label="Other days"
      options={options}
      picked={picked}
      disabled={false}
      onPick={() => {}}
    />
  );
}

it('with reduced motion, a day toggled on among several fades in with reducedFade and nothing grows', async () => {
  mockReducedMotion = true;
  const { rerender } = await render(<Several picked={[]} />);

  await rerender(<Several picked={['po_16']} />);
  expect(screen.getByRole('button', { name: 'Saturday, January 16' })).toHaveProp(
    'aria-pressed',
    true,
  );
  expect(frame('pick-check').transform?.[0]?.scale).toBe(1);

  await wait(duration.quick / 2);
  expect(opacity('pick-fill-po_16')).toBeGreaterThan(0);
  expect(opacity('pick-fill-po_16')).toBeLessThan(1);

  await wait(duration.quick / 2 + 10);
  expect(opacity('pick-fill-po_16')).toBe(1);
});

it('a day that turns "Taken" fades its new label in over duration.state', async () => {
  await render(
    <ProposalOptions
      options={options}
      picked={null}
      taken={[]}
      disabled={false}
      onPick={() => {}}
    />,
  );

  await screen.rerender(
    <ProposalOptions
      options={options}
      picked={null}
      taken={['po_16']}
      disabled={false}
      onPick={() => {}}
    />,
  );
  expect(opacity('taken-po_16')).toBe(0);

  await wait(duration.state / 2);
  expect(opacity('taken-po_16')).toBeGreaterThan(0);
  expect(opacity('taken-po_16')).toBeLessThan(1);

  await wait(duration.state);
  expect(opacity('taken-po_16')).toBe(1);
});

/** The pro's visit as the screen draws it, inside the query client its withdraw needs. */
const proVisitView = (now: Visit) => (
  <QueryClientProvider client={queryClient}>
    <ProVisit id="v1" visit={now} justMoved={false} online moving={false} />
  </QueryClientProvider>
);

it('the pro’s tag is still on open, and its new label fades in over duration.state after the offer', async () => {
  await render(proVisitView(proVisit()));
  expect(opacity('visit-tag')).toBe(1);

  await screen.rerender(proVisitView(datesSent()));
  expect(within(screen.getByTestId('visit-tag')).getByText('Waiting for Morgan')).toBeOnTheScreen();
  expect(opacity('visit-tag')).toBe(0);

  await wait(duration.state / 2);
  expect(opacity('visit-tag')).toBeGreaterThan(0);
  expect(opacity('visit-tag')).toBeLessThan(1);

  await wait(duration.state);
  expect(opacity('visit-tag')).toBe(1);
});

it('with reduced motion, the tag’s new label after the withdraw fades in with reducedFade', async () => {
  mockReducedMotion = true;
  await render(proVisitView(datesSent()));
  expect(opacity('visit-tag')).toBe(1);

  await screen.rerender(proVisitView(keptDate('pro')));
  expect(within(screen.getByTestId('visit-tag')).getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.getByTestId('visit-tag')).toHaveAnimatedStyle({
    opacity: 0,
    transform: [],
  });

  await wait(reducedFade.duration / 2);
  expect(opacity('visit-tag')).toBeGreaterThan(0);
  expect(opacity('visit-tag')).toBeLessThan(1);

  // reducedFade is quick, shorter than the state fade it replaces.
  await wait(reducedFade.duration / 2 + 10);
  expect(opacity('visit-tag')).toBe(1);
});

describe('a row of the list whose date just moved (#71)', () => {
  /** Thursday 14 to Friday 15. With `was`, it changed while the list was on screen. */
  const row = (was?: string) => (
    <VisitRow visit={movedByPro()} role="customer" was={was} onPress={() => {}} />
  );
  const inside = (testID: string) => within(screen.getByTestId(testID, hidden));
  const travelled = (testID: string) =>
    (frame(testID).transform as { translateY: number }[] | undefined)?.[0]?.translateY;

  it('takes the old day away, then brings the new one in and lights the card', async () => {
    await render(row('2027-01-14'));
    // The first frame is what the list showed before: the old day, and no light.
    expect(inside('day-was').getByText('14', hidden)).toBeTruthy();
    expect(inside('day-now').getByText('15', hidden)).toBeTruthy();
    expect(opacity('day-was')).toBe(1);
    expect(opacity('day-now')).toBe(0);
    expect(opacity('tile-light')).toBe(0);
    expect(opacity('row-light')).toBe(0);
    // Both days rise 8 px: the old one out of its place, and the new one into it.
    expect(travelled('day-was')).toBeCloseTo(0);
    expect(travelled('day-now')).toBe(8);

    await wait(duration.quick + 10);
    expect(opacity('day-was')).toBe(0);
    expect(travelled('day-was')).toBe(-8);
    expect(opacity('day-now')).toBeLessThan(1);

    await wait(duration.confirm - duration.quick + 20);
    expect(opacity('day-now')).toBe(1);
    expect(travelled('day-now')).toBeCloseTo(0);
    expect(opacity('tile-light')).toBe(1);
    expect(opacity('row-light')).toBe(1);
  });

  it('stays lit for a moment, and is a plain row again before the list forgets the move', async () => {
    await render(row('2027-01-14'));
    await wait(duration.confirm + litFor - 50);
    expect(opacity('tile-light')).toBe(1);
    expect(opacity('row-light')).toBe(1);

    await wait(movedFor - (duration.confirm + litFor - 50));
    expect(opacity('tile-light')).toBe(0);
    expect(opacity('row-light')).toBe(0);
    expect(opacity('day-now')).toBe(1);
  });

  it('with reduced motion, only fades: the old day is already gone and nothing travels', async () => {
    mockReducedMotion = true;
    await render(row('2027-01-14'));
    expect(opacity('day-was')).toBe(0);
    expect(opacity('day-now')).toBe(0);

    await wait(reducedFade.duration / 2);
    expect(opacity('day-now')).toBeGreaterThan(0);
    expect(opacity('day-now')).toBeLessThan(1);
    expect(travelled('day-now')).toBeCloseTo(0);

    await wait(reducedFade.duration / 2 + 30);
    expect(opacity('day-now')).toBe(1);
    expect(opacity('row-light')).toBe(1);
    await wait(litFor + reducedFade.duration + 50);
    expect(opacity('row-light')).toBe(0);
  });

  it('is drawn still when its date did not change here', async () => {
    await render(row());
    expect(inside('date-tile').getByText('15', hidden)).toBeTruthy();
    for (const part of ['day-was', 'tile-light', 'row-light'])
      expect(screen.queryByTestId(part, hidden)).toBeNull();
  });

  it('fades in "Moved from…" with the new date, and draws it still in any other row', async () => {
    const moved = movedByPro();
    const last_move = moved.last_move && { ...moved.last_move, from_label: 'Moved from Thu 14' };
    const tagged = (was?: string) => (
      <VisitRow visit={{ ...moved, last_move }} role="customer" was={was} onPress={() => {}} />
    );
    await render(tagged());
    expect(opacity('moved-tag')).toBe(1);
    await screen.unmount();

    await render(tagged('2027-01-14'));
    expect(opacity('moved-tag')).toBe(0);
    await wait(duration.state + 20);
    expect(opacity('moved-tag')).toBe(1);
  });
});

it('the links in the top bar scale when pressed, like every other button', async () => {
  await render(
    <TopBar
      back={{ label: 'Visits', onPress: () => {} }}
      right={{ label: 'Sign out', onPress: () => {} }}
    />,
  );

  for (const name of ['Visits', 'Sign out']) {
    const link = screen.getByRole('button', { name });
    await fireEvent(link, 'pressIn');
    await wait(duration.quick + 20);
    expect(within(link).getByTestId('press-scale')).toHaveAnimatedStyle({
      transform: [{ scale: 0.97 }],
    });
  }
});

it('a card or list item leaves by fading out in quick with easing.exit, or with the reduced fade', () => {
  expect(leave.getDuration()).toBe(duration.quick);
  expect(leave.easingV).toBe(easing.exit);
  expect(reducedLeave.getDuration()).toBe(reducedFade.duration);
  expect(reducedLeave.easingV).toBe(reducedFade.easing);
  expect(reducedLeave.reduceMotionV).toBe(reducedFade.reduceMotion);
});

it.each([
  [false, 'leave', leave],
  [true, 'reducedLeave', reducedLeave],
] as const)(
  'with reduced motion %s, an Enter with exit leaves with %s',
  async (reduced, _, exit) => {
    mockReducedMotion = reduced;
    await render(
      <>
        <Enter testID="leaves" exit>
          <Text>Saturday</Text>
        </Enter>
        <Enter testID="stays">
          <Text>Thursday</Text>
        </Enter>
      </>,
    );

    expect(screen.getByTestId('leaves').props.exiting).toBe(exit);
    expect(screen.getByTestId('stays').props.exiting).toBeUndefined();
  },
);
