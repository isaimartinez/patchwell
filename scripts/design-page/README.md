# design-page

Builds `docs/system-design.html` from `docs/system-design.md`, so the page and the text cannot drift apart. Edit the Markdown, never the HTML.

```bash
npm ci
npm run build   # needs Google Chrome to draw the diagrams; set CHROME to change its path
npm run check   # exits 1 if the page is out of date
```

The page is one file with no network requests. Fonts come from `docs/design/identity.html` and colors follow `docs/design/identity.md`.
