import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { DayStrip, stripDays } from '@/components/day-strip';
import { openDays } from '@/testing/fake-api';
import { backToPhone, onWeb } from '@/testing/window';

afterEach(backToPhone);

// Booked on Thursday the 14th. Open: Saturday the 16th, Monday the 18th and Tuesday the 19th.
const booked = { date: '2027-01-14', label: 'Thursday, January 14' };
const window = { start: '2027-01-14', end: '2027-01-15', label: 'Jan 14 to 15' };
const cell = (date: string) =>
  within(screen.getByTestId(`day-${date}`, { includeHiddenElements: true }));
const hidden = { includeHiddenElements: true };

describe('the strip of days on a wide web window (#71)', () => {
  beforeEach(() => onWeb(1440));

  it('draws every day from the booked one, in whole weeks', () => {
    expect(stripDays(openDays(), booked.date)).toEqual([
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
      '2027-01-18',
      '2027-01-19',
      '2027-01-20',
    ]);
    // An open day before the booked one starts it, and a month's end is crossed.
    const early = openDays().map((day) => ({ ...day, date: '2027-01-30' }));
    expect(stripDays(early, '2027-02-06')).toHaveLength(14);
    expect(stripDays(early, '2027-02-06')[2]).toBe('2027-02-01');
  });

  it('says what each day is, and lets only the open ones be picked', async () => {
    const onPick = jest.fn();
    await render(
      <DayStrip
        label="Open days"
        booked={booked}
        options={openDays()}
        picked="pd_18"
        taken={['pd_19']}
        disabled={false}
        onPick={onPick}
      />,
    );

    expect(cell('2027-01-14').getByText('Booked')).toBeTruthy();
    expect(cell('2027-01-16').getByText('Open')).toBeTruthy();
    expect(cell('2027-01-18').getByText('Picked')).toBeTruthy();
    expect(cell('2027-01-19').getByText('Taken')).toBeTruthy();
    // The API did not list the 17th: it is drawn, with no word, no reason and nothing to tap.
    expect(cell('2027-01-17').queryByText(/[A-Z][a-z]{3,}/, hidden)).toBeNull();
    expect(cell('2027-01-17').queryByRole('radio', hidden)).toBeNull();

    expect(screen.getByLabelText('Open days')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    await fireEvent.press(screen.getByRole('radio', { name: 'Saturday, January 16' }));
    expect(onPick).toHaveBeenCalledWith('pd_16');
    expect(screen.getByRole('radio', { name: 'Monday, January 18' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Tuesday, January 19, taken' })).toBeDisabled();
  });

  it('marks the customer’s window when it is longer than a day, in the API’s words', async () => {
    const days = { booked, options: openDays(), picked: null, disabled: false, onPick: jest.fn() };
    await render(<DayStrip {...days} window={{ ...window, name: 'Your window' }} />);
    expect(screen.getAllByTestId('in-window', hidden)).toHaveLength(2);
    expect(screen.getByText('Your window: Jan 14 to 15')).toBeTruthy();

    const oneDay = { start: '2027-01-14', end: '2027-01-14', label: 'Jan 14' };
    await screen.rerender(<DayStrip {...days} window={{ ...oneDay, name: 'Your window' }} />);
    expect(screen.queryByTestId('in-window', hidden)).toBeNull();
    expect(screen.queryByText(/Your window/)).toBeNull();
  });

  it('takes several days as toggles, and stops at the most the API allows', async () => {
    await render(
      <DayStrip
        multiple
        full
        label="Other days"
        booked={booked}
        options={openDays()}
        picked={['pd_16', 'pd_18']}
        disabled={false}
        onPick={jest.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Saturday, January 16' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Tuesday, January 19' })).toBeDisabled();
  });

  it('only shows the days when nothing can be picked', async () => {
    await render(<DayStrip booked={booked} options={openDays()} picked={null} disabled />);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(cell('2027-01-16').getByText('Offered')).toBeTruthy();
  });

  it('says where a day of another strip can be picked', async () => {
    const [saturday, ...rest] = openDays();
    await render(
      <DayStrip
        booked={booked}
        options={rest}
        elsewhere={{ options: saturday ? [saturday] : [], word: 'Above' }}
        picked={null}
        disabled={false}
        onPick={jest.fn()}
      />,
    );
    expect(cell('2027-01-16').getByText('Above')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
  });

  it('says Taken in both strips when a day filled up', async () => {
    const [saturday, ...rest] = openDays();
    await render(
      <DayStrip
        booked={booked}
        options={rest}
        elsewhere={{ options: saturday ? [saturday] : [], word: 'Above' }}
        picked={null}
        taken={['pd_16']}
        disabled={false}
        onPick={jest.fn()}
      />,
    );
    expect(cell('2027-01-16').getByText('Taken')).toBeTruthy();
    expect(cell('2027-01-16').queryByText('Above')).toBeNull();
  });

  it('names the month over the first day drawn and over the first of a month', async () => {
    const late = openDays().map((day, index) => ({ ...day, date: `2027-02-0${index + 1}` }));
    const day = { date: '2027-01-28', label: 'Thursday, January 28' };
    await render(<DayStrip booked={day} options={late} picked={null} disabled />);
    expect(cell('2027-01-28').getByText('Jan', hidden)).toBeTruthy();
    expect(cell('2027-02-01').getByText('Feb', hidden)).toBeTruthy();
    expect(screen.getAllByText(/^(Jan|Feb)$/, hidden)).toHaveLength(2);
  });

  it('keeps the large chips when the days are too far apart for a strip', async () => {
    const far = openDays().map((day, index) => ({ ...day, date: `2027-0${index + 3}-01` }));
    await render(
      <DayStrip booked={booked} options={far} picked={null} disabled={false} onPick={jest.fn()} />,
    );
    expect(screen.queryByTestId('day-2027-01-14', hidden)).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
  });
});

it('on a phone the days stay the large chips', async () => {
  await render(
    <DayStrip
      booked={booked}
      options={openDays()}
      picked={null}
      disabled={false}
      onPick={jest.fn()}
    />,
  );
  expect(screen.queryByTestId('day-2027-01-14', hidden)).toBeNull();
  expect(screen.getAllByRole('radio')).toHaveLength(3);
});
