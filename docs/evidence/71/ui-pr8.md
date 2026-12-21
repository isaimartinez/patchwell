# The browser basics (#71, plan PR 8)

Checked on 2026-12-21 in a Chrome tab, 1374 px wide, Patchwell, on a local seeded API. Criteria 21 and 22 of [`audit-2.md`](audit-2.md).

| What | Result |
| --- | --- |
| Signed in as Morgan, then loaded `/visits` again: still signed in, on the visit that waits for an answer | Pass |
| With Morgan's session kept in the tab, `/both` opened Dana's list on one side and Morgan's on the other | Pass |
| Signed out: nothing left in the tab's storage, and `/visits` goes to the picker | Pass |
| Tab titles: "Patchwell", "Visit · Patchwell", "Pick a new date · Patchwell", "Both sides · Patchwell" | Pass |
| Each brand's web build has its own `favicon.ico` (`expo export` run for both, the two files differ) | Pass |

The icons, made from each brand's own font and colors, at 200, 32 and 16 px: `pr8/icons.png`. The icon was not seen in the tab strip: the page's tools cannot show it.

## Seen failing

Broken on purpose, each failed its test: a frame reading the tab's session, signing out leaving it there, native keeping it, a broken value accepted, the title not following the screen, and the title set on native. The icon's rules were seen failing before the code existed.

## What to know

- The token is in `sessionStorage`: any script on the page could read it. There is no third-party script, and closing the tab removes it. A real product would use a cookie the page cannot read.
- Closing the tab signs out; so does a 401 from the API.

## Not checked

- Quillmoor's tab in the browser, other browsers, and a duplicated tab. By the standard, a duplicated tab copies the session.

## Review

One reviewer (correctness): nothing of high or medium weight, two low.

- Fixed: a refresh while the API was still answering "Sign out" signed the person back in. The tab's copy is removed first now. Seen failing in Jest; not checked in the browser.
- Left: on `/both`, "Demo" goes to the picker, and with someone signed in the picker goes on to their visits. From the picker nobody is signed in, so the demo's path is the same as before.
