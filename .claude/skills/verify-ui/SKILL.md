---
name: verify-ui
description: Start the Expo app on web against the running API, walk every acceptance criterion and UI state (loading, empty, error, offline) in Claude in Chrome, save screenshots and a GIF of each main interaction, and check reduced motion once. Writes docs/evidence/<issue>/ui.md. Use when asked to verify the UI of a ticket, or as step 4 of dev-workflow.
---

# verify-ui

## Browser

**Claude in Chrome** (`mcp__claude-in-chrome__*`), chosen on 2026-12-17 because its screenshots can be saved to disk (`save_to_disk: true`) and it records GIFs (`gif_creator`). The desktop app's built-in browser returns screenshots only to the agent, so it cannot produce evidence files. Load the Chrome tools in one `ToolSearch` call. Work in a new tab of the session's group and close it at the end.

## Inputs

- `issue`: the issue number, for its criteria and the screens it names in `docs/design/screens.html`.
- The API running on port 8000 with a seeded database (`verify-api` leaves it seeded; start it again the same way if it is down).

## Steps

1. Start the app: `preview_start` with the name `web` from `.claude/launch.json` when that tool is there, otherwise `npm --prefix apps/mobile run web` in the background. Open `http://localhost:8081` in Chrome at a phone size (`resize_window` 390 × 844).
2. For each criterion, do what a person would do: tap, read, go back. Take a screenshot of each state the criterion names with `save_to_disk: true`, and copy it to `docs/evidence/<issue>/<criterion>-<state>.png`. Compare it with the screen of the same name in `docs/design/screens.html`.
3. Reach the states that need a fault this way, never by changing app code:
   - loading: screenshot right after a reload. The extension cannot throttle the network, so if the state is gone before the shot, the screen's Jest test of the loading state is the evidence and the browser is "unverified";
   - error: stop the API and reload;
   - empty: sign in as a seeded user with no visits;
   - offline: stop the API after a load (the app should show the last data and its time).
   If a state cannot be reached, write "unverified" with the reason.
4. Check the first view of every screen the ticket changes, against "What comes first" in `docs/design/identity.md`. Use data that has been used: a few old notices and a full list, not only a fresh seed. Open the screen, scroll nothing, take a screenshot (`<screen>-first-view.png`), and answer the section's three questions in the table below. Do it for each role that sees the screen. A "no" is a failure, even when every criterion passes.
5. Record one GIF per main interaction: `gif_creator` `start_recording`, do it, `stop_recording`, `export` with `download: true` and a filename `<issue>-<interaction>.gif`. Export saves it to `~/Downloads`; move it to `docs/evidence/<issue>/`. Ask the owner in chat before the first export of a run, since it is a download.
6. Reduced motion, once: run the screen's Jest test with `useReducedMotion` returning true (that test belongs to the ticket). For the browser, Chrome follows macOS "Reduce motion" (System Settings, Accessibility, Display). Ask the owner to turn it on for one screen and off again; if they do not, write "browser: unverified".
7. Keep every image under 1 MB (`sips -Z 900 <file>` shrinks one). Stop the servers you started, by their id.

## Output: `docs/evidence/<issue>/ui.md`

```markdown
# UI evidence for #<n>

Branch `<branch>` at `<short sha>`, Chrome on macOS, 390 × 844, run on <date from `date`>.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1 | pass | ![](1-sign-in.png) |

| First view | What the person has to do | It and its button are in sight | Nothing required is hidden | Evidence |
| --- | --- | --- | --- | --- |
| Customer's list | Answer the pro's dates | yes | yes | ![](list-first-view.png) |

Reduced motion: Jest `<test name>` pass. Browser: pass / unverified.
```

Image paths are relative to the file. `push` rewrites them to raw GitHub URLs on the branch for the PR comment.

## Stop conditions

- The app does not build or does not reach the API: stop and report.
- A criterion or a first view fails: finish the others, write the file with the failure, then stop and report. Do not fix code here.
