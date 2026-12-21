import { Dimensions, Platform } from 'react-native';

const phone = Dimensions.get('window');

/** A web window this wide, until `backToPhone`. */
export function onWeb(width: number) {
  jest.replaceProperty(Platform, 'OS', 'web');
  const window = { width, height: 900, scale: 1, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}

export function backToPhone() {
  jest.restoreAllMocks();
  Dimensions.set({ window: phone, screen: phone });
}
