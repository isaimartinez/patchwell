// Reads and checks every brand folder. Node only: the generator script and app.config.ts use it,
// the app never bundles it.
const { createHash } = require('node:crypto');
const { existsSync, readdirSync, readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');

const { validateBrand, validateBrandSet } = require('./schema');

const isFile = (path) => existsSync(path) && statSync(path).isFile();

const brandsDir = __dirname;

/** Thrown with every problem of every folder, so one run shows all of them. */
class BrandConfigError extends Error {
  constructor(problems) {
    super(
      `The brand configs do not match the schema in brands/schema.js:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
    this.name = 'BrandConfigError';
    this.problems = problems;
  }
}

/** The brand folders' ids, sorted. A folder is a brand when it holds brand.json. */
function brandIds(dir = brandsDir) {
  return readdirSync(dir)
    .filter(
      (name) =>
        statSync(join(dir, name)).isDirectory() && existsSync(join(dir, name, 'brand.json')),
    )
    .sort();
}

/** One folder's brand.json, parsed but not checked. */
function readBrand(id, dir = brandsDir) {
  return JSON.parse(readFileSync(join(dir, id, 'brand.json'), 'utf8'));
}

/** Every brand's config by id. Throws BrandConfigError if any folder breaks the schema. */
function loadBrands(dir = brandsDir) {
  const configs = {};
  const problems = [];
  for (const id of brandIds(dir)) {
    const file = `brands/${id}/brand.json`;
    let config;
    try {
      config = readBrand(id, dir);
    } catch (error) {
      problems.push(`${file}: is not valid JSON (${error.message})`);
      continue;
    }
    configs[id] = config;
    for (const problem of validateBrand(id, config, (path) => isFile(join(dir, id, path)))) {
      problems.push(`${file}: ${problem}`);
    }
  }
  if (Object.keys(configs).length === 0 && problems.length === 0)
    problems.push('brands/: no folder holds a brand.json');
  problems.push(...validateBrandSet(configs).map((problem) => `brands/: ${problem}`));
  if (problems.length > 0) throw new BrandConfigError(problems);
  return configs;
}

/**
 * A hash of what index.generated.ts is made from: the ids, the default and each font family and
 * file. Colors and strings are not in it: the app imports brand.json itself.
 */
function generatedFingerprint(configs) {
  const inputs = Object.keys(configs)
    .sort()
    .map((id) => [
      id,
      configs[id].default === true,
      Object.values(configs[id].fonts).map((font) => [font.family, font.file]),
    ]);
  return createHash('sha256').update(JSON.stringify(inputs)).digest('hex').slice(0, 16);
}

/**
 * The problem when index.generated.ts was written from other folders or fonts than these, or an
 * empty list. app.config.ts runs it so that a stale file stops the build instead of the app.
 */
function generatedFileProblems(configs, dir = brandsDir) {
  const path = join(dir, 'index.generated.ts');
  const text = isFile(path) ? readFileSync(path, 'utf8') : '';
  if (text.includes(`// inputs: ${generatedFingerprint(configs)}`)) return [];
  return [
    'brands/index.generated.ts is out of date with the brand folders. Run `npm run brands` in apps/mobile.',
  ];
}

/** The id `EXPO_PUBLIC_BRAND` names, or the default brand's when it is not set. */
function chooseBrand(configs, requested) {
  if (requested === undefined || requested === '') {
    return Object.keys(configs).find((id) => configs[id].default === true);
  }
  if (!Object.hasOwn(configs, requested)) {
    throw new BrandConfigError([
      `EXPO_PUBLIC_BRAND is "${requested}", which is not a folder in brands/. Known brands: ${Object.keys(configs).join(', ')}`,
    ]);
  }
  return requested;
}

module.exports = {
  brandsDir,
  brandIds,
  readBrand,
  loadBrands,
  chooseBrand,
  generatedFingerprint,
  generatedFileProblems,
  BrandConfigError,
};
