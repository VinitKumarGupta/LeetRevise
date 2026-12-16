import {
    classifyProblem,
    compareProblemsByPriority,
    getRevisionEmailCandidates,
    PrioritizableProblem,
    selectDashboardDueQueue,
} from "./priority.js";
import { resolvePrimaryPattern } from "./patterns.js";

describe("Prioritization and Reminder Logic", () => {
    const fixedNow = new Date("2026-10-25T12:00:00Z");

    const createProblem = (
        overrides: Partial<PrioritizableProblem>,
    ): PrioritizableProblem => ({
        id: "p1",
        nextReviewAt: new Date("2026-10-25T10:00:00Z"),
        currentReviewStage: 0,
        reviewCount: 0,
        lastReviewedAt: null,
        solvedAt: new Date("2026-10-24T10:00:00Z"),
        isStarred: false,
        status: "active",
        ...overrides,
    });

    describe("classifyProblem", () => {
        it("classifies scheduled stage transition due today as Rank 1", () => {
            const problem = createProblem({
                currentReviewStage: 1, // Stage 2 in UI
                reviewCount: 1,
                lastReviewedAt: new Date("2026-10-22T10:00:00Z"),
                nextReviewAt: new Date("2026-10-25T10:00:00Z"), // Due today
            });

            const classified = classifyProblem(problem, fixedNow);
            expect(classified.rank).toBe(1);
            expect(classified.isDueToday).toBe(true);
            expect(classified.isScheduledRevision).toBe(true);
        });

        it("classifies first review due today as Rank 2", () => {
            const problem = createProblem({
                currentReviewStage: 0,
                reviewCount: 0,
                solvedAt: new Date("2026-10-24T10:00:00Z"),
                nextReviewAt: new Date("2026-10-25T10:00:00Z"), // Due today
            });

            const classified = classifyProblem(problem, fixedNow);
            expect(classified.rank).toBe(2);
            expect(classified.isDueToday).toBe(true);
        });

        it("classifies overdue scheduled revision as Rank 3", () => {
            const problem = createProblem({
                title: "Product of Array Except Self",
                currentReviewStage: 1, // Stage 2 in UI
                reviewCount: 1,
                lastReviewedAt: new Date("2026-09-01T10:00:00Z"),
                nextReviewAt: new Date("2026-10-02T10:00:00Z"), // 23d overdue
            });

            const classified = classifyProblem(problem, fixedNow);
            expect(classified.rank).toBe(3);
            expect(classified.isOverdue).toBe(true);
            expect(classified.isScheduledRevision).toBe(true);
        });

        it("classifies recent first review that is overdue as Rank 4", () => {
            const problem = createProblem({
                currentReviewStage: 0,
                reviewCount: 0,
                solvedAt: new Date("2026-10-22T10:00:00Z"), // 3 days ago (recent)
                nextReviewAt: new Date("2026-10-23T10:00:00Z"), // 2 days overdue
            });

            const classified = classifyProblem(problem, fixedNow);
            expect(classified.rank).toBe(4);
            expect(classified.isOverdue).toBe(true);
            expect(classified.isRecentlySolved).toBe(true);
        });

        it("classifies long-overdue newly tracked problem (e.g. 40+ days) as Rank 5 (Backlog)", () => {
            const problem = createProblem({
                title: "Group Anagrams",
                currentReviewStage: 0,
                reviewCount: 0,
                lastReviewedAt: null,
                solvedAt: new Date("2026-07-28T10:00:00Z"), // 89 days ago
                nextReviewAt: new Date("2026-07-29T10:00:00Z"), // 43+ days overdue
            });

            const classified = classifyProblem(problem, fixedNow);
            expect(classified.rank).toBe(5);
            expect(classified.isOverdue).toBe(true);
            expect(classified.isRecentlySolved).toBe(false);
            expect(classified.isScheduledRevision).toBe(false);
        });
    });

    describe("compareProblemsByPriority", () => {
        it("prioritizes scheduled revision due today over 40+ day overdue backlog", () => {
            const backlogProblem = createProblem({
                id: "backlog-1",
                title: "Group Anagrams",
                currentReviewStage: 0,
                nextReviewAt: new Date("2026-07-29T10:00:00Z"), // 43d overdue
                solvedAt: new Date("2026-07-28T10:00:00Z"),
            });

            const activeDueToday = createProblem({
                id: "active-today",
                title: "Two Sum",
                currentReviewStage: 1, // Stage 2 transition
                reviewCount: 1,
                lastReviewedAt: new Date("2026-10-22T10:00:00Z"),
                nextReviewAt: new Date("2026-10-25T10:00:00Z"), // Due today
                solvedAt: new Date("2026-10-21T10:00:00Z"),
            });

            const result = compareProblemsByPriority(activeDueToday, backlogProblem, fixedNow);
            expect(result).toBeLessThan(0); // activeDueToday comes before backlogProblem
        });

        it("prioritizes overdue scheduled revisions over long-overdue unreviewed backlog", () => {
            const backlogProblem = createProblem({
                id: "backlog-1",
                title: "Group Anagrams",
                currentReviewStage: 0,
                nextReviewAt: new Date("2026-07-29T10:00:00Z"), // 43d overdue
                solvedAt: new Date("2026-07-28T10:00:00Z"),
            });

            const overdueScheduled = createProblem({
                id: "scheduled-overdue",
                title: "Longest Consecutive Sequence",
                currentReviewStage: 1, // Stage 2/6
                reviewCount: 1,
                lastReviewedAt: new Date("2026-10-10T10:00:00Z"),
                nextReviewAt: new Date("2026-10-17T10:00:00Z"), // 8d overdue
                solvedAt: new Date("2026-08-28T10:00:00Z"),
            });

            const result = compareProblemsByPriority(overdueScheduled, backlogProblem, fixedNow);
            expect(result).toBeLessThan(0); // overdueScheduled comes before backlog
        });

        it("prioritizes starred problems within the same rank", () => {
            const unstarred = createProblem({
                id: "unstarred",
                isStarred: false,
                currentReviewStage: 1,
                reviewCount: 1,
                nextReviewAt: new Date("2026-10-25T10:00:00Z"),
            });

            const starred = createProblem({
                id: "starred",
                isStarred: true,
                currentReviewStage: 1,
                reviewCount: 1,
                nextReviewAt: new Date("2026-10-25T10:00:00Z"),
            });

            expect(compareProblemsByPriority(starred, unstarred, fixedNow)).toBeLessThan(0);
        });
    });

    describe("getRevisionEmailCandidates", () => {
        it("sends all scheduled revisions due today and includes backlog alongside", () => {
            const activeScheduled1 = createProblem({
                id: "active-1",
                currentReviewStage: 1,
                reviewCount: 1,
                nextReviewAt: new Date("2026-10-25T10:00:00Z"),
            });

            const activeScheduled2 = createProblem({
                id: "active-2",
                currentReviewStage: 2,
                reviewCount: 2,
                nextReviewAt: new Date("2026-10-25T10:00:00Z"),
            });

            const overdueScheduled = createProblem({
                id: "active-3",
                currentReviewStage: 1,
                reviewCount: 1,
                nextReviewAt: new Date("2026-10-20T10:00:00Z"), // 5d overdue
            });

            // 10 long-overdue backlog problems
            const backlogProblems = Array.from({ length: 10 }, (_, i) =>
                createProblem({
                    id: `backlog-${i}`,
                    currentReviewStage: 0,
                    reviewCount: 0,
                    solvedAt: new Date("2026-08-01T10:00:00Z"),
                    nextReviewAt: new Date("2026-08-02T10:00:00Z"),
                }),
            );

            const allProblems = [
                ...backlogProblems,
                activeScheduled1,
                activeScheduled2,
                overdueScheduled,
            ];

            const result = getRevisionEmailCandidates(allProblems, fixedNow);

            expect(result.totalDueCount).toBe(13);
            expect(result.activeScheduledCount).toBe(3);
            expect(result.backlogCount).toBe(10);
            // Must include all 3 active scheduled revisions
            expect(result.problemsToSend).toHaveLength(3);
            expect(result.problemsToSend.map((p) => p.id)).toEqual([
                "active-2", // Stage 2 transition first
                "active-1", // Stage 1 transition second
                "active-3", // Overdue scheduled third
            ]);
            // Must also include up to 2 backlog problems
            expect(result.backlogToSend).toHaveLength(2);
            expect(result.backlogToSend.every((p) => p.id.startsWith("backlog-"))).toBe(true);
        });

        it("limits scheduled revisions to at most 3 even when 6 or more are due", () => {
            const sixDueProblems = Array.from({ length: 6 }, (_, i) =>
                createProblem({
                    id: `active-${i}`,
                    currentReviewStage: 1,
                    reviewCount: 1,
                    nextReviewAt: new Date(`2026-10-2${i}T10:00:00Z`),
                }),
            );

            const result = getRevisionEmailCandidates(sixDueProblems, fixedNow);

            expect(result.activeScheduledCount).toBe(6);
            expect(result.problemsToSend).toHaveLength(3); // Capped at exactly 3
            expect(result.backlogToSend).toHaveLength(0); // No backlog
        });

        it("suggests up to 2 backlog focus problems when user has NO active scheduled revisions", () => {
            const backlogProblems = [
                createProblem({
                    id: "backlog-unstarred",
                    isStarred: false,
                    solvedAt: new Date("2026-08-01T10:00:00Z"),
                    nextReviewAt: new Date("2026-08-02T10:00:00Z"),
                }),
                createProblem({
                    id: "backlog-starred-1",
                    isStarred: true,
                    solvedAt: new Date("2026-08-05T10:00:00Z"),
                    nextReviewAt: new Date("2026-08-06T10:00:00Z"),
                }),
                createProblem({
                    id: "backlog-starred-2",
                    isStarred: true,
                    solvedAt: new Date("2026-08-10T10:00:00Z"),
                    nextReviewAt: new Date("2026-08-11T10:00:00Z"),
                }),
            ];

            const result = getRevisionEmailCandidates(backlogProblems, fixedNow);

            expect(result.totalDueCount).toBe(3);
            expect(result.activeScheduledCount).toBe(0);
            expect(result.backlogCount).toBe(3);
            expect(result.problemsToSend).toHaveLength(0); // No active scheduled
            expect(result.backlogToSend).toHaveLength(2); // Backlog capped at 2
            // Starred backlog problems should be chosen first
            expect(result.backlogToSend.map((p) => p.id)).toEqual([
                "backlog-starred-1",
                "backlog-starred-2",
            ]);
        });
    });

    describe("selectDashboardDueQueue & pattern grouping", () => {
        it("resolves specific algorithmic pattern tags ahead of generic tags", () => {
            expect(resolvePrimaryPattern("Array, String, Sliding Window")).toBe("Sliding Window");
            expect(resolvePrimaryPattern("Array, Dynamic Programming")).toBe("DP");
            expect(resolvePrimaryPattern("Depth-First Search, Graph, Topological Sort")).toBe("Graphs");
            expect(resolvePrimaryPattern("Tree, Depth-First Search, Binary Tree")).toBe("Trees");
            expect(resolvePrimaryPattern("Array, Stack, Monotonic Stack")).toBe("Monotonic Stack");
        });

        it("caps visible due items at 3 and folds remaining items into catchUpItems grouped by pattern", () => {
            const dueItems: PrioritizableProblem[] = Array.from({ length: 14 }, (_, idx) => {
                const patternTopics =
                    idx % 3 === 0
                        ? "Array, Sliding Window"
                        : idx % 3 === 1
                          ? "Graph, Breadth-First Search"
                          : "Dynamic Programming";
                return createProblem({
                    id: `due-${idx}`,
                    currentReviewStage: 1,
                    reviewCount: 1,
                    nextReviewAt: new Date(`2026-10-${String(10 + idx).padStart(2, "0")}T10:00:00Z`),
                    problem: { topics: patternTopics },
                });
            });

            const result = selectDashboardDueQueue(dueItems, { limit: 3, now: fixedNow });

            expect(result.totalDueCount).toBe(14);
            expect(result.visibleItems).toHaveLength(3);
            expect(result.catchUpItems).toHaveLength(11);
            expect(result.visibleItems.map((item) => item.id)).toEqual(["due-0", "due-1", "due-2"]);
            expect(result.visibleGroups).toHaveLength(3);
            expect(result.catchUpGroups.length).toBeGreaterThanOrEqual(2);
            expect(result.patternCounts).toEqual(
                expect.arrayContaining([
                    { pattern: "Sliding Window", count: 5 },
                    { pattern: "Graphs", count: 5 },
                    { pattern: "DP", count: 4 },
                ]),
            );
        });

        it("keeps the top review and prefers three distinct patterns", () => {
            const dueItems: PrioritizableProblem[] = [
                createProblem({
                    id: "anchor-bs",
                    currentReviewStage: 2,
                    reviewCount: 2,
                    nextReviewAt: new Date("2026-10-25T10:00:00Z"), // Rank 1 anchor
                    problem: { topics: "Binary Search" },
                }),
                createProblem({
                    id: "tp-only",
                    currentReviewStage: 1,
                    reviewCount: 1,
                    nextReviewAt: new Date("2026-10-15T10:00:00Z"), // Rank 3 single Two Pointers
                    problem: { topics: "Two Pointers" },
                }),
                createProblem({
                    id: "graph-1",
                    currentReviewStage: 1,
                    reviewCount: 1,
                    nextReviewAt: new Date("2026-10-18T10:00:00Z"),
                    problem: { topics: "Graph, Topological Sort" },
                }),
                createProblem({
                    id: "graph-2",
                    currentReviewStage: 1,
                    reviewCount: 1,
                    nextReviewAt: new Date("2026-10-19T10:00:00Z"),
                    problem: { topics: "Breadth-First Search, Graph" },
                }),
            ];

            const result = selectDashboardDueQueue(dueItems, { limit: 3, now: fixedNow });
            expect(result.visibleItems.map((i) => i.id)).toEqual(["anchor-bs", "tp-only", "graph-1"]);
            expect(result.visibleGroups.map((g) => [g.pattern, g.items.length])).toEqual([
                ["Binary Search", 1],
                ["Two Pointers", 1],
                ["Graphs", 1],
            ]);
            expect(result.catchUpItems.map((i) => i.id)).toEqual(["graph-2"]);
        });

        it("skips repeats until every available pattern is covered, then fills by priority", () => {
            const due = ["Graph", "Graph", "Graph", "Binary Search"].map((topics, i) =>
                createProblem({
                    id: String(i),
                    currentReviewStage: 1,
                    reviewCount: 1,
                    nextReviewAt: new Date(Date.UTC(2026, 9, 10 + i)),
                    problem: { topics },
                }),
            );
            const result = selectDashboardDueQueue(due, { now: fixedNow });
            expect(result.visibleItems.map((item) => item.id)).toEqual(["0", "3", "1"]);
            expect(result.catchUpItems.map((item) => item.id)).toEqual(["2"]);
        });

        it("supports filtering the due queue by a specific pattern chip", () => {
            const dueItems: PrioritizableProblem[] = [
                createProblem({ id: "sw-1", problem: { topics: "Sliding Window" } }),
                createProblem({ id: "dp-1", problem: { topics: "Dynamic Programming" } }),
                createProblem({ id: "sw-2", problem: { topics: "Sliding Window" } }),
            ];

            const result = selectDashboardDueQueue(dueItems, {
                limit: 3,
                pattern: "Sliding Window",
                now: fixedNow,
            });
            expect(result.totalDueCount).toBe(3);
            expect(result.filteredDueCount).toBe(2);
            expect(result.visibleItems.map((i) => i.id)).toEqual(["sw-1", "sw-2"]);
            expect(result.catchUpItems).toHaveLength(0);
        });
    });
});
