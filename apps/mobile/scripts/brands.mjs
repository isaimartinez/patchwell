// Checks every folder in brands/ and writes brands/index.generated.ts, the require()s of each
// brand's config and font files that the bundler needs (#14). Adding a brand is adding a folder
// and running this script.
//   node scripts/brands.mjs           write the file
//   node scripts/brands.mjs --check   exit 1 if a config is invalid or the file is out of date
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import prettier from 'prettier';

const require = createRequire(import.meta.url);
const {
  brandsDir,
  loadBrands,
  generatedFingerprint,
  BrandConfigError,
} = require('../brands/load.js');
const { importName: name } = require('../brands/schema.js');

const target = join(brandsDir, 'index.generated.ts');
const check = process.argv.includes('--check');

let configs;
try {
  configs = loadBrands();
} catch (error) {
  if (!(error instanceof BrandConfigError)) throw error;
  console.error(error.message);
  process.exit(1);
}

const imports = [];
const entries = [];
for (const [id, config] of Object.entries(configs)) {
  imports.push(`import ${name(id)}Config from './${id}/brand.json';`);
  const fonts = new Map(Object.values(config.fonts).map((font) => [font.family, font.file]));
  const fontEntries = [...fonts].map(([family, file], index) => {
    const variable = `${name(id)}Font${index}`;
    imports.push(`import ${variable} from './${id}/${file}';`);
    return `${family}: ${variable},`;
  });
  entries.push(
    `${JSON.stringify(id)}: { id: ${JSON.stringify(id)}, config: ${name(id)}Config as BrandConfig, fonts: { ${fontEntries.join(' ')} } },`,
  );
}
const defaultId = Object.keys(configs).find((id) => configs[id].default === true);

const source = `// Written by scripts/brands.mjs from the folders in brands/. Do not edit it: run \`npm run brands\`.
// inputs: ${generatedFingerprint(configs)}
import type { Brand, BrandConfig } from './schema';

${imports.join('\n')}

/** Every brand folder, by id. */
export const brands: Readonly<Record<string, Brand>> = {
${entries.join('\n')}
};

/** The brand whose brand.json says "default": true. */
export const defaultBrand = ${JSON.stringify(defaultId)};
`;

const options = { ...(await prettier.resolveConfig(target)), filepath: target };
const formatted = await prettier.format(source, options);

if (check) {
  let current = '';
  try {
    current = readFileSync(target, 'utf8');
  } catch {
    // a missing file is out of date
  }
  if (current !== formatted) {
    console.error(
      'brands/index.generated.ts is out of date with the brand folders. Run `npm run brands` in apps/mobile.',
    );
    process.exit(1);
  }
  console.log(`brands: ${Object.keys(configs).length} valid, index.generated.ts up to date`);
} else {
  writeFileSync(target, formatted);
  console.log(`brands: wrote brands/index.generated.ts with ${Object.keys(configs).join(', ')}`);
}
