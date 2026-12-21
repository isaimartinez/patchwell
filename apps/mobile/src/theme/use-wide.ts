import { Platform, useWindowDimensions, type ViewStyle } from 'react-native';

import { layout } from '@/theme/tokens';

/** A web window wide enough for more than one phone-wide column (#71). Never on iOS or Android. */
export function useWide() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= layout.wide;
}

/** Keeps a screen's content in a readable column inside the wide pane. Phones never reach it. */
export const paneColumn: ViewStyle = Platform.select({
  web: { width: '100%', maxWidth: layout.pane, alignSelf: 'center' },
  default: {},
});
