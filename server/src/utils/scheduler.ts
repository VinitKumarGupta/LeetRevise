// Revised 4-Step Spaced Repetition Intervals in days:
// Stage 0: 3 days
// Stage 1: 10 days
// Stage 2: 28 days (~4 weeks)
// Stage 3: 60 days (~2 months) -> completing Stage 3 as 'easy' graduates the problem as Mastered
export const STAGE_INTERVALS = [3, 10, 28, 60] as const;
export const MAX_STAGE = STAGE_INTERVALS.length - 1; // 3

export const LEGACY_STAGE_INTERVALS = [1, 3, 7, 14, 30, 90] as const;

const LEGACY_INTERVAL_MAP: Record<number, number> = {
  1: 3,
  3: 3,
  7: 10,
  14: 10,
  30: 28,
  90: 60,
};

const LEGACY_STAGE_MAP: Record<number, number> = {
  0: 0, // 1d -> 3d
  1: 0, // 3d -> 3d
  2: 1, // 7d -> 10d
  3: 1, // 14d -> 10d
  4: 2, // 30d -> 28d
  5: 3, // 90d -> 60d
};

export type ReviewOutcome = 'easy' | 'effort' | 'forgot' | 'skipped';

export interface ScheduleResult {
  nextStage: number;
  nextReviewAt: Date;
  intervalDays: number;
  mastered: boolean;
}

/**
 * Maps a legacy interval duration (1, 3, 7, 14, 30, 90 days) to the revised 4-step interval (3, 10, 28, 60 days).
 */
export function migrateLegacyIntervalDays(intervalDays: number): number {
  if (intervalDays in LEGACY_INTERVAL_MAP) {
    return LEGACY_INTERVAL_MAP[intervalDays];
  }
  if (intervalDays <= 3) return 3;
  if (intervalDays <= 14) return 10;
  if (intervalDays <= 30) return 28;
  return 60;
}

/**
 * Converts a legacy 6-stage index (0..5) to the revised 4-stage index (0..3).
 */
export function migrateLegacyStage(legacyStage: number): number {
  if (legacyStage <= 0) return 0;
  if (legacyStage >= 5) return MAX_STAGE;
  return LEGACY_STAGE_MAP[legacyStage] ?? MAX_STAGE;
}

/**
 * Safely normalizes any stored stage index for runtime scheduling without corrupting active 0..3 stages,
 * while mapping any unmigrated legacy stages 4 (30d -> 28d, stage 2) and 5+ (90d -> 60d, stage 3).
 */
export function normalizeReviewStage(stage: number): number {
  if (!Number.isFinite(stage) || stage <= 0) return 0;
  if (stage === 4) return 2;
  if (stage >= 5) return MAX_STAGE;
  return Math.floor(stage);
}

/**
 * Returns the interval in days for a given stage index.
 */
export function getStageIntervalDays(stage: number): number {
  return STAGE_INTERVALS[normalizeReviewStage(stage)];
}

/**
 * Schedules the initial review for a newly solved/synced problem (Stage 0 -> 3 days).
 */
export function scheduleInitialReview(baseDate: Date = new Date()): ScheduleResult {
  const intervalDays = STAGE_INTERVALS[0];
  const nextReviewAt = new Date(baseDate);
  nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);

  return {
    nextStage: 0,
    nextReviewAt,
    intervalDays,
    mastered: false,
  };
}

/**
 * Calculates the next review stage, date, and mastery state based on the 4-step spaced repetition schedule.
 *
 * - easy: Advance to next stage (3 -> 10 -> 28 -> 60). Completing Day 60 (Stage 3) marks the problem Mastered.
 * - effort: Repeat the current interval without changing stage.
 * - forgot: Step down one stage (60 -> 28 -> 10 -> 3 -> 3).
 * - skipped: Postpone 1 day without changing stage.
 */
export function calculateNextReview(
  currentStage: number,
  result: ReviewOutcome,
  baseDate: Date = new Date()
): ScheduleResult {
  const stage = normalizeReviewStage(currentStage);
  let nextStage = stage;
  let intervalDays: number = STAGE_INTERVALS[stage];
  let mastered = false;

  switch (result) {
    case 'easy':
      if (stage >= MAX_STAGE) {
        nextStage = MAX_STAGE;
        intervalDays = STAGE_INTERVALS[MAX_STAGE];
        mastered = true;
      } else {
        nextStage = stage + 1;
        intervalDays = STAGE_INTERVALS[nextStage];
      }
      break;

    case 'effort':
      nextStage = stage;
      intervalDays = STAGE_INTERVALS[nextStage];
      break;

    case 'forgot':
      nextStage = Math.max(0, stage - 1);
      intervalDays = STAGE_INTERVALS[nextStage];
      break;

    case 'skipped':
      nextStage = stage;
      intervalDays = 1;
      break;
  }

  const nextReviewAt = new Date(baseDate);
  nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);

  return {
    nextStage,
    nextReviewAt,
    intervalDays,
    mastered,
  };
}
