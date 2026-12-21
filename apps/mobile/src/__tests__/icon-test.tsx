import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { allBrands } from '@/brand';
import { Icon } from '@/components/icon';
import { AssistantMark, Avatar, initialsOf } from '@/components/monogram';
import { colors, size } from '@/theme/tokens';

// #64: the app's icons (Lucide, through react-native-svg) and its marks.

// The props of every element drawn inside one, depth first.
type Drawn = { props: Record<string, unknown>; children: (Drawn | string)[] };
const propsUnder = (node: Drawn): Record<string, unknown>[] =>
  node.children.flatMap((child) =>
    typeof child === 'string' ? [] : [child.props, ...propsUnder(child)],
  );

it('draws an icon at the icon size, in the color it is given, and hides it from screen readers', async () => {
  await render(<Icon name="message" color={colors.textMuted} />);

  const icon = screen.getByTestId('icon-message', { includeHiddenElements: true });
  expect(icon).toHaveProp('aria-hidden', true);
  expect(StyleSheet.flatten(icon.props.style)).toMatchObject({
    width: size.icon,
    height: size.icon,
  });
  const drawn = propsUnder(icon as unknown as Drawn);
  expect(drawn.some((props) => props.stroke === colors.textMuted)).toBe(true);
});

it('draws a small icon at the small size', async () => {
  await render(<Icon name="check" color={colors.success} small />);

  const icon = screen.getByTestId('icon-check', { includeHiddenElements: true });
  expect(StyleSheet.flatten(icon.props.style).width).toBe(size.iconSmall);
});

it('writes a person’s initials from their name: one or two letters', () => {
  expect(initialsOf('Dana')).toBe('D');
  expect(initialsOf('Dana R.')).toBe('DR');
  expect(initialsOf('morgan lee smith')).toBe('ML');
});

it('draws a person as their initials on the brand’s soft color', async () => {
  await render(<Avatar name="Dana R." />);

  const avatar = screen.getByTestId('avatar', { includeHiddenElements: true });
  expect(avatar).toHaveTextContent('DR');
  expect(StyleSheet.flatten(avatar.props.style).backgroundColor).toBe(colors.primarySoft);
});

describe.each(allBrands.map((brand) => [brand.id, brand] as const))(
  'the %s assistant mark',
  (_, brand) => {
    it('is the wordmark’s first letter on the brand’s primary, stitched only on a patch brand', async () => {
      await render(<AssistantMark brand={brand} />);

      const mark = screen.getByTestId('assistant-mark', { includeHiddenElements: true });
      expect(mark).toHaveTextContent(brand.config.wordmark.text.charAt(0));
      expect(StyleSheet.flatten(mark.props.style).backgroundColor).toBe(
        brand.config.colors.light.primary,
      );
      const stitch = screen.queryByTestId('assistant-mark-stitch', {
        includeHiddenElements: true,
      });
      expect(stitch !== null).toBe(brand.config.wordmark.style === 'patch');
    });
  },
);
