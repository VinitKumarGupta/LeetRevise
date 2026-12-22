import { createLocalDayFormatter } from './localDay.js';

export type PacePreset = 'steady' | 'balanced' | 'push' | 'custom';

export interface WeeklyGoalConfig {
  pacePreset: PacePreset;
  weeklyNewTarget: number;
  weeklyReviewTarget: number;
  weeklyRestDays: number;
}

export const PACE_PRESETS: Record<Exclude<PacePreset, 'custom'>, Omit<WeeklyGoalConfig, 'pacePreset'>> = {
  steady: {
    weeklyNewTarget: 5,
    weeklyReviewTarget: 5,
    weeklyRestDays: 2,
  },
  balanced: {
    weeklyNewTarget: 10,
    weeklyReviewTarget: 10,
    weeklyRestDays: 2,
  },
  push: {
    weeklyNewTarget: 15,
    weeklyReviewTarget: 15,
    weeklyRestDays: 1,
  },
};

export interface TrackedProblemForGoal {
  solvedAt: Date;
  createdAt?: Date;
  history: { reviewedAt: Date; result: string }[];
}

export interface WeeklyGoalProgress {
  pacePreset: PacePreset;
  weeklyNewCount: number;
  weeklyReviewCount: number;
  weeklyNewTarget: number;
  weeklyReviewTarget: number;
  weeklyRestDays: number;
  restDaysUsed: number;
  restDaysRemaining: number;
  activeDaysThisWeek: number;
  weekStart: string;
  weekEnd: string;
  onTrack: boolean;
}

