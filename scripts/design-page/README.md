# design-page

Builds `docs/system-design.html` from `docs/system-design.md`. Edit the Markdown, never the HTML.

```bash
npm ci
npm run build   # needs Google Chrome to draw the diagrams; set CHROME to change its path
npm run check   # exits 1 if the page is older than the Markdown, the template, the build script or docs/design/identity.html
```

The check does not notice edits made to the HTML by hand.

The page is one file with no network requests, in the Glass day theme only, because night mode is off in the app. Its fonts and its colors both come from `docs/design/identity.html`: the build copies the board's `@font-face` rules and its day `:root` rule into the page, and draws the diagrams with the same colors. A change to the board's day colors reaches the page on the next build.
