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

describe.each(['light', 'dark'] as const)('the %s wash (#62)', (scheme) => {
  // Each brand's wash is made from its own palette, so it never carries another brand's colors.
  const channels = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},`;
  };

  it('is two soft radial gradients in the brand’s own colors', () => {
    const { wash } = themeFor(scheme);
    expect(wash.match(/radial-gradient\(/g)).toHaveLength(2);
    expect(wash).toContain(channels(brand.config.colors[scheme].stitchOnPrimary));
    expect(wash).toContain(channels(brand.config.colors[scheme].focus));
  });

  it('fades the top bar from the brand’s background', () => {
    expect(themeFor(scheme).fade).toContain(channels(brand.config.colors[scheme].background));
  });
});

it('frosts the glass on web with the blur identity.md gives', () => {
  expect(glass.light.backdrop).toBe('blur(24px) saturate(170%)');
  expect(glass.dark.backdrop).toBe('blur(24px) saturate(170%)');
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

// CLAUDE.md: values come from src/theme. The assistant's components (#16) type no width or color.
// The app has no Node types, so the two Node modules this reads are typed here.
declare const __dirname: string;
const { readFileSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: 'utf8') => string;
}>('node:fs');
const { join } = jest.requireActual<{ join: (...parts: string[]) => string }>('node:path');
it.each([
  'components/chat-bubble.tsx',
  'components/composer.tsx',
  'components/draft-card.tsx',
  'app/visits/[id]/assistant.tsx',
])('%s types no width or color of its own', (file) => {
  const source = readFileSync(join(__dirname, '..', file), 'utf8');
  expect(source.match(/['"]\d+(\.\d+)?%['"]/g)).toBeNull();
  expect(source.match(/#[0-9a-fA-F]{3,8}\b/g)).toBeNull();
});

it("the chat's still blocks take their widths from the theme", () => {
  const source = readFileSync(join(__dirname, '..', 'components/blocks.tsx'), 'utf8');
  const chatBlocks = source.slice(source.indexOf('export function ChatBlocks'));
  expect(chatBlocks.slice(0, chatBlocks.indexOf('\n}\n')).match(/['"]\d+%['"]/g)).toBeNull();
});
