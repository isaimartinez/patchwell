// #14, criterion 1: the source holds no brand. Scans apps/mobile/src and apps/api/app for every
// brand's name and wordmark text, the hex colors of its brand.json, and its font names, and lists
// each hit. Names and fonts match as whole words with case kept, so the platform's lowercase id
// in config keys (`patchwell.page_size`) is not a hit; colors match in any case.
//   node scripts/brand-scan.mjs   exit 1 if any brand value is in the source
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const brandsDir = join(root, 'apps/mobile/brands');
const scanned = ['apps/mobile/src', 'apps/api/app'];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const terms = []; // { brand, kind, value, pattern }

for (const id of readdirSync(brandsDir).sort()) {
  let config;
  try {
    config = JSON.parse(readFileSync(join(brandsDir, id, 'brand.json'), 'utf8'));
  } catch {
    continue; // not a brand folder; the generator's check reports broken ones
  }
  const word = (kind, value) =>
    terms.push({ brand: id, kind, value, pattern: new RegExp(`(?<![A-Za-z0-9_])${escape(value)}(?![A-Za-z0-9_])`) });
  word('name', config.name);
  word('wordmark', config.wordmark?.text);
  for (const font of Object.values(config.fonts ?? {})) {
    word('font', font.family);
    word('font', font.family.split('_')[0]); // "Geist_700Bold" is the family "Geist"
    word('font file', font.file.split('/').pop());
  }
  for (const palette of Object.values(config.colors ?? {})) {
    for (const hex of Object.values(palette)) {
      terms.push({ brand: id, kind: 'color', value: hex, pattern: new RegExp(`${escape(hex)}(?![0-9A-Fa-f])`, 'i') });
    }
  }
}

const unique = new Map(terms.filter((t) => t.value).map((t) => [`${t.brand}|${t.kind}|${t.value}`, t]));

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(ts|tsx|js|jsx|mjs|cjs|php|json)$/.test(name)) yield path;
  }
}

const hits = [];
for (const dir of scanned) {
  for (const file of files(join(root, dir))) {
    readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
      for (const term of unique.values()) {
        if (term.pattern.test(line)) {
          hits.push(`${relative(root, file)}:${index + 1}: ${term.brand}'s ${term.kind} "${term.value}"`);
        }
      }
    });
  }
}

if (hits.length > 0) {
  console.error(`Brand values in the source. They belong in apps/mobile/brands/<id>/brand.json:\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`brand scan: ${unique.size} values of ${new Set(terms.map((t) => t.brand)).size} brands, none in ${scanned.join(' or ')}`);
