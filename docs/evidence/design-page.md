# Evidence: the system design page in Glass

Checked on 2026-12-18 on the branch `claude/design-page-glass-5acbdb`, in the desktop app's built-in browser, from the files on disk (`file://`). The page was rebuilt with `npm ci && npm run build` in `scripts/design-page`. Only the template, the build script and its README changed; the Markdown did not.

## What changed

- **Colors and fonts come from the identity board.** The build copies the `@font-face` rules and the day `:root` rule of `docs/design/identity.html` into the page, and gives the diagrams the same colors. The template has no color values of its own.
- **Day theme only.** The page has no `prefers-color-scheme` or `data-theme` rule, and its only `color-scheme` is `light`.
- **Glass.** The hero sits on the page wash with the patch wordmark. The section links are the one glass layer (frosted fill, with a solid `surface` fallback where `backdrop-filter` is missing). Cards and diagrams are solid `surface` with the `card` shadow and no outline. The hero shows the moved visit with mono labels and the running stitch between two dots.
- **The check covers the board.** `npm run check` now also hashes `identity.html`, so a change to its fonts or day colors marks the page out of date.

The page before this change already embedded Geist, but its CSS asked for Atkinson Hyperlegible Next and Bricolage Grotesque, which were no longer embedded. So it rendered in the browser's fallback sans-serif.

## Computed values

Read with `getComputedStyle` on both pages, the board switched to Day (`data-theme=light`).

| What | identity.html | system-design.html |
| --- | --- | --- |
| `--background`, `--surface`, `--text`, `--textMuted` | `#EEF0F6`, `#FFFFFF`, `#151829`, `#4A5068` | same |
| `--primary`, `--onPrimary`, `--primarySoft`, `--stitchOnPrimary` | `#2B2A66`, `#FFFFFF`, `#E5E5F5`, `#B4B3E4` | same |
| `--border`, `--divider`, `--focus` | `#6C7290`, `#D9DCE6`, `#0B6A80` | same |
| Body | `#151829` on `#EEF0F6`, Geist 17px/26px | same |
| h1, h2 | Geist 700 | Geist 700 |
| Mono label | Geist Mono 500, uppercase, 0.75px | same (chip and date labels) |
| Patch | `#2B2A66` fill, `#FFFFFF` text, radius 22px, dashed `#B4B3E4` stitch | same, 165px wide |
| Picked chip | `#2B2A66`, `#FFFFFF`, radius 32px | same |
| Glass | `rgba(255, 255, 255, 0.62)`, `blur(24px) saturate(1.7)` | same, on the section links |
| Card shadow | `card` token | `.diagram`: `0 1px 2px rgba(21,24,41,.06), 0 10px 28px -14px rgba(43,42,102,.26)`, no border |
| Fonts loaded | Geist 400, 600, 700, Geist Mono 500 | same |

Inline and block code use Geist Mono 500; code blocks are `#EEF0F6` on `#151829`.

The diagrams were read element by element. Their text is Geist. Their paints are `#151829`, `#4A5068`, `#2B2A66`, `#6C7290`, `#EEF0F6` and `#FFFFFF`. Mermaid writes `text` as `color(srgb 0.082353 0.094118 0.160784)` in three of them, which is `#151829`. No black is painted: the only `rgb(0, 0, 0)` fills belong to `<g>` groups and to sequence `line` elements, which have no area to fill.

## Network

The built-in browser recorded no network requests for the page, and `performance.getEntriesByType('resource')` was empty. The only `https:` URLs in the file are links in the text.

## Screenshots

Desktop at 1024 × 768 in the built-in browser. Phone at 375 × 812.

| Part | Before | After |
| --- | --- | --- |
| Hero | ![](design-page/before-1-hero.jpg) | ![](design-page/after-1-hero.jpg) |
| Text | ![](design-page/before-2-text.jpg) | ![](design-page/after-2-text.jpg) |
| Table | ![](design-page/before-3-table.jpg) | ![](design-page/after-3-table.jpg) |
| Flowchart | ![](design-page/before-4-flowchart.jpg) | ![](design-page/after-4-flowchart.jpg) |
| Sequence diagram | ![](design-page/before-5-sequence.jpg) | ![](design-page/after-5-sequence.jpg) |
| Code | ![](design-page/before-6-code.jpg) | ![](design-page/after-6-code.jpg) |
| Phone, hero | ![](design-page/before-7-phone-hero.jpg) | ![](design-page/after-7-phone-hero.jpg) |
| Phone, sequence diagram | | ![](design-page/after-8-phone-sequence.jpg) |

At phone width the page does not scroll sideways (`scrollWidth` 375). Wide diagrams scroll inside their card at a readable size, as before.

## The check, seen failing

With a one-word change to the `<title>` of `identity.html`, `npm run check` printed "docs/system-design.html is out of date" and exited 1. With the change undone, it printed "docs/system-design.html is up to date".

## Not verified

- Night: the page has none by design. The browser pane cannot emulate a dark system setting for local files, so the page was not opened under one; the CSS has no rule that reacts to it.
- Safari and Firefox. Only the built-in browser (Chromium) was used.
- Print.
