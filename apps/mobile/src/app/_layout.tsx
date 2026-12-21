import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { brand } from '@/brand';
import { WebColumn } from '@/components/web-column';
import { keepHistoryApart } from '@/frame';
import { queryClient, watchAppFocus, watchOnline } from '@/query';
import { watchOtherApps } from '@/sync';
import { useTabTitle } from '@/tab-title';
import { useTheme } from '@/theme/use-theme';
import { useWide } from '@/theme/use-wide';

SplashScreen.preventAutoHideAsync();
// Before the router takes its first step.
keepHistoryApart();

// Each screen paints its own background, so the navigator behind them paints none.
const navigation = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  const wide = useWide();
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
  useEffect(watchOtherApps, []);
  useTabTitle();

  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <WebColumn>
        <ThemeProvider value={navigation}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          >
            {/* The two sides stand on the page's wash (#71). */}
            <Stack.Screen
              name="both"
              options={{ contentStyle: { backgroundColor: 'transparent' } }}
            />
            {/* So do the entry, and the list and the visit, on a wide window. */}
            <Stack.Screen
              name="index"
              options={{
                contentStyle: { backgroundColor: wide ? 'transparent' : colors.background },
              }}
            />
            <Stack.Screen
              name="visits"
              options={{
                contentStyle: { backgroundColor: wide ? 'transparent' : colors.background },
              }}
            />
          </Stack>
        </ThemeProvider>
      </WebColumn>
    </QueryClientProvider>
  );
}
