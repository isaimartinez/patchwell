// #14: the code holds no brand. Scans the app's hand-written code and the API's app/ for every
// brand's name and wordmark text, its palette colors and its font names, and lists each hit.
//   node scripts/brand-scan.mjs   exit 1 if any brand value is in the code
//
// - Names match as whole words in any case, except the brand's lowercase id, which the platform
//   uses in config keys (`patchwell.page_size`) and the app sends as data.
// - Colors match as #RRGGBB, #RRGGBBAA, #RGB when the color has a short form, and rgb() or rgba()
//   with the same channels, in any case. Pure white and black are left out: they are no brand's.
// - Font families and file names match as whole words with case kept.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const brandsDir = join(root, 'apps/mobile/brands');
const scanned = [
  'apps/mobile/src',
  'apps/mobile/app.config.ts',
  'apps/mobile/scripts',
  'apps/api/app',
];
const neutral = new Set(['#FFFFFF', '#000000']);

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = (text, flags = '') =>
  new RegExp(`(?<![A-Za-z0-9_])${escape(text)}(?![A-Za-z0-9_])`, flags);
const text = (value) => (typeof value === 'string' && value.trim() !== '' ? value : null);

function colorPatterns(hex) {
  const h = hex.slice(1).toUpperCase();
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const patterns = [
    new RegExp(`#${h}(?:[0-9A-F]{2})?(?![0-9A-F])`, 'i'),
    new RegExp(`rgba?\\(\\s*${r}\\s*,\\s*${g}\\s*,\\s*${b}\\s*[,)]`, 'i'),
  ];
  if (h[0] === h[1] && h[2] === h[3] && h[4] === h[5]) {
    patterns.push(new RegExp(`#${h[0]}${h[2]}${h[4]}(?![0-9A-F])`, 'i'));
  }
  return patterns;
}

const terms = new Map(); // "brand|kind|value" -> { brand, kind, value, test(line) }
function add(brand, kind, value, test) {
  if (value) terms.set(`${brand}|${kind}|${value}`, { brand, kind, value, test });
}

for (const id of readdirSync(brandsDir).sort()) {
  const file = join(brandsDir, id, 'brand.json');
  if (!existsSync(file)) continue;
  let config;
  try {
    config = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    console.error(`brands/${id}/brand.json is not valid JSON; run npm run brands in apps/mobile`);
    process.exit(1);
  }
  for (const [kind, value] of [
    ['name', text(config.name)],
    ['wordmark', text(config.wordmark?.text)],
  ]) {
    if (!value) continue;
    const pattern = word(value, 'gi');
    add(id, kind, value, (line) => [...line.matchAll(pattern)].some(([hit]) => hit !== id));
  }
  for (const font of Object.values(config.fonts ?? {})) {
    const family = text(font?.family);
    if (family) {
      add(id, 'font', family, (line) => word(family).test(line));
      const base = family.split('_')[0]; // "Geist_700Bold" is the family "Geist"
      add(id, 'font', base, (line) => word(base).test(line));
    }
    const fileName = text(font?.file)?.split('/').pop();
    if (fileName) add(id, 'font file', fileName, (line) => word(fileName).test(line));
  }
  for (const palette of Object.values(config.colors ?? {})) {
    for (const hex of Object.values(palette ?? {})) {
      if (typeof hex !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(hex)) continue;
      if (neutral.has(hex.toUpperCase())) continue;
      const patterns = colorPatterns(hex);
      add(id, 'color', hex.toUpperCase(), (line) => patterns.some((p) => p.test(line)));
    }
  }
}

function* files(path) {
  if (!existsSync(path)) return;
  if (!statSync(path).isDirectory()) {
    yield path;
    return;
  }
  for (const name of readdirSync(path)) {
    const child = join(path, name);
    if (statSync(child).isDirectory()) yield* files(child);
    else if (/\.(ts|tsx|js|jsx|mjs|cjs|php|json)$/.test(name)) yield child;
  }
}

const hits = [];
for (const path of scanned) {
  for (const file of files(join(root, path))) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, index) => {
        for (const term of terms.values()) {
          if (term.test(line)) {
            hits.push(`${relative(root, file)}:${index + 1}: ${term.brand}'s ${term.kind} "${term.value}"`);
          }
        }
      });
  }
}

if (hits.length > 0) {
  console.error(
    `Brand values in the code. They belong in apps/mobile/brands/<id>/brand.json:\n${hits.join('\n')}`,
  );
  process.exit(1);
}
const brands = new Set([...terms.values()].map((t) => t.brand)).size;
console.log(`brand scan: ${terms.size} values of ${brands} brands, none in ${scanned.join(', ')}`);
