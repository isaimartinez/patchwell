import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AskPersonSheet } from '@/components/ask-person-sheet';
import { Enter } from '@/components/enter';
import { PressableScale } from '@/components/pressable-card';
import { TopBar } from '@/components/top-bar';
import { duration } from '@/theme/motion';

// Rendered without the router, so Reanimated runs for real on Jest's timers.

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));

beforeEach(() => {
  mockReducedMotion = false;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
type Frame = { opacity?: number; transform?: { scale?: number }[] };
/** The animated style right now, as Reanimated reports it in Jest. */
const frame = (testID: string): Frame => screen.getByTestId(testID).props.jestAnimatedStyle.value;
const opacity = (testID: string) => frame(testID).opacity;
const scale = () => frame('press-scale').transform?.[0]?.scale;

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
    transform: [{ translateY: 0 }],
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
    transform: [{ translateY: 0 }],
  });

  await wait(duration.quick + 20);
  expect(screen.getByTestId('item')).toHaveAnimatedStyle({
    opacity: 1,
    transform: [{ translateY: 0 }],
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

function Sheet({ visible }: { visible: boolean }) {
  return (
    <SafeAreaProvider initialMetrics={noInsets}>
      <AskPersonSheet
        visible={visible}
        sending={false}
        failed={false}
        online
        onConfirm={() => {}}
        onClose={() => {}}
      />
    </SafeAreaProvider>
  );
}

it.each([false, true])(
  'the sheet fades out over duration.quick when it closes (reduced motion: %s)',
  async (reduced) => {
    mockReducedMotion = reduced;
    const { rerender } = await render(<Sheet visible />);
    await wait(duration.enter);

    await rerender(<Sheet visible={false} />);
    await wait(duration.quick / 2);
    expect(opacity('ask-person-overlay')).toBeGreaterThan(0);
    expect(opacity('ask-person-overlay')).toBeLessThan(1);
    expect(screen.getByTestId('ask-person-overlay')).toHaveProp('pointerEvents', 'none');

    await wait(duration.quick);
    expect(screen.queryByTestId('ask-person-overlay')).toBeNull();
  },
);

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
