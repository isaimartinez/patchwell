import { palettes, type Palette } from '@/theme/tokens';
import { themeFor } from '@/theme/use-theme';

// The pairs docs/design/identity.md measures. Text needs 4.5:1, borders and focus need 3:1.
const pairs: [keyof Palette, keyof Palette, number][] = [
  ['text', 'background', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'primarySoft', 4.5],
  ['textMuted', 'background', 4.5],
  ['textMuted', 'surface', 4.5],
  ['textMuted', 'disabled', 4.5],
  ['onPrimary', 'primary', 4.5],
  ['onPrimary', 'primaryPressed', 4.5],
  ['primary', 'background', 4.5],
  ['primary', 'surface', 4.5],
  ['primary', 'primarySoft', 4.5],
  ['success', 'successSoft', 4.5],
  ['warning', 'warningSoft', 4.5],
  ['error', 'errorSoft', 4.5],
  ['error', 'surface', 4.5],
  ['error', 'background', 4.5],
  ['border', 'surface', 3],
  ['border', 'background', 3],
  ['stitchOnPrimary', 'primary', 3],
  ['focus', 'surface', 3],
  ['focus', 'background', 3],
];

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const c = ((n >> shift) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe.each(['light', 'dark'] as const)('the %s theme', (scheme) => {
  it.each(pairs)('puts %s on %s with enough contrast', (fg, bg, needs) => {
    const { colors } = themeFor(scheme);
    expect(contrast(colors[fg], colors[bg])).toBeGreaterThanOrEqual(needs);
  });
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
