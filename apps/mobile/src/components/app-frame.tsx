import { View } from 'react-native';

/** Only the web can hold the app inside the app. `app-frame.web.tsx` draws it there. */
export function AppFrame({ title }: { title: string; src: string }) {
  return <View accessibilityLabel={title} />;
}
