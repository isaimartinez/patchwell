import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Block } from '@/components/blocks';
import { chatWidth, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type From = 'customer' | 'assistant';

/**
 * One message. The customer's sit on the right in `primarySoft`, the assistant's on the left on
 * `surface`. The corner nearest the writer is the tight one.
 */
export function ChatBubble({ from, children }: { from: From; children: ReactNode }) {
  const { colors } = useTheme();
  const mine = from === 'customer';
  return (
    <View
      style={[
        styles.bubble,
        mine
          ? [styles.mine, { backgroundColor: colors.primarySoft }]
          : [styles.theirs, { backgroundColor: colors.surface }],
      ]}
    >
      <Text style={[styles.text, { color: colors.text }]}>{children}</Text>
    </View>
  );
}

/** The assistant's answer on its way: still blocks, never a spinner or a pulse. */
export function WorkingBubble() {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel="Working on it"
      role="progressbar"
      accessibilityLiveRegion="polite"
      style={[styles.bubble, styles.theirs, styles.working, { backgroundColor: colors.surface }]}
    >
      <Block />
      <Block width={chatWidth.workingLine} />
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: chatWidth.bubble,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.chip,
  },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: radius.sm },
  theirs: { alignSelf: 'flex-start', borderBottomLeftRadius: radius.sm },
  working: { width: chatWidth.working, gap: space.md },
  text: { ...type.body },
});
