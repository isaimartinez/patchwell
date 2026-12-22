import { Note } from '@/components/screen-state';
import { clockTime, useOnline } from '@/query';

/** Under a button that is off only because there is no signal. The banner can be out of sight. */
export const needsSignal = 'This needs signal to send.';

/**
 * Shown only offline, over data that loaded: it is from this time, and changes need signal. With
 * nothing loaded, the screen says it on its own.
 */
export function OfflineBanner({ updatedAt }: { updatedAt: number }) {
  const online = useOnline();
  if (online || updatedAt === 0) return null;
  return (
    <Note tone="off">
      {`You’re offline. This is from ${clockTime(updatedAt)}, and changes need signal.`}
    </Note>
  );
}
