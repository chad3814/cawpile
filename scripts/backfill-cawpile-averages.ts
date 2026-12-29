/**
 * Recompute every stored CawpileRating.average from its seven facets (issue #79).
 *
 * Until the fix, calculateCawpileAverage skipped characters, atmosphere and logic,
 * so stored averages were computed from the other four facets only.
 *
 * Dry run (default, writes nothing):  npx tsx scripts/backfill-cawpile-averages.ts
 * Write the corrections:              npx tsx scripts/backfill-cawpile-averages.ts --apply
 *
 * Book.ratingSum / bayesianRating and GlobalBookStats are derived from these
 * averages, so after --apply run: npx tsx scripts/recompute-book-stats.ts
 */
import prisma from '../src/lib/prisma';
import { findAverageCorrections } from '../src/lib/db/cawpileAverageCorrections';

const BATCH_SIZE = 100;
const SAMPLE_SIZE = 10;

async function main() {
  const apply = process.argv.includes('--apply');

  const ratings = await prisma.cawpileRating.findMany({
    select: {
      id: true,
      average: true,
      characters: true,
      atmosphere: true,
      writing: true,
      plot: true,
      intrigue: true,
      logic: true,
      enjoyment: true,
    },
    orderBy: { id: 'asc' },
  });

  const corrections = findAverageCorrections(ratings);
  console.log(`${ratings.length} ratings checked, ${corrections.length} stored averages are wrong.`);

  for (const { id, from, to } of corrections.slice(0, SAMPLE_SIZE)) {
    console.log(`  ${id}: ${from} -> ${to}`);
  }
  if (corrections.length > SAMPLE_SIZE) {
    console.log(`  ...and ${corrections.length - SAMPLE_SIZE} more`);
  }

  if (!apply) {
    console.log('Dry run: nothing was written. Re-run with --apply to update them.');
    return;
  }

  let updated = 0;
  for (let i = 0; i < corrections.length; i += BATCH_SIZE) {
    const batch = corrections.slice(i, i + BATCH_SIZE);
    // Raw SQL so @updatedAt is not bumped: this is a repair, not a user edit.
    await prisma.$transaction(
      batch.map(({ id, to }) => prisma.$executeRaw`UPDATE "CawpileRating" SET "average" = ${to} WHERE "id" = ${id}`)
    );
    updated += batch.length;
    console.log(`Updated ${updated}/${corrections.length}`);
  }

  console.log('Done. Now run: npx tsx scripts/recompute-book-stats.ts');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
