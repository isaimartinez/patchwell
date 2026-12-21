import {
  brandIds,
  generatedFileProblems,
  generatedFingerprint,
  loadBrands,
  readBrand,
} from '../../brands/load';
import {
  appId,
  avoidedPrimary,
  colorRoles,
  contrastFailures,
  contrastPairs,
  contrastRatio,
  fontRoles,
  importName,
  schemes,
  stringKeys,
  validateBrand,
  validateBrandSet,
  wordmarkStyles,
  type BrandConfig,
  type ColorRole,
  type FontRole,
  type Palette,
} from '../../brands/schema';
import { allBrands } from '@/brand';

// #14: every brand folder matches the schema, meets identity.md's contrast in both themes, and
// keeps its primary off identity.md's Avoid list. Nothing here names a brand: it reads the folders.

// Read each file directly, so one bad palette fails its own tests instead of stopping the file.
const ids = brandIds();
const configs: Record<string, unknown> = Object.fromEntries(ids.map((id) => [id, readBrand(id)]));

it('loads every folder through the same check the build runs', () => {
  expect(() => loadBrands()).not.toThrow();
});

it('finds at least one brand folder, and bundles every one of them', () => {
  expect(ids.length).toBeGreaterThan(0);
  expect(allBrands.map((brand) => brand.id).sort()).toEqual(ids);
});

it('has a generated file written from these folders, and knows when it is not', () => {
  const current = loadBrands();
  expect(generatedFileProblems(current)).toEqual([]);

  const first = current[ids[0]!]!;
  const renamed = {
    ...first,
    fonts: { ...first.fonts, mono: { family: 'Other_400', file: 'fonts/Other.ttf' } },
  };
  const added = { ...current, 'zz-new': { ...first, default: false } };
  for (const stale of [{ ...current, [ids[0]!]: renamed }, added]) {
    expect(generatedFingerprint(stale)).not.toEqual(generatedFingerprint(current));
    expect(generatedFileProblems(stale)[0]).toMatch(/out of date.*npm run brands/);
  }
});

// The types in schema.d.ts and the lists schema.js checks must not drift apart. A key added to a
// type fails the type check here until it is added below, and then this test until schema.js has it.
it('checks the same keys that the types promise', () => {
  const typed: {
    colors: Record<ColorRole, true>;
    fonts: Record<FontRole, true>;
    strings: Record<keyof BrandConfig['strings'], true>;
    styles: Record<BrandConfig['wordmark']['style'], true>;
  } = {
    colors: {
      background: true,
      surface: true,
      text: true,
      textMuted: true,
      primary: true,
      primaryPressed: true,
      onPrimary: true,
      primarySoft: true,
      stitchOnPrimary: true,
      border: true,
      divider: true,
      disabled: true,
      success: true,
      successSoft: true,
      warning: true,
      warningSoft: true,
      error: true,
      errorSoft: true,
      focus: true,
    },
    fonts: { display: true, regular: true, semibold: true, bold: true, mono: true },
    strings: { signInHeading: true, personTeam: true },
    styles: { patch: true, plain: true },
  };
  expect([...colorRoles].sort()).toEqual(Object.keys(typed.colors).sort());
  expect([...fontRoles].sort()).toEqual(Object.keys(typed.fonts).sort());
  expect([...stringKeys].sort()).toEqual(Object.keys(typed.strings).sort());
  expect([...wordmarkStyles].sort()).toEqual(Object.keys(typed.styles).sort());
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

it('needs an icon for the browser tab, a .png in the folder (#71)', () => {
  const { icon, ...without } = sample();
  expect(check(without)).toEqual([expect.stringMatching(/^icon must be/)]);
  for (const other of ['icon.svg', 'fonts/icon.png', '../icon.png', '', 5])
    expect(check({ ...sample(), icon: other })).toEqual([expect.stringMatching(/^icon must be/)]);
  expect(validateBrand('sample', sample(), (path) => path !== icon)).toEqual([
    `icon "${icon}" does not exist`,
  ]);
});

it.each(['Not A Brand', '9lawn', 'lawn-', 'la--wn', 'a'.repeat(41)])(
  'refuses the folder name "%s", which the generator, the app ids or the API would not accept',
  (id) => {
    expect(validateBrand(id, sample(), () => true)[0]).toMatch(/^the folder name/);
  },
);

it('accepts the folder names "lawn", "lawn-co" and one of 40 characters', () => {
  for (const id of ['lawn', 'lawn-co', 'a'.repeat(40)])
    expect(validateBrand(id, sample(), () => true)).toEqual([]);
  expect(importName('lawn-co')).toBe('lawnCo');
  expect(appId('lawn-co')).toBe('com.lawnco.app');
});

it('refuses a font family that starts with a digit, and a license that is not a file name', () => {
  const config = sample();
  expect(
    check({
      ...config,
      fonts: { ...config.fonts, mono: { ...config.fonts.mono, family: '3Mono' } },
    }),
  ).toEqual([expect.stringMatching(/^fonts\.mono\.family must be a font name/)]);
  for (const fontLicense of ['fonts/', 'fonts/../x.txt', 'OFL.txt'])
    expect(check({ ...config, fontLicense })).toEqual([
      expect.stringMatching(/^fontLicense must be the fonts’ license file/),
    ]);
});

it('refuses two folders that would share an import name or an app id', () => {
  expect(validateBrandSet({ 'lawn-co': { default: true }, lawnco: {} })).toEqual([
    'the folders "lawn-co" and "lawnco" would share the app id com.lawnco.app',
  ]);
  expect(validateBrandSet({ 'a-1': { default: true }, a1: {} })).toEqual([
    'the folders "a-1" and "a1" would share the import name a1',
    'the folders "a-1" and "a1" would share the app id com.a1.app',
  ]);
});

it('needs exactly one default brand', () => {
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
  // HSL hue 15 to 165 with saturation above 25% is green, yellow-green, yellow or orange.
  it.each([
    ['a deep orange, hue 17', '#C2410C'],
    ['a light orange, hue 27', '#FB923C'],
    ['amber', '#D97706'],
    ['yellow', '#CA8A04'],
    ['yellow-green', '#65A30D'],
    ['green', '#15803D'],
    ['emerald, hue 163', '#047857'],
    ['hue 15, the orange edge', '#CC3300'],
    ['hue 165, the green edge', '#00CC99'],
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
    ['red, hue 348', '#A0213A'],
    ['red-orange, hue 14, just under the edge', '#CC3000'],
    ['teal, hue 191', '#0C6B81'],
    ['blue-green, hue 166, just over the edge', '#00CC9C'],
    ['a gray green, saturation 25% or less', '#6B7F6E'],
  ])('passes when it is %s (%s)', (_, hex) => {
    expect(avoidedPrimary(hex)).toBeNull();
  });
});
