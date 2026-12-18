import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Wordmark } from '@/components/wordmark';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

// Placeholder. The customer and pro areas replace it, one ticket at a time.
export default function Home() {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <Wordmark />
      <Text style={[styles.text, { color: colors.text }]}>
        The app is set up. The first screens come next.
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: space.xl, padding: space.xl },
  text: type.body,
});
