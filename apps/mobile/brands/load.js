// Reads and checks every brand folder. Node only: the generator script and app.config.ts use it,
// the app never bundles it.
const { existsSync, readdirSync, readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');

const { validateBrand, validateBrandSet } = require('./schema');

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
    for (const problem of validateBrand(id, config, (path) => existsSync(join(dir, id, path)))) {
      problems.push(`${file}: ${problem}`);
    }
  }
  if (Object.keys(configs).length === 0 && problems.length === 0)
    problems.push('brands/: no folder holds a brand.json');
  problems.push(...validateBrandSet(configs).map((problem) => `brands/: ${problem}`));
  if (problems.length > 0) throw new BrandConfigError(problems);
  return configs;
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

module.exports = { brandsDir, brandIds, readBrand, loadBrands, chooseBrand, BrandConfigError };
