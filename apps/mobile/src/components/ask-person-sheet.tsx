import { Button } from '@/components/action-button';
import { BottomSheet, SheetBody, SheetTitle } from '@/components/bottom-sheet';
import { Note } from '@/components/screen-state';

/** "Ask for a person?": says what happens before anything is sent, and promises no reply time. */
export function AskPersonSheet({
  visible,
  sending,
  failed,
  online,
  withChat = false,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  sending: boolean;
  failed: boolean;
  online: boolean;
  /** The customer can write to the assistant, so the person also reads that chat. */
  withChat?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet testID="ask-person" visible={visible} sending={sending} onClose={onClose}>
      <SheetTitle>Ask for a person?</SheetTitle>
      <SheetBody>
        {withChat
          ? 'They will see this visit and your chat with the assistant, so you won’t have to repeat it. The visit stays as it is.'
          : 'They will see this visit, so you won’t have to repeat it. The visit stays as it is.'}
      </SheetBody>
      {failed && (
        <Note tone="bad">We couldn’t send that. The visit stays as it is. Try again.</Note>
      )}
      {!online && <Note tone="off">You’re offline, and this needs signal to send.</Note>}
      <Button
        label={sending ? 'Sending…' : 'Ask for a person'}
        variant="main"
        disabled={sending || !online}
        onPress={onConfirm}
      />
      <Button label="Not now" disabled={sending} onPress={onClose} />
    </BottomSheet>
  );
}
