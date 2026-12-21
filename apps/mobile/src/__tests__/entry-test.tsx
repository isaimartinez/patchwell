import { onlineManager } from '@tanstack/react-query';
import { act, renderRouter, screen, within } from 'expo-router/testing-library';
import { Platform, StyleSheet } from 'react-native';

import { brand } from '@/brand';
import { sampleMove } from '@/components/entry-panel';
import { backToPhone, onWeb } from '@/testing/window';
import { fluidType } from '@/theme/fluid';
import { layout } from '@/theme/tokens';

const customer = brand.config.demoPeople.find((person) => person.role === 'customer')!;
const pro = brand.config.demoPeople.find((person) => person.role === 'pro')!;
const all = { includeHiddenElements: true };

afterEach(() => {
  backToPhone();
  onlineManager.setOnline(true);
});

describe('the entry on a wide web window (#71)', () => {
  it('says what the demo is, with the brand’s own people, beside who is using it', async () => {
    onWeb(1440);
    await renderRouter('./src/app');

    const panel = within(await screen.findByTestId('entry-panel'));
    expect(panel.getByText(/^One visit,\s+two people,\s+one date\.$/)).toBeOnTheScreen();
    expect(
      panel.getByText(
        `${pro.name} can’t make Saturday. ${customer.name} picks Monday. Both see it at once.`,
      ),
    ).toBeOnTheScreen();
    expect(panel.getByText(brand.config.wordmark.text)).toBeOnTheScreen();
    expect(screen.getAllByTestId('wordmark')).toHaveLength(1);
    expect(screen.getByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
  });

  it('puts both sides first, then a card per person', async () => {
    onWeb(1440);
    await renderRouter('./src/app');
    await screen.findByTestId('entry-panel');

    const buttons = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
    expect(buttons).toEqual([
      'See both sides at once',
      ...brand.config.demoPeople.map((person) => `Continue as ${person.name}, ${person.role}`),
    ]);
  });

  it('stitches a sample Saturday to the Monday after it, hidden from screen readers', async () => {
    onWeb(1440);
    await renderRouter('./src/app');
    await screen.findByTestId('entry-panel');

    expect(screen.queryByTestId('stitch-old')).toBeNull();
    const { from, to } = sampleMove(new Date());
    const was = within(screen.getByTestId('stitch-old', all));
    expect(was.getByText('Was Sat', all)).toBeOnTheScreen();
    expect(was.getByText(String(Number(from.date.slice(8))), all)).toBeOnTheScreen();
    const now = within(screen.getByTestId('stitch-new', all));
    expect(now.getByText('Now Mon', all)).toBeOnTheScreen();
    expect(now.getByText(String(Number(to.date.slice(8))), all)).toBeOnTheScreen();
  });

  it.each([1024, 2560])('takes the whole page at %i px', async (width) => {
    onWeb(width);
    await renderRouter('./src/app');
    await screen.findByTestId('entry-panel');

    expect(StyleSheet.flatten(screen.getByTestId('web-column').props.style).maxWidth).toBe('100%');
  });

  it('stands on the page’s wash: nothing between them paints a background', async () => {
    onWeb(1440);
    await renderRouter('./src/app');
    let above = (await screen.findByTestId('entry-panel')).parent;

    const painted = [];
    while (above && above.props.testID !== 'web-page') {
      const { backgroundColor } = StyleSheet.flatten(above.props.style) ?? {};
      if (backgroundColor && backgroundColor !== 'transparent') painted.push(backgroundColor);
      above = above.parent;
    }
    expect(above).not.toBeNull();
    expect(painted).toEqual([]);
  });

  it('offline, says so and turns every button off', async () => {
    onWeb(1440);
    await renderRouter('./src/app');
    await screen.findByTestId('entry-panel');
    await act(async () => onlineManager.setOnline(false));

    expect(screen.getByText('You’re offline. Signing in needs signal.')).toBeOnTheScreen();
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
  });

  it('keeps the one column, with no panel, on a phone-wide window', async () => {
    onWeb(375);
    await renderRouter('./src/app');
    await screen.findByText(brand.config.strings.signInHeading);

    expect(screen.queryByTestId('entry-panel')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('web-column').props.style).maxWidth).toBe(
      layout.column,
    );
  });

  it('has no panel on iOS and Android, however wide', async () => {
    onWeb(1440);
    jest.replaceProperty(Platform, 'OS', 'ios');
    await renderRouter('./src/app');
    await screen.findByText(brand.config.strings.signInHeading);

    expect(screen.queryByTestId('entry-panel')).toBeNull();
  });
});

describe('the sample move', () => {
  it.each([
    ['a Tuesday', new Date(2026, 11, 22, 23, 30), '2026-12-26', '2026-12-28'],
    ['a Friday', new Date(2026, 11, 25, 12), '2026-12-26', '2026-12-28'],
    ['a Saturday, which is today', new Date(2026, 11, 26, 0, 5), '2027-01-02', '2027-01-04'],
    ['a Sunday', new Date(2026, 11, 27, 12), '2027-01-02', '2027-01-04'],
    ['a week that ends the month', new Date(2027, 0, 29, 12), '2027-01-30', '2027-02-01'],
  ])('from %s is the next Saturday and the Monday after it', (_, today, from, to) => {
    expect(sampleMove(today)).toMatchObject({ from: { date: from }, to: { date: to } });
  });
});

describe('type that follows the window', () => {
  const size = (width: number, height: number) => fluidType('headline', { width, height }).fontSize;

  it('grows with the window', () => {
    expect(size(1440, 900)).toBeGreaterThan(size(1024, 900));
    expect(size(2560, 1320)).toBeGreaterThan(size(1440, 900));
  });

  it('shrinks in a low window, so the panel fits', () => {
    expect(size(1440, 640)).toBeLessThan(size(1440, 900));
  });

  it('stays between its smallest and its largest', () => {
    expect(size(100, 100)).toBe(52);
    expect(size(9000, 9000)).toBe(150);
  });
});
