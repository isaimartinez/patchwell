import { act, renderHook } from '@testing-library/react-native';

import { brand } from '@/brand';
import { tabTitle, useTabTitle } from '@/tab-title';
import { backToPhone, onWeb } from '@/testing/window';

let mockSegments: string[] = [];
jest.mock('expo-router', () => ({ useSegments: () => mockSegments }));

const { name } = brand.config;
const page = { title: 'before' };

beforeEach(() => {
  page.title = 'before';
  Object.assign(globalThis, { document: page });
});
afterEach(backToPhone);

it.each([
  [[], name],
  [['both'], `Both sides · ${name}`],
  [['visits'], `Your visits · ${name}`],
  [['visits', '[id]'], `Visit · ${name}`],
  [['visits', '[id]', 'move'], `Pick a new date · ${name}`],
  [['visits', '[id]', 'reschedule'], `When can you come? · ${name}`],
  [['visits', '[id]', 'assistant'], `Assistant · ${name}`],
  [['+not-found'], name],
])('names the tab of %j (#71)', (route, title) => {
  expect(tabTitle(route)).toBe(title);
});

it('follows the screen on web', async () => {
  onWeb(1440);
  mockSegments = ['visits'];
  const { rerender } = await renderHook(() => useTabTitle());
  expect(page.title).toBe(`Your visits · ${name}`);

  mockSegments = ['visits', '[id]'];
  await act(async () => rerender({}));
  expect(page.title).toBe(`Visit · ${name}`);
});

it('touches nothing on iOS and Android', async () => {
  mockSegments = ['visits'];
  await renderHook(() => useTabTitle());
  expect(page.title).toBe('before');
});
