import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { brand } from '@/brand';
import { WebColumn } from '@/components/web-column';
import { queryClient, watchAppFocus, watchOnline } from '@/query';
import { useTheme } from '@/theme/use-theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  // The build's brand's font files, by family name (#14).
  const [loaded, error] = useFonts(brand.fonts);
  // If a font fails to load, the app still opens with the system font. The web never waits, because
  // it has no splash screen to cover a blank page.
  const ready = Platform.OS === 'web' || loaded || error !== null;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  useEffect(watchAppFocus, []);
  useEffect(watchOnline, []);

  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <WebColumn>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
      </WebColumn>
    </QueryClientProvider>
  );
}
