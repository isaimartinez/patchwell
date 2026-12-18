import { brand } from '@/brand';
import { fonts, glass, palettes, type } from '@/theme/tokens';
import { themeFor } from '@/theme/use-theme';

// #14: the theme keeps its token names and takes every color and font from the build's brand.
// Contrast and the schema are checked per brand in brand-schema-test.ts.

describe.each(['light', 'dark'] as const)('the %s theme', (scheme) => {
  it('takes every color role from the brand', () => {
    expect(themeFor(scheme).colors).toEqual(brand.config.colors[scheme]);
  });

  it('tints the glass with the brand’s surface', () => {
    const n = parseInt(brand.config.colors[scheme].surface.slice(1), 16);
    expect(glass[scheme].fill).toMatch(
      new RegExp(`^rgba\\(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},`),
    );
  });
});

it('takes every font family from the brand, and the text styles use them', () => {
  expect(fonts).toEqual({
    display: brand.config.fonts.display.family,
    regular: brand.config.fonts.regular.family,
    semibold: brand.config.fonts.semibold.family,
    bold: brand.config.fonts.bold.family,
    mono: brand.config.fonts.mono.family,
  });
  expect(type.body.fontFamily).toBe(fonts.regular);
  expect(type.monoLabel.fontFamily).toBe(fonts.mono);
});

it('gives night every role day has', () => {
  expect(Object.keys(palettes.dark).sort()).toEqual(Object.keys(palettes.light).sort());
});
