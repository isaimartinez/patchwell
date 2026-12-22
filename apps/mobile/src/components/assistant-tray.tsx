import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import type { Visit } from '@/api/types';
import { useGlass } from '@/components/glass';
import { Icon } from '@/components/icon';
import { AssistantMark } from '@/components/monogram';
import { PressableScale } from '@/components/pressable-card';
import { Suggestions } from '@/components/suggestions';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * The assistant, up front on the customer's list (#64): the message composer's glass tray, floating
 * over the rows. The assistant answers about one visit, so the tray says which one, in the API's
 * words. Tapping it opens that visit's chat; a suggestion arrives written in, not sent.
 * While the pro's offer waits for an answer, only its days can be picked, so there are no suggestions:
 * the chat shows those days (#71).
 */
export function AssistantTray({
  visit,
  onOpen,
  onLayout,
}: {
  visit: Visit;
  onOpen: (ask?: string) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const glass = useGlass();
  const { colors } = useTheme();
  const answering = visit.allowed_actions.includes('accept_proposal');
  return (
    <View testID="assistant-tray" onLayout={onLayout} style={[styles.tray, glass]}>
      <View style={styles.about}>
        <AssistantMark />
        <Text style={[styles.small, { color: colors.textMuted }]} numberOfLines={1}>
          {`About ${visit.scheduled_date.label}`}
        </Text>
      </View>
      {/* It looks like the composer's input, and opens the chat where the customer writes. */}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Write to the assistant"
        onPress={() => onOpen()}
        style={(pressed) => [
          styles.field,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && { backgroundColor: colors.primarySoft },
        ]}
      >
        <Icon name="message" color={colors.textMuted} />
        <Text style={[styles.body, { color: colors.textMuted }]}>Tell me what you need…</Text>
      </PressableScale>
      {answering ? null : <Suggestions onPick={(text) => onOpen(text)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  // identity.md, "Glass layer": radius 26 around inputs of radius 18, so the corners are concentric.
  tray: { borderRadius: radius.tray, padding: space.sm, gap: space.sm },
  about: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xs,
    paddingTop: space.xs,
  },
  field: {
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.input,
    borderWidth: border.control,
  },
  small: { ...type.small, flexShrink: 1 },
  body: type.body,
});
