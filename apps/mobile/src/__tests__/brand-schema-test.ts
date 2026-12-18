import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { brandIds, brandsDir, loadBrands } from '../../brands/load';
import {
  avoidedPrimary,
  colorRoles,
  contrastFailures,
  contrastPairs,
  contrastRatio,
  schemes,
  validateBrand,
  validateBrandSet,
  type BrandConfig,
  type Palette,
} from '../../brands/schema';
import { allBrands } from '@/brand';

// #14: every brand folder matches the schema, meets identity.md's contrast in both themes, and
// keeps its primary off identity.md's Avoid list. Nothing here names a brand: it reads the folders.

// Read each file directly, so one bad palette fails its own tests instead of stopping the file.
const ids = brandIds();
const configs: Record<string, unknown> = Object.fromEntries(
  ids.map((id) => [id, JSON.parse(readFileSync(join(brandsDir, id, 'brand.json'), 'utf8'))]),
);

it('loads every folder through the same check the build runs', () => {
  expect(() => loadBrands()).not.toThrow();
});

it('finds at least one brand folder, and bundles every one of them', () => {
  expect(ids.length).toBeGreaterThan(0);
  expect(allBrands.map((brand) => brand.id).sort()).toEqual(ids);
});

describe.each(ids)('the %s brand', (id) => {
  const config = configs[id] as BrandConfig;

  it('matches the schema, with its font files and their license in its folder', () => {
    expect(validateBrand(id, config, () => true)).toEqual([]);
  });

  describe.each(schemes)('by %s', (scheme) => {
    it.each(contrastPairs.map(([fg, bg, needs]) => [fg, bg, needs] as const))(
      'puts %s on %s at %s:1 or more',
      (fg, bg, needs) => {
        expect(
          contrastRatio(config.colors[scheme][fg], config.colors[scheme][bg]),
        ).toBeGreaterThanOrEqual(needs);
      },
    );

    it('has a primary that is not green, yellow-green, yellow or orange', () => {
      expect(avoidedPrimary(config.colors[scheme].primary)).toBeNull();
    });
  });
});

// A valid brand to break one field at a time. Its palette is the first folder's.
function sample(): BrandConfig {
  return JSON.parse(JSON.stringify(configs[ids[0]!])) as BrandConfig;
}
const check = (config: unknown) => validateBrand('sample', config, () => true);

it('names every missing color role, by day and by night', () => {
  const config = sample() as unknown as { colors: Record<string, Record<string, string>> };
  delete config.colors.dark!.focus;
  delete config.colors.light!.primarySoft;

  expect(check(config)).toEqual(
    expect.arrayContaining(['colors.dark.focus is missing', 'colors.light.primarySoft is missing']),
  );
});

it('requires all 19 roles of identity.md', () => {
  expect(colorRoles).toHaveLength(19);
});

it('refuses a color that is not #RRGGBB, an unknown role and a missing theme', () => {
  const config = sample() as unknown as { colors: Record<string, unknown> };
  (config.colors.light as Record<string, string>).text = 'navy';
  (config.colors.light as Record<string, string>).accent = '#123456';
  delete config.colors.dark;

  expect(check(config)).toEqual(
    expect.arrayContaining([
      'colors.light.text must be a hex color like #1A2B3C, not "navy"',
      'colors.light.accent is not a color role',
      expect.stringMatching(/^colors\.dark is missing/),
    ]),
  );
});

it('refuses a wordmark with an unknown style or font, and a missing string', () => {
  const config = sample() as unknown as Record<string, Record<string, unknown>>;
  config.wordmark!.style = 'round';
  config.wordmark!.font = 'script';
  delete config.strings!.personTeam;

  expect(check(config)).toEqual(
    expect.arrayContaining([
      'wordmark.style must be "patch" or "plain"',
      expect.stringMatching(/^wordmark\.font must be one of/),
      'strings.personTeam must be text',
    ]),
  );
});

it('refuses a font file that is not in the folder, and a missing license', () => {
  const config = sample();
  const missing = new Set([config.fonts.mono.file, config.fontLicense]);

  expect(validateBrand('sample', config, (path) => !missing.has(path))).toEqual([
    `fonts.mono.file "${config.fonts.mono.file}" does not exist`,
    `fontLicense "${config.fontLicense}" does not exist`,
  ]);
});

it('refuses a folder name the API would not accept, and needs exactly one default brand', () => {
  expect(validateBrand('Not A Brand', sample(), () => true)[0]).toMatch(/^the folder name/);
  expect(validateBrandSet({ a: { default: true }, b: { default: true } })[0]).toMatch(
    /exactly one brand/,
  );
  expect(validateBrandSet({ a: {}, b: {} })[0]).toMatch(/and 0 do/);
  expect(validateBrandSet({ a: { default: true }, b: {} })).toEqual([]);
});

it('fails a palette with one pair below its ratio, and names the pair', () => {
  const palette: Palette = { ...sample().colors.light, textMuted: sample().colors.light.divider };

  expect(contrastFailures(palette)).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/^textMuted on background is \d\.\d\d:1, below 4\.5:1$/),
    ]),
  );
  expect(check({ ...sample(), colors: { ...sample().colors, light: palette } })).toEqual(
    expect.arrayContaining([expect.stringMatching(/^colors\.light: textMuted on surface is/)]),
  );
});

describe('the primary color', () => {
  // HSL hue 30 to 160 with saturation above 25% is green, yellow-green, yellow or orange.
  it.each([
    ['orange', '#D97706'],
    ['yellow', '#CA8A04'],
    ['yellow-green', '#65A30D'],
    ['green', '#15803D'],
    ['hue 30, the orange edge', '#CC6600'],
    ['hue 160, the green edge', '#009664'],
  ])('fails when it is %s (%s)', (_, hex) => {
    expect(avoidedPrimary(hex)).toMatch(/is green, yellow-green, yellow or orange/);
    const config = sample();
    expect(
      check({
        ...config,
        colors: { ...config.colors, dark: { ...config.colors.dark, primary: hex } },
      }),
    ).toEqual(expect.arrayContaining([expect.stringMatching(/^colors\.dark\.primary is green/)]));
  });

  it.each([
    ['indigo', '#2E2B70'],
    ['plum', '#5B2160'],
    ['red, hue under 30', '#A0213A'],
    ['teal, hue over 160', '#0C6B81'],
    ['a gray green, saturation 25% or less', '#6B7F6E'],
  ])('passes when it is %s (%s)', (_, hex) => {
    expect(avoidedPrimary(hex)).toBeNull();
  });
});
