// The visits the customer just moved from the picker, until their screen comes into view. The
// visit screen takes its id once, so the stitch and "Done" play there once and never on a later
// visit.

const moved = new Set<string>();

/** The move screen calls this after the API returned the moved visit. */
export function markJustMoved(id: string) {
  moved.add(id);
}

/** True once for a visit just moved, then false until it moves again. */
export function takeJustMoved(id: string) {
  return moved.delete(id);
}

/** Signing out forgets it, with everything else loaded for that person. */
export function forgetJustMoved() {
  moved.clear();
}
