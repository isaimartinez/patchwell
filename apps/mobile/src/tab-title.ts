import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { brand } from '@/brand';

/** What each screen is called in the browser's tab, by its route. */
const titles: Record<string, string> = {
  both: 'Both sides',
  visits: 'Your visits',
  'visits/[id]': 'Visit',
  'visits/[id]/move': 'Pick a new date',
  'visits/[id]/reschedule': 'When can you come?',
  'visits/[id]/assistant': 'Assistant',
};

/** "Your visits · " and the brand's name. The picker, and a route with no name, is the brand alone. */
export function tabTitle(segments: readonly string[]) {
  const title = titles[segments.join('/')];
  return title ? `${title} · ${brand.config.name}` : brand.config.name;
}

/** Names the browser's tab after the screen (#71), so the tabs and the history can be told apart. */
export function useTabTitle() {
  const title = tabTitle(useSegments());
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = title;
  }, [title]);
}
