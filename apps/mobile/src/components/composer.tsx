import { StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-card';
import { assistant } from '@/theme/requests';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * The message composer: a tray around the input and an icon-only Send. It floats over the chat.
 * `expo-blur` is not in the app yet, so the tray is the solid fallback that identity.md gives for
 * Android and Reduce Transparency: `surface` with a `divider` edge.
 */
export function Composer({
  value,
  placeholder,
  editable,
  canSend,
  focused = false,
  onChange,
  onSend,
}: {
  value: string;
  placeholder: string;
  /** Off only offline: a message can be written while the last one is answered. */
  editable: boolean;
  /** Off offline, while a message is answered, and while a tap on the draft is out. */
  canSend: boolean;
  /** Takes the focus as it appears: the customer just asked to write. */
  focused?: boolean;
  onChange: (text: string) => void;
  onSend: () => void;
}) {
  const { colors } = useTheme();
  const disabled = !canSend;
  return (
    <View style={[styles.tray, { backgroundColor: colors.surface, borderColor: colors.divider }]}>
      <TextInput
        accessibilityLabel="Message to the assistant"
        aria-label="Message to the assistant"
        autoFocus={focused}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSend}
        submitBehavior="submit"
        returnKeyType="send"
        maxLength={assistant.messageLength}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        editable={editable}
        autoComplete="off"
        style={[
          styles.input,
          { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface },
        ]}
      />
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Send"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onSend}
        style={(pressed) => [
          styles.send,
          {
            backgroundColor: disabled
              ? colors.disabled
              : pressed
                ? colors.primaryPressed
                : colors.primary,
          },
        ]}
      >
        <Icon name="send" color={disabled ? colors.textMuted : colors.onPrimary} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  tray: {
    flexDirection: 'row',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.tray,
    borderWidth: border.hairline,
  },
  input: {
    flex: 1,
    minHeight: size.control,
    paddingHorizontal: space.lg,
    borderRadius: radius.input,
    borderWidth: border.control,
    ...type.body,
  },
  send: {
    width: size.control,
    height: size.control,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
