import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Haptics on iOS and Android only. A haptic that fails is never worth an error on screen.
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

function notify(type: Haptics.NotificationFeedbackType) {
  if (supported) Haptics.notificationAsync(type).catch(() => {});
}

/** A date picked. */
export function hapticPicked() {
  if (supported) Haptics.selectionAsync().catch(() => {});
}

/** A change the API confirmed. */
export function hapticConfirmed() {
  notify(Haptics.NotificationFeedbackType.Success);
}

/** A change that failed. */
export function hapticFailed() {
  notify(Haptics.NotificationFeedbackType.Error);
}
