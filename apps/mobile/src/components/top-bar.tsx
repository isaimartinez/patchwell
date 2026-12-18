import { StyleSheet, Text, View } from 'react-native';

import { brand } from '@/brand';
import { PressableScale } from '@/components/pressable-card';
import { colors, fonts, radius, size, space, type } from '@/theme/tokens';

type Link = { label: string; onPress: () => void; disabled?: boolean };

/** The plain wordmark, or a way back, and an optional action on the right. */
export function TopBar({ back, right }: { back?: Link; right?: Link }) {
  return (
    <View style={styles.bar}>
      {back ? (
        <BarLink {...back} text={`‹ ${back.label}`} />
      ) : (
        <Text style={styles.word} accessibilityRole="header">
          {brand.config.wordmark.text}
        </Text>
      )}
      {right ? <BarLink {...right} text={right.label} /> : null}
    </View>
  );
}

function BarLink({ label, text, onPress, disabled = false }: Link & { text: string }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={(pressed) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={[styles.linkText, disabled && styles.muted]}>{text}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: size.touch + space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // The links' padding sits outside the column, so their text lines up with the content.
    marginHorizontal: -space.sm,
  },
  // The plain wordmark at heading size, in the brand's wordmark font.
  word: {
    ...type.heading,
    fontFamily: fonts[brand.config.wordmark.font],
    color: colors.primary,
    paddingHorizontal: space.sm,
  },
  link: {
    minHeight: size.touch,
    minWidth: size.touch,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
  },
  pressed: { backgroundColor: colors.primarySoft },
  linkText: { ...type.label, color: colors.primary },
  muted: { color: colors.textMuted },
});
