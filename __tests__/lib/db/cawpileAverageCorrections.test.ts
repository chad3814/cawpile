import { findAverageCorrections, type StoredCawpileRating } from '@/lib/db/cawpileAverageCorrections';

function stored(overrides: Partial<StoredCawpileRating>): StoredCawpileRating {
  return {
    id: 'r1',
    average: 0,
    characters: null,
    atmosphere: null,
    writing: null,
    plot: null,
    intrigue: null,
    logic: null,
    enjoyment: null,
    ...overrides,
  };
}

describe('findAverageCorrections', () => {
  test('returns a correction when the stored average left out characters, atmosphere and logic', () => {
    const rating = stored({
      id: 'wrong',
      characters: 10,
      atmosphere: 10,
      writing: 2,
      plot: 2,
      intrigue: 2,
      logic: 10,
      enjoyment: 2,
      average: 2,
    });

    expect(findAverageCorrections([rating])).toEqual([{ id: 'wrong', from: 2, to: 5.4 }]);
  });

  test('corrects a rating stored as 0 that only has the previously ignored facets', () => {
    const rating = stored({ id: 'zero', characters: 10, logic: 10, average: 0 });

    expect(findAverageCorrections([rating])).toEqual([{ id: 'zero', from: 0, to: 10 }]);
  });

  test('leaves ratings whose stored average is already correct', () => {
    const rating = stored({ writing: 6, plot: 8, average: 7 });

    expect(findAverageCorrections([rating])).toEqual([]);
  });

  test('returns only the ratings that need changing, in input order', () => {
    const ratings = [
      stored({ id: 'a', characters: 9, writing: 5, average: 5 }),
      stored({ id: 'b', writing: 5, average: 5 }),
      stored({ id: 'c', atmosphere: 1, plot: 3, average: 3 }),
    ];

    expect(findAverageCorrections(ratings)).toEqual([
      { id: 'a', from: 5, to: 7 },
      { id: 'c', from: 3, to: 2 },
    ]);
  });
});
