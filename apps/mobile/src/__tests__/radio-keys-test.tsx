import { fireEvent, render, screen } from '@testing-library/react-native';

import { DayStrip } from '@/components/day-strip';
import { ProposalOptions } from '@/components/proposal-options';
import { openDays } from '@/testing/fake-api';
import { backToPhone, onWeb } from '@/testing/window';

afterEach(backToPhone);

// Jest draws native views, so the browser's radios are stand-ins here. The real keys were pressed
// in Chrome (docs/evidence/71/ui-pr6.md).
const radios = () => [1, 2, 3].map(() => ({ focus: jest.fn(), click: jest.fn() }));
type Radio = ReturnType<typeof radios>[number];

async function press(key: string, on: Radio | undefined, all: Radio[]) {
  const preventDefault = jest.fn();
  const querySelectorAll = jest.fn(() => all);
  const event = { key, target: on, currentTarget: { querySelectorAll }, preventDefault };
  await fireEvent(screen.getByLabelText('Open days'), 'keyDown', event);
  return { preventDefault, querySelectorAll };
}

const days = {
  label: 'Open days',
  options: openDays(),
  picked: null,
  disabled: false,
  onPick: jest.fn(),
};
const strip = <DayStrip {...days} booked={{ date: '2027-01-14', label: 'Thursday, January 14' }} />;

it.each([
  ['the strip', 1440, strip],
  ['the chips', 375, <ProposalOptions key="chips" {...days} />],
])('%s of days answers Space and the arrows on web (#71)', async (_, width, group) => {
  onWeb(width);
  await render(group);
  const all = radios();
  const [first, second, third] = all;

  const { preventDefault, querySelectorAll } = await press(' ', second, all);
  expect(second?.click).toHaveBeenCalledTimes(1);
  expect(preventDefault).toHaveBeenCalled();
  // The days that are off are not in the round.
  expect(querySelectorAll).toHaveBeenCalledWith('[role=radio]:not([aria-disabled=true])');

  await press('ArrowRight', second, all);
  expect(third?.focus).toHaveBeenCalledTimes(1);
  expect(third?.click).toHaveBeenCalledTimes(1);
  await press('ArrowDown', third, all); // from the last to the first
  expect(first?.click).toHaveBeenCalledTimes(1);
  await press('ArrowLeft', first, all);
  expect(third?.click).toHaveBeenCalledTimes(2);
});

it('leaves the other keys, and keys pressed outside a day, to the browser', async () => {
  onWeb(1440);
  await render(strip);
  const all = radios();
  expect((await press('Tab', all[0], all)).preventDefault).not.toHaveBeenCalled();
  expect((await press('Enter', all[0], all)).preventDefault).not.toHaveBeenCalled();
  expect((await press(' ', undefined, all)).preventDefault).not.toHaveBeenCalled();
  all.forEach((radio) => expect(radio.click).not.toHaveBeenCalled());
});
