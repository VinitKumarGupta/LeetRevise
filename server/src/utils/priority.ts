import { groupByPattern, PatternGroup, resolvePrimaryPattern } from './patterns.js';

export interface PrioritizableProblem {
    id: string;
    nextReviewAt: Date | string;
    currentReviewStage: number;
    reviewCount?: number;
    lastReviewedAt?: Date | string | null;
    solvedAt: Date | string;
    isStarred: boolean;
    status: string;
    primaryPattern?: string;
    problem?: {
        topics?: string;
        primaryPattern?: string | null;
        [key: string]: any;
    };
    [key: string]: any;
}

export interface ClassifiedProblem<T extends PrioritizableProblem> {
    item: T;
    rank: number;
    isDueToday: boolean;
    isOverdue: boolean;
    isScheduledRevision: boolean;
    isRecentlySolved: boolean;
    daysSinceSolved: number;
}

/**
 * Classifies a problem into a priority tier based on spaced-repetition status:
 *
 * Rank 1: Due Today - Stage Transition (Stage >= 1 in DB, Stage 2+ in UI)
 * Rank 2: Due Today - First Review (Stage 0 in DB, Stage 1 in UI)
 * Rank 3: Overdue Scheduled Revision (Stage >= 1 or has review history)
 * Rank 4: Overdue Recent First Review (Stage 0, solved within last 7 days)
 * Rank 5: Long-Overdue Newly Tracked Backlog (Stage 0, no review history, solved > 7 days ago)
 * Rank 6: Upcoming (Future review date)
 */
export function classifyProblem<T extends PrioritizableProblem>(
    item: T,
    now: Date = new Date(),
): ClassifiedProblem<T> {
    const nextReview = new Date(item.nextReviewAt);
    const solvedDate = new Date(item.solvedAt);

    const startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
    );
    const endOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        23,
        59,
        59,
        999,
    );

    const isOverdue = nextReview < startOfToday;
    const isDueToday = nextReview >= startOfToday && nextReview <= now;
    const isScheduledForToday = nextReview >= startOfToday && nextReview <= endOfToday;

    // Scheduled revision = has advanced past stage 0, or has review history
    const isScheduledRevision =
        (item.currentReviewStage ?? 0) > 0 ||
        (item.reviewCount ?? 0) > 0 ||
        Boolean(item.lastReviewedAt);

    const daysSinceSolved = Math.floor(
        (now.getTime() - solvedDate.getTime()) / (1000 * 60 * 60 * 24),
    );
    const isRecentlySolved = daysSinceSolved <= 7;

    let rank = 6; // Upcoming by default

    if (isDueToday || isScheduledForToday) {
        if (isScheduledRevision && item.currentReviewStage > 0) {
            rank = 1; // Due today: Scheduled stage transition
        } else {
            rank = 2; // Due today: Initial scheduled review
        }
    } else if (isOverdue) {
        if (isScheduledRevision) {
            rank = 3; // Overdue active scheduled revision
        } else if (isRecentlySolved) {
            rank = 4; // Overdue recent first review
        } else {
            rank = 5; // Long-overdue newly tracked backlog problem
        }
    }

    return {
        item,
        rank,
        isDueToday: isDueToday || isScheduledForToday,
        isOverdue,
        isScheduledRevision,
        isRecentlySolved,
        daysSinceSolved,
    };
}

/**
 * Consistent comparison function for sorting problems by priority:
 * 1. Priority Rank (Scheduled due today -> overdue scheduled -> backlog -> upcoming)
 * 2. Starred status (Starred problems first within the same rank)
 * 3. Review Stage (Higher stage transitions first)
 * 4. Earliest due date (nextReviewAt ascending)
 */
export function compareProblemsByPriority<T extends PrioritizableProblem>(
    a: T,
    b: T,
    now: Date = new Date(),
): number {
    const classA = classifyProblem(a, now);
    const classB = classifyProblem(b, now);

    // 1. Rank comparison
    if (classA.rank !== classB.rank) {
        return classA.rank - classB.rank;
    }

    // 2. Starred problems first
    if (a.isStarred !== b.isStarred) {
        return a.isStarred ? -1 : 1;
    }

    // 3. Higher stage first for stage transitions
    if (a.currentReviewStage !== b.currentReviewStage) {
        return b.currentReviewStage - a.currentReviewStage;
    }

    // 4. Earliest due date first
    return (
        new Date(a.nextReviewAt).getTime() -
        new Date(b.nextReviewAt).getTime()
    );
}

/**
 * Selects revision candidates for daily digest email reminders.
 *
 * Rules:
 * - Collects all active scheduled revisions requiring revision today (Rank 1, 2, 3, 4).
 * - Sends up to `maxActiveAllowed` (default 3) prioritized active problems.
 * - Additionally includes up to `maxBacklogAllowed` (default 2) backlog problems
 *   (Rank 5: long-overdue, never-reviewed) so they are surfaced alongside active ones
 *   rather than being permanently suppressed.
 * - If NO active scheduled revisions exist but user has backlog:
 *   picks up to `maxBacklogAllowed` prioritized backlog problems to preserve momentum.
 */
