import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Wordmark } from '@/components/wordmark';
import { colors, space, type } from '@/theme/tokens';

// Placeholder. The customer and pro areas replace it, one ticket at a time.
export default function Home() {
  return (
    <SafeAreaView style={styles.screen}>
      <Wordmark />
      <Text style={styles.text}>The app is set up. The first screens come next.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: space.xl, padding: space.xl },
  text: { ...type.body, color: colors.text },
});
