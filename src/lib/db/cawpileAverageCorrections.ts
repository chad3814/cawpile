import { calculateCawpileAverage, type CawpileRating } from '@/types/cawpile';

export interface StoredCawpileRating extends CawpileRating {
  id: string;
  average: number;
}

export interface AverageCorrection {
  id: string;
  from: number;
  to: number;
}

// Averages are stored rounded to one decimal, so anything smaller is float noise.
const EPSILON = 1e-9;

/**
 * Compares each stored average with the one `calculateCawpileAverage` gives
 * for its facets, and returns the ratings whose stored value is wrong.
 */
export function findAverageCorrections(ratings: readonly StoredCawpileRating[]): AverageCorrection[] {
  const corrections: AverageCorrection[] = [];

  for (const rating of ratings) {
    const correct = calculateCawpileAverage(rating);

    if (Math.abs(rating.average - correct) > EPSILON) {
      corrections.push({ id: rating.id, from: rating.average, to: correct });
    }
  }

  return corrections;
}
