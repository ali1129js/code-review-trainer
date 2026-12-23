import type { Category, CategoryStat, WeakSpotRecord } from "../record/record";

export interface CategoryAccuracy {
  category: Category;
  attempts: number;
  correct: number;
  /** Percentage of attempts answered well (0–100, rounded). */
  accuracy: number;
}

export interface RecordStats {
  totalReviews: number;
  totalCorrect: number;
  overallAccuracy: number | null;
  byCategory: CategoryAccuracy[];
  weakestCategory: CategoryAccuracy | null;
}

/** Compute per-category accuracy, weakest category, and total reviews from a weak-spot record. */
export function computeRecordStats(record: WeakSpotRecord): RecordStats {
  const byCategory: CategoryAccuracy[] = [];
  let totalReviews = 0;
  let totalCorrect = 0;

  for (const [category, stat] of Object.entries(record.categories) as [Category, CategoryStat][]) {
    if (!stat || stat.attempts <= 0) continue;
    totalReviews += stat.attempts;
    totalCorrect += stat.correct;
    byCategory.push({
      category,
      attempts: stat.attempts,
      correct: stat.correct,
      accuracy: Math.round((stat.correct / stat.attempts) * 100),
    });
  }

  byCategory.sort(
    (a, b) =>
      a.accuracy - b.accuracy || b.attempts - a.attempts || a.category.localeCompare(b.category),
  );

  return {
    totalReviews,
    totalCorrect,
    overallAccuracy: totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : null,
    byCategory,
    weakestCategory: byCategory[0] ?? null,
  };
}
