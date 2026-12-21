import { Platform, useWindowDimensions } from 'react-native';

import { layout } from '@/theme/tokens';

/** A web window wide enough for more than one phone-wide column (#71). Never on iOS or Android. */
export function useWide() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= layout.wide;
}