export interface WeeklyStreakResult {
  currentStreak: number;
  maxStreak: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDayKeyUtc(dayKey: string): number {
  return Date.parse(`${dayKey}T00:00:00Z`);
}

function formatDayKeyUtc(utcMs: number): string {
  return new Date(utcMs).toISOString().slice(0, 10);
}

function addDaysToDayKey(dayKey: string, days: number): string {
  return formatDayKeyUtc(parseDayKeyUtc(dayKey) + days * DAY_MS);
}

/**
 * Returns the Monday (ISO week start) YYYY-MM-DD for a given YYYY-MM-DD day key.
 */
export function getWeekStartDayKey(dayKey: string): string {
  const utcDate = new Date(parseDayKeyUtc(dayKey));
  const dayOfWeek = utcDate.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const offsetFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  return addDaysToDayKey(dayKey, -offsetFromMonday);
}

export function normalizeWeeklyConfig(config?: Partial<WeeklyGoalConfig> | null): WeeklyGoalConfig {
  const preset = (config?.pacePreset as PacePreset) || 'balanced';
  if (preset !== 'custom' && preset in PACE_PRESETS) {
    const base = PACE_PRESETS[preset as Exclude<PacePreset, 'custom'>];
    return {
      pacePreset: preset,
      weeklyNewTarget: clampInt(config?.weeklyNewTarget ?? base.weeklyNewTarget, 1, 100),
      weeklyReviewTarget: clampInt(config?.weeklyReviewTarget ?? base.weeklyReviewTarget, 1, 100),
      weeklyRestDays: clampInt(config?.weeklyRestDays ?? base.weeklyRestDays, 1, 2),
    };
  }
  return {
    pacePreset: 'custom',
    weeklyNewTarget: clampInt(config?.weeklyNewTarget ?? 10, 1, 100),
    weeklyReviewTarget: clampInt(config?.weeklyReviewTarget ?? 10, 1, 100),
    weeklyRestDays: clampInt(config?.weeklyRestDays ?? 2, 1, 2),
  };
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Computes weekly goal progress (Mon-Sun in the user's timezone) and remaining rest days.
 */
export function getWeeklyGoalProgress(
  problems: TrackedProblemForGoal[],
  timeZone: string,
  now: Date = new Date(),
  config?: Partial<WeeklyGoalConfig> | null
): WeeklyGoalProgress {
  const resolved = normalizeWeeklyConfig(config);
  const formatDay = createLocalDayFormatter(timeZone);
  const todayKey = formatDay(now);
  const weekStart = getWeekStartDayKey(todayKey);
  const weekEnd = addDaysToDayKey(weekStart, 6);

  let weeklyNewCount = 0;
  const reviewProblemDays = new Set<string>();
  const activeDays = new Set<string>();

  for (let i = 0; i < problems.length; i++) {
    const problem = problems[i];
    const addedAt = problem.createdAt ?? problem.solvedAt;
    if (addedAt <= now) {
      const solveDay = formatDay(addedAt);
      if (solveDay >= weekStart && solveDay <= todayKey) {
        weeklyNewCount++;
        activeDays.add(solveDay);
      }
    }

    for (const entry of problem.history) {
      if (entry.reviewedAt > now) continue;
      if (!['easy', 'effort', 'forgot'].includes(entry.result)) continue;
      const reviewDay = formatDay(entry.reviewedAt);
      if (reviewDay >= weekStart && reviewDay <= todayKey) {
        reviewProblemDays.add(`${i}:${reviewDay}`);
        activeDays.add(reviewDay);
      }
    }
  }

  const weeklyReviewCount = reviewProblemDays.size;

  // Only completed past days in the current week (before today) count as definite rest days used.
  let restDaysUsed = 0;
  let cursor = weekStart;
  while (cursor < todayKey) {
    if (!activeDays.has(cursor)) {
      restDaysUsed++;
    }
    cursor = addDaysToDayKey(cursor, 1);
  }

  const restDaysRemaining = Math.max(0, resolved.weeklyRestDays - restDaysUsed);
  const onTrack =
    restDaysUsed <= resolved.weeklyRestDays ||
    weeklyNewCount + weeklyReviewCount >= resolved.weeklyNewTarget + resolved.weeklyReviewTarget;

  return {
    pacePreset: resolved.pacePreset,
    weeklyNewCount,
    weeklyReviewCount,
    weeklyNewTarget: resolved.weeklyNewTarget,
    weeklyReviewTarget: resolved.weeklyReviewTarget,
    weeklyRestDays: resolved.weeklyRestDays,
    restDaysUsed,
    restDaysRemaining,
    activeDaysThisWeek: activeDays.size,
    weekStart,
    weekEnd,
    onTrack,
  };
}

/**
 * Calculates current and max active-day streak while forgiving up to `weeklyRestDays` (1-2) rest days per Mon-Sun week,
 * as long as the user stays on track for their weekly budget (`weeklyNewTarget + weeklyReviewTarget`).
 */
export function calculateWeeklyStreak(
  problems: TrackedProblemForGoal[],
  timeZone: string,
  now: Date = new Date(),
  config?: Partial<WeeklyGoalConfig> | null
): WeeklyStreakResult {
  const resolved = normalizeWeeklyConfig(config);
  const formatDay = createLocalDayFormatter(timeZone);
  const todayKey = formatDay(now);
  const weeklyBudget = resolved.weeklyNewTarget + resolved.weeklyReviewTarget;

  const activeDays = new Set<string>();
  const weekUnits = new Map<string, number>();
  const seenReviewDay = new Set<string>();

  for (let i = 0; i < problems.length; i++) {
    const problem = problems[i];
    const addedAt = problem.createdAt ?? problem.solvedAt;
    if (addedAt <= now) {
      const solveDay = formatDay(addedAt);
      activeDays.add(solveDay);
      const wk = getWeekStartDayKey(solveDay);
      weekUnits.set(wk, (weekUnits.get(wk) ?? 0) + 1);
    }

    for (const entry of problem.history) {
      if (entry.reviewedAt > now) continue;
      if (!['easy', 'effort', 'forgot'].includes(entry.result)) continue;
      const reviewDay = formatDay(entry.reviewedAt);
      const dedupKey = `${i}:${reviewDay}`;
      if (!seenReviewDay.has(dedupKey)) {
        seenReviewDay.add(dedupKey);
        activeDays.add(reviewDay);
        const wk = getWeekStartDayKey(reviewDay);
        weekUnits.set(wk, (weekUnits.get(wk) ?? 0) + 1);
      }
    }
  }

  if (activeDays.size === 0) {
    return { currentStreak: 0, maxStreak: 0 };
  }

  const sortedDays = Array.from(activeDays).sort();
  const firstDayKey = sortedDays[0];

  let runningStreak = 0;
  let maxStreak = 0;

  let currentWeekKey = getWeekStartDayKey(firstDayKey);
  let restDaysInWeek = 0;
  let spanDaysInWeek = 0;

  let cursor = firstDayKey;
  while (cursor <= todayKey) {
    const dayWeekKey = getWeekStartDayKey(cursor);

    if (dayWeekKey !== currentWeekKey) {
      // Evaluate the just-completed week against the weekly budget.
      const completedUnits = weekUnits.get(currentWeekKey) ?? 0;
      const requiredUnits =
        spanDaysInWeek < 7
          ? Math.floor(weeklyBudget * (spanDaysInWeek / 7))
          : weeklyBudget;

      if (completedUnits < requiredUnits) {
        runningStreak = 0;
      }

      currentWeekKey = dayWeekKey;
      restDaysInWeek = 0;
      spanDaysInWeek = 0;
    }

    spanDaysInWeek++;

    if (activeDays.has(cursor)) {
      runningStreak++;
      if (runningStreak > maxStreak) {
        maxStreak = runningStreak;
      }
    } else if (cursor < todayKey) {
      // Only completed days before today consume the rest-day allowance.
      restDaysInWeek++;
      const currentWeekUnits = weekUnits.get(currentWeekKey) ?? 0;
      const currentWeekComplete = currentWeekUnits >= weeklyBudget;
      if (restDaysInWeek > resolved.weeklyRestDays && !currentWeekComplete) {
        runningStreak = 0;
      }
    }

    cursor = addDaysToDayKey(cursor, 1);
  }

  return {
    currentStreak: runningStreak,
    maxStreak,
  };
}
