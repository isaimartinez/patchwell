import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { allBrands } from '@/brand';
import { Wordmark } from '@/components/wordmark';

// #14: the wordmark comes from each brand's config. These run once per brand folder.

describe.each(allBrands.map((brand) => [brand.id, brand] as const))(
  'the %s wordmark',
  (_, brand) => {
    const { text, font, letterSpacing, style } = brand.config.wordmark;
    const day = brand.config.colors.light;

    it('shows the brand’s text, in its font and letter spacing', async () => {
      await render(<Wordmark brand={brand} />);

      const name = StyleSheet.flatten(screen.getByText(text).props.style);
      expect(name.fontFamily).toBe(brand.config.fonts[font].family);
      expect(name.letterSpacing).toBe(letterSpacing);
    });

    it(`uses the ${style} style, in the brand’s colors`, async () => {
      await render(<Wordmark brand={brand} />);

      const mark = StyleSheet.flatten(screen.getByTestId('wordmark').props.style);
      const name = StyleSheet.flatten(screen.getByText(text).props.style);
      if (style === 'patch') {
        expect(mark.backgroundColor).toBe(day.primary);
        expect(name.color).toBe(day.onPrimary);
        const stitch = StyleSheet.flatten(screen.getByTestId('wordmark-stitch').props.style);
        expect(stitch).toMatchObject({ borderStyle: 'dashed', borderColor: day.stitchOnPrimary });
      } else {
        expect(mark.backgroundColor).toBeUndefined();
        expect(screen.queryByTestId('wordmark-stitch')).toBeNull();
        expect(name.color).toBe(day.primary);
      }
    });

    it('on a panel in the brand’s color, it is drawn in the color that reads on it (#71)', async () => {
      await render(<Wordmark brand={brand} onPrimary />);

      const name = StyleSheet.flatten(screen.getByText(text).props.style);
      expect(name.color).toBe(day.onPrimary);
      const mark = StyleSheet.flatten(screen.getByTestId('wordmark').props.style);
      expect(mark.backgroundColor).toBeUndefined();
      expect(screen.queryAllByTestId('wordmark-stitch')).toHaveLength(style === 'patch' ? 1 : 0);
    });
  },
);