export function getRevisionEmailCandidates<T extends PrioritizableProblem>(
    problems: T[],
    now: Date = new Date(),
    maxActiveAllowed = 3,
    maxBacklogAllowed = 2,
): {
    problemsToSend: T[];
    backlogToSend: T[];
    totalDueCount: number;
    activeScheduledCount: number;
    backlogCount: number;
} {
    const classified = problems.map((p) => classifyProblem(p, now));

    // Sort all problems using consistent priority comparator
    classified.sort((a, b) => compareProblemsByPriority(a.item, b.item, now));

    const activeScheduled = classified
        .filter((c) => c.rank >= 1 && c.rank <= 4)
        .map((c) => c.item);

    const backlog = classified
        .filter((c) => c.rank === 5)
        .map((c) => c.item);

    let problemsToSend: T[] = [];
    let backlogToSend: T[] = [];

    if (activeScheduled.length > 0) {
        // Send prioritized active scheduled revisions
        problemsToSend = activeScheduled.slice(0, maxActiveAllowed);
        // Also surface backlog problems so they aren't permanently hidden
        backlogToSend = backlog.slice(0, maxBacklogAllowed);
    } else if (backlog.length > 0) {
        // If no active scheduled revisions, offer backlog problems to preserve momentum
        backlogToSend = backlog.slice(0, maxBacklogAllowed);
    }

    return {
        problemsToSend,
        backlogToSend,
        totalDueCount: problems.length,
        activeScheduledCount: activeScheduled.length,
        backlogCount: backlog.length,
    };
}

export interface DashboardDueQueueResult<T> {
    visibleItems: (T & { primaryPattern: string })[];
    visibleGroups: PatternGroup<T & { primaryPattern: string }>[];
    catchUpItems: (T & { primaryPattern: string })[];
    catchUpGroups: PatternGroup<T & { primaryPattern: string }>[];
    totalDueCount: number;
    filteredDueCount: number;
    patternCounts: { pattern: string; count: number }[];
}

/**
 * Selects up to `limit` (default 3) visible due items for the dashboard, prioritizing by priority rank / overdue age
 * while preferring pairing due items that share the same primary pattern tag.
 * All remaining due items are returned in `catchUpItems` and grouped by pattern tag.
 */
export function selectDashboardDueQueue<T extends PrioritizableProblem>(
    dueProblems: T[],
    options: {
        limit?: number;
        pattern?: string | null;
        now?: Date;
    } = {},
): DashboardDueQueueResult<T> {
    const limit = Math.max(1, options.limit ?? 3);
    const now = options.now ?? new Date();
    const patternFilter = options.pattern?.trim() || null;

    const enriched = dueProblems.map((item) => ({
        ...item,
        primaryPattern: resolvePrimaryPattern(
            item.problem?.topics,
            item.primaryPattern ?? item.problem?.primaryPattern,
        ),
    }));

    // Sort all due items by priority & overdue age
    enriched.sort((a, b) => compareProblemsByPriority(a, b, now));

    // Count items per pattern across all due problems
    const countMap = new Map<string, number>();
    for (const item of enriched) {
        countMap.set(item.primaryPattern, (countMap.get(item.primaryPattern) ?? 0) + 1);
    }
    const patternCounts = Array.from(countMap.entries())
        .map(([pattern, count]) => ({ pattern, count }))
        .sort((a, b) => b.count - a.count);

    const filtered = patternFilter
        ? enriched.filter((item) => item.primaryPattern === patternFilter)
        : enriched;

    if (filtered.length <= limit) {
        return {
            visibleItems: filtered,
            visibleGroups: groupByPattern(filtered),
            catchUpItems: [],
            catchUpGroups: [],
            totalDueCount: enriched.length,
            filteredDueCount: filtered.length,
            patternCounts,
        };
    }

    const selected: (T & { primaryPattern: string })[] = [];
    const selectedIds = new Set<string>();

    const pickItem = (item: T & { primaryPattern: string }) => {
        if (!selectedIds.has(item.id) && selected.length < limit) {
            selected.push(item);
            selectedIds.add(item.id);
        }
    };

    // 1. Always include the top-priority / most overdue anchor item
    const anchor = filtered[0];
    pickItem(anchor);

    // 2. Prefer pairing items that share the anchor's pattern tag
    for (const candidate of filtered) {
        if (selected.length >= limit) break;
        if (candidate.primaryPattern === anchor.primaryPattern) {
            pickItem(candidate);
        }
    }

    // 3. If slots remain, prefer pairing items from the highest-priority pattern that has >= 2 remaining items
    if (selected.length < limit) {
        const remaining = filtered.filter((item) => !selectedIds.has(item.id));
        const remainingSlots = limit - selected.length;

        if (remainingSlots >= 2) {
            const remainingByPattern = new Map<string, (T & { primaryPattern: string })[]>();
            for (const item of remaining) {
                const list = remainingByPattern.get(item.primaryPattern);
                if (list) list.push(item);
                else remainingByPattern.set(item.primaryPattern, [item]);
            }

            for (const list of remainingByPattern.values()) {
                if (list.length >= 2) {
                    for (const item of list.slice(0, remainingSlots)) {
                        pickItem(item);
                    }
                    break;
                }
            }
        }

        // Fill any remaining slots in priority order
        for (const candidate of remaining) {
            if (selected.length >= limit) break;
            pickItem(candidate);
        }
    }

    // Group selected visible items by pattern so shared-pattern problems sit back-to-back
    const visibleGroups = groupByPattern(selected);
    const visibleItems = visibleGroups.flatMap((g) => g.items);

    const catchUpRaw = filtered.filter((item) => !selectedIds.has(item.id));
    const catchUpGroups = groupByPattern(catchUpRaw);
    const catchUpItems = catchUpGroups.flatMap((g) => g.items);

    return {
        visibleItems,
        visibleGroups,
        catchUpItems,
        catchUpGroups,
        totalDueCount: enriched.length,
        filteredDueCount: filtered.length,
        patternCounts,
    };
}
