import { useState } from 'react';

import { Button } from '@/components/action-button';
import { BottomSheet, SheetBody, SheetTitle } from '@/components/bottom-sheet';
import { Note } from '@/components/screen-state';

/**
 * "Ask for another pro?": it cannot be undone, so it opens first and says, in the API's words, what
 * stays and what is not certain. Only its own button declines.
 */
export function DeclineSheet({
  visible,
  sending,
  failed,
  online,
  proFirstName,
  declineLabel,
  failedLabel,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  sending: boolean;
  failed: boolean;
  online: boolean;
  proFirstName: string;
  /** The proposal's `decline_label`. */
  declineLabel: string;
  /** What to say when the decline was not saved, or got no answer. */
  failedLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  // While it fades out, the visit behind it may already have changed (no pro, no proposal). It keeps
  // the words it was opened with until it is gone.
  const [words, setWords] = useState({ proFirstName, declineLabel });
  if (visible && (words.proFirstName !== proFirstName || words.declineLabel !== declineLabel)) {
    setWords({ proFirstName, declineLabel });
  }

  return (
    <BottomSheet testID="decline" visible={visible} sending={sending} onClose={onClose}>
      <SheetTitle>Ask for another pro?</SheetTitle>
      <SheetBody>{words.declineLabel}</SheetBody>
      {failed && <Note tone="bad">{failedLabel}</Note>}
      {!online && <Note tone="off">You’re offline, and this needs signal to send.</Note>}
      <Button
        label={sending ? 'Sending…' : 'Ask for another pro'}
        variant="main"
        disabled={sending || !online}
        onPress={onConfirm}
      />
      <Button label={`Keep ${words.proFirstName}’s dates`} disabled={sending} onPress={onClose} />
    </BottomSheet>
  );
}
