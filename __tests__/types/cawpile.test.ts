import { calculateCawpileAverage, type CawpileRating } from '@/types/cawpile';

const unrated: CawpileRating = {
  characters: null,
  atmosphere: null,
  writing: null,
  plot: null,
  intrigue: null,
  logic: null,
  enjoyment: null,
};

describe('calculateCawpileAverage', () => {
  test('averages all seven facets', () => {
    const rating: CawpileRating = {
      characters: 10,
      atmosphere: 10,
      writing: 2,
      plot: 2,
      intrigue: 2,
      logic: 10,
      enjoyment: 2,
    };

    // (10 + 10 + 2 + 2 + 2 + 10 + 2) / 7 = 38 / 7 = 5.43
    expect(calculateCawpileAverage(rating)).toBe(5.4);
  });

  test.each([
    ['characters'],
    ['atmosphere'],
    ['logic'],
  ] as const)('counts the %s facet', (facet) => {
    const rating: CawpileRating = { ...unrated, writing: 2, [facet]: 8 };

    expect(calculateCawpileAverage(rating)).toBe(5);
  });

  test('averages a rating that only has characters, atmosphere and logic', () => {
    const rating: CawpileRating = { ...unrated, characters: 10, atmosphere: 9, logic: 8 };

    expect(calculateCawpileAverage(rating)).toBe(9);
  });

  test('skips null facets instead of counting them as zero', () => {
    const rating: CawpileRating = { ...unrated, characters: 6, enjoyment: 8 };

    expect(calculateCawpileAverage(rating)).toBe(7);
  });

  test('returns 0 when every facet is skipped', () => {
    expect(calculateCawpileAverage(unrated)).toBe(0);
  });

  test('rounds to one decimal place', () => {
    const rating: CawpileRating = { ...unrated, characters: 7, atmosphere: 8, logic: 8 };

    // 23 / 3 = 7.666...
    expect(calculateCawpileAverage(rating)).toBe(7.7);
  });

  test('ignores keys that are not CAWPILE facets', () => {
    const withExtras = { ...unrated, writing: 4, id: 'abc', average: 10 } as CawpileRating;

    expect(calculateCawpileAverage(withExtras)).toBe(4);
  });
});
