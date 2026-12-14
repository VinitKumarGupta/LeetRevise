import { Router } from "express";
import { z } from "zod";
import db from "../db.js";
import { authenticateToken, AuthenticatedRequest } from "../middleware/auth.js";
import {
    calculateNextReview,
    getStageIntervalDays,
    normalizeReviewStage,
} from "../utils/scheduler.js";
import {
    compareProblemsByPriority,
    selectDashboardDueQueue,
} from "../utils/priority.js";
import { groupByPattern, resolvePrimaryPattern } from "../utils/patterns.js";

const router = Router();

const reviewSchema = z.object({
    result: z.enum(["easy", "effort", "forgot", "skipped"]),
    notes: z.string().optional(),
    trigger: z.string().optional(),
    invariant: z.string().optional(),
    edgeCase: z.string().optional(),
});

const updateNotesSchema = z.object({
    notes: z.string().optional(),
    trigger: z.string().optional(),
    invariant: z.string().optional(),
    edgeCase: z.string().optional(),
});

const updateStatusSchema = z.object({
    status: z.enum(["active", "paused", "completed"]),
});

const updatePatternSchema = z.object({
    primaryPattern: z.string().trim().min(1, "Pattern tag is required").max(40),
});

const toggleStarSchema = z.object({
    starred: z.boolean(),
});

function buildStructuredNotes(
    solvedProblem: {
        noteTrigger?: string | null;
        noteInvariant?: string | null;
        noteEdgeCase?: string | null;
    },
    history?: Array<{ notes?: string | null }>,
) {
    const trigger = solvedProblem.noteTrigger ?? "";
    const invariant = solvedProblem.noteInvariant ?? "";
    const edgeCase = solvedProblem.noteEdgeCase ?? "";
    const hasStructured = Boolean(
        trigger.trim() || invariant.trim() || edgeCase.trim(),
    );
    const legacyNotes =
        history?.find((h) => h.notes && h.notes.trim())?.notes?.trim() ?? "";

    return {
        trigger,
        invariant: hasStructured ? invariant : legacyNotes,
        edgeCase,
        legacyMigrated: !hasStructured && Boolean(legacyNotes),
    };
}

function formatHistoryNoteSnapshot(fields: {
    trigger?: string;
    invariant?: string;
    edgeCase?: string;
    notes?: string;
}): string | undefined {
    const parts: string[] = [];
    if (fields.trigger?.trim()) parts.push(`Trigger: ${fields.trigger.trim()}`);
    if (fields.invariant?.trim()) parts.push(`Invariant: ${fields.invariant.trim()}`);
    if (fields.edgeCase?.trim()) parts.push(`Edge case: ${fields.edgeCase.trim()}`);
    if (parts.length > 0) return parts.join("\n");
    return fields.notes?.trim() ? fields.notes : undefined;
}

// GET ALL USER PROBLEMS (with search, filter, sorting, pattern grouping)
router.get("/", authenticateToken, async (req: AuthenticatedRequest, res) => {
    try {
        const userId = req.user!.id;
        const { search, difficulty, status, sortBy, pattern } = req.query;

        // Build Prisma query clauses
        const whereClause: any = {
            userId,
        };

        // Filter by difficulty
        if (
            difficulty &&
            ["Easy", "Medium", "Hard"].includes(difficulty as string)
        ) {
            whereClause.problem = {
                ...whereClause.problem,
                difficulty: difficulty as string,
            };
        }

        // Filter by search query (title, topic, primaryPattern)
        if (search && (search as string).trim() !== "") {
            const searchStr = (search as string).trim();
            whereClause.problem = {
                ...whereClause.problem,
                OR: [
                    { title: { contains: searchStr, mode: "insensitive" } },
                    { topics: { contains: searchStr, mode: "insensitive" } },
                    { primaryPattern: { contains: searchStr, mode: "insensitive" } },
                ],
            };
        }

        let solvedProblems = await db.solvedProblem.findMany({
            where: whereClause,
            include: {
                problem: true,
            },
        });

        const now = new Date();
        const startOfToday = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
        );

        // Map status/due criteria before pattern counts so chip counts match current tab
        if (status) {
            solvedProblems = solvedProblems.filter((item) => {
                if (status === "starred") return item.isStarred;
                if (status === "completed") return item.status === "completed";
                if (status === "paused") return item.status === "paused";
                if (item.status !== "active") return false;

                const nextReview = new Date(item.nextReviewAt);
                if (status === "due") {
                    return nextReview <= now;
                }
                if (status === "overdue") {
                    return nextReview < startOfToday;
                }
                if (status === "upcoming") {
                    return nextReview > now;
                }
                return true;
            });
        }

        // Resolve canonical primaryPattern and dueStatus
        let items = solvedProblems.map((item) => {
            const nextReview = new Date(item.nextReviewAt);
            let itemDueStatus:
                | "due"
                | "overdue"
                | "upcoming"
                | "completed"
                | "paused" = "upcoming";

            if (item.status === "completed") itemDueStatus = "completed";
            else if (item.status === "paused") itemDueStatus = "paused";
            else if (nextReview < startOfToday) itemDueStatus = "overdue";
            else if (nextReview <= now) itemDueStatus = "due";

            const primaryPattern = resolvePrimaryPattern(
                item.problem.topics,
                item.problem.primaryPattern,
            );
            const normalizedStage = normalizeReviewStage(item.currentReviewStage);

            return {
                ...item,
                currentReviewStage: normalizedStage,
                intervalDays: getStageIntervalDays(normalizedStage),
                primaryPattern,
                dueStatus: itemDueStatus,
            };
        });

        // Compute pattern counts across the status-filtered items
        const patternCountMap = new Map<string, number>();
        for (const item of items) {
            patternCountMap.set(
                item.primaryPattern,
                (patternCountMap.get(item.primaryPattern) ?? 0) + 1,
            );
        }
        const patternCounts = Array.from(patternCountMap.entries())
            .map(([p, count]) => ({ pattern: p, count }))
            .sort((a, b) => b.count - a.count);

        // Optional pattern filter
        if (pattern && (pattern as string).trim() !== "") {
            const targetPattern = (pattern as string).trim();
            items = items.filter((item) => item.primaryPattern === targetPattern);
        }

        // Sorting
        if (sortBy === "due_asc") {
            items.sort(
                (a, b) =>
                    new Date(a.nextReviewAt).getTime() -
                    new Date(b.nextReviewAt).getTime(),
            );
        } else if (sortBy === "due_desc") {
            items.sort(
                (a, b) =>
                    new Date(b.nextReviewAt).getTime() -
                    new Date(a.nextReviewAt).getTime(),
            );
        } else if (sortBy === "date_asc") {
            items.sort(
                (a, b) =>
                    new Date(a.solvedAt).getTime() -
                    new Date(b.solvedAt).getTime(),
            );
        } else if (sortBy === "date_desc") {
            items.sort(
                (a, b) =>
                    new Date(b.solvedAt).getTime() -
                    new Date(a.solvedAt).getTime(),
            );
        } else if (sortBy === "diff_asc" || sortBy === "diff_desc") {
            const diffWeight = { Easy: 1, Medium: 2, Hard: 3 };
            items.sort((a, b) => {
                const weightA =
                    diffWeight[
                        a.problem.difficulty as "Easy" | "Medium" | "Hard"
                    ] || 0;
                const weightB =
                    diffWeight[
                        b.problem.difficulty as "Easy" | "Medium" | "Hard"
                    ] || 0;
                return sortBy === "diff_asc"
                    ? weightA - weightB
                    : weightB - weightA;
            });
        } else {
            items.sort((a, b) => compareProblemsByPriority(a, b, now));
        }

        return res.json({
            problems: items,
            patternGroups: groupByPattern(items),
            patternCounts,
        });
    } catch (error) {
        console.error("Fetch solved problems error:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
});

// GET CAPPED & PATTERN-GROUPED DUE QUEUE FOR DASHBOARD
router.get(
    "/dashboard-queue",
    authenticateToken,
    async (req: AuthenticatedRequest, res) => {
        try {
            const userId = req.user!.id;
            const pattern = (req.query.pattern as string | undefined) || null;
            const requestedLimit = Number(req.query.limit ?? 3);
            const limit = Number.isFinite(requestedLimit)
                ? Math.max(1, Math.min(5, Math.round(requestedLimit)))
                : 3;

            const now = new Date();
            const startOfToday = new Date(
                now.getFullYear(),
                now.getMonth(),
                now.getDate(),
            );

            const activeDue = await db.solvedProblem.findMany({
                where: {
                    userId,
                    status: "active",
                    nextReviewAt: { lte: now },
                },
                include: {
                    problem: true,
                },
            });

            const enriched = activeDue.map((item) => {
                const nextReview = new Date(item.nextReviewAt);
                const dueStatus = nextReview < startOfToday ? "overdue" : "due";
                const normalizedStage = normalizeReviewStage(item.currentReviewStage);
                return {
                    ...item,
                    currentReviewStage: normalizedStage,
                    intervalDays: getStageIntervalDays(normalizedStage),
                    dueStatus,
                    primaryPattern: resolvePrimaryPattern(
                        item.problem.topics,
                        item.problem.primaryPattern,
                    ),
                };
            });

            const selection = selectDashboardDueQueue(enriched, {
                limit,
                pattern,
                now,
            });

            return res.json(selection);
        } catch (error) {
            console.error("Fetch dashboard due queue error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    },
);

// GET SINGLE PROBLEM DETAILS
router.get(
    "/:id",
    authenticateToken,
    async (req: AuthenticatedRequest, res) => {
        try {
            const userId = req.user!.id;
            const id = req.params.id as string;

            const solvedProblem = await db.solvedProblem.findFirst({
                where: { id, userId },
                include: {
                    problem: true,
                    history: {
                        orderBy: { reviewedAt: "desc" },
                    },
                },
            });

            if (!solvedProblem) {
                return res
                    .status(404)
                    .json({ message: "Problem tracking record not found" });
            }

            // Get current due status
            const now = new Date();
            const startOfToday = new Date(
                now.getFullYear(),
                now.getMonth(),
                now.getDate(),
            );
            const nextReview = new Date(solvedProblem.nextReviewAt);
            let dueStatus:
                | "due"
                | "overdue"
                | "upcoming"
                | "completed"
                | "paused" = "upcoming";

            if (solvedProblem.status === "completed") dueStatus = "completed";
            else if (solvedProblem.status === "paused") dueStatus = "paused";
            else if (nextReview < startOfToday) dueStatus = "overdue";
            else if (nextReview <= now) dueStatus = "due";

            const normalizedStage = normalizeReviewStage(
                solvedProblem.currentReviewStage,
            );
            const primaryPattern = resolvePrimaryPattern(
                solvedProblem.problem.topics,
                solvedProblem.problem.primaryPattern,
            );
            const structuredNotes = buildStructuredNotes(
                solvedProblem,
                solvedProblem.history,
            );

            return res.json({
                problem: {
                    ...solvedProblem,
                    currentReviewStage: normalizedStage,
                    intervalDays: getStageIntervalDays(normalizedStage),
                    primaryPattern,
                    structuredNotes,
                    dueStatus,
                },
            });
        } catch (error) {
            console.error("Fetch problem detail error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    },
);

// LOG A PROBLEM REVIEW (SUBMIT OUTCOME)
router.post(
    "/:id/review",
    authenticateToken,
    async (req: AuthenticatedRequest, res) => {
        try {
            const userId = req.user!.id;
            const id = req.params.id as string;
            const { result, notes, trigger, invariant, edgeCase } =
                reviewSchema.parse(req.body);

            const solvedProblem = await db.solvedProblem.findFirst({
                where: { id, userId },
            });

            if (!solvedProblem) {
                return res
                    .status(404)
                    .json({ message: "Problem tracking record not found" });
            }

            const currentStage = normalizeReviewStage(
                solvedProblem.currentReviewStage,
            );
            const next = calculateNextReview(currentStage, result, new Date());

            const nextStatus = next.mastered
                ? "completed"
                : solvedProblem.status === "paused" ||
                    solvedProblem.status === "completed"
                  ? "active"
                  : solvedProblem.status;

            const noteData: Record<string, string | undefined> = {};
            if (trigger !== undefined) noteData.noteTrigger = trigger;
            if (invariant !== undefined) noteData.noteInvariant = invariant;
            else if (
                notes !== undefined &&
                !solvedProblem.noteTrigger &&
                !solvedProblem.noteInvariant &&
                !solvedProblem.noteEdgeCase
            ) {
                noteData.noteInvariant = notes;
            }
            if (edgeCase !== undefined) noteData.noteEdgeCase = edgeCase;

            // Update the solved problem record
            const updated = await db.solvedProblem.update({
                where: { id },
                data: {
                    currentReviewStage: next.nextStage,
                    nextReviewAt: next.nextReviewAt,
                    lastReviewedAt: new Date(),
                    reviewCount: { increment: 1 },
                    status: nextStatus,
                    ...noteData,
                },
            });

            // Create review history entry
            const historyEntry = await db.reviewHistory.create({
                data: {
                    solvedProblemId: id,
                    result,
                    notes: formatHistoryNoteSnapshot({
                        trigger,
                        invariant,
                        edgeCase,
                        notes,
                    }),
                },
            });

            return res.json({
                message: next.mastered
                    ? "Problem mastered and graduated from the active queue!"
                    : "Review logged successfully",
                mastered: next.mastered,
                intervalDays: next.intervalDays,
                solvedProblem: updated,
                historyEntry,
            });
        } catch (error: any) {
            if (error instanceof z.ZodError) {
                return res
                    .status(400)
                    .json({ message: error.errors[0].message });
            }
            console.error("Review logging error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    },
);

// UPDATE STRUCTURED PERSONAL NOTES FOR A PROBLEM
router.patch(
    "/:id/notes",
    authenticateToken,
    async (req: AuthenticatedRequest, res) => {
        try {
            const userId = req.user!.id;
            const id = req.params.id as string;
            const { notes, trigger, invariant, edgeCase } =
                updateNotesSchema.parse(req.body);

            const solvedProblem = await db.solvedProblem.findFirst({
                where: { id, userId },
            });

            if (!solvedProblem) {
                return res
                    .status(404)
                    .json({ message: "Problem tracking record not found" });
            }

            const hasStructuredInput =
                trigger !== undefined ||
                invariant !== undefined ||
                edgeCase !== undefined;

            const updated = await db.solvedProblem.update({
                where: { id },
                data: hasStructuredInput
                    ? {
                          ...(trigger !== undefined
                              ? { noteTrigger: trigger }
                              : {}),
                          ...(invariant !== undefined
                              ? { noteInvariant: invariant }
                              : {}),
                          ...(edgeCase !== undefined
                              ? { noteEdgeCase: edgeCase }
                              : {}),
                      }
                    : {
                          noteInvariant: notes ?? "",
                      },
            });

            return res.json({
                message: "Notes updated successfully",
                structuredNotes: buildStructuredNotes(updated),
            });
        } catch (error: any) {
            if (error instanceof z.ZodError) {
                return res
                    .status(400)
                    .json({ message: error.errors[0].message });
            }
            console.error("Notes update error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    },
);

// UPDATE PRIMARY PATTERN TAG FOR A PROBLEM
router.patch(
    "/:id/pattern",
    authenticateToken,
    async (req: AuthenticatedRequest, res) => {
        try {
            const userId = req.user!.id;
            const id = req.params.id as string;
            const { primaryPattern } = updatePatternSchema.parse(req.body);

            const solvedProblem = await db.solvedProblem.findFirst({
                where: { id, userId },
                select: { problemId: true },
            });

            if (!solvedProblem) {
                return res
                    .status(404)
                    .json({ message: "Problem tracking record not found" });
            }

            const updatedProblem = await db.problem.update({
                where: { id: solvedProblem.problemId },
                data: { primaryPattern },
            });

            return res.json({
                message: "Primary pattern updated",
                primaryPattern: updatedProblem.primaryPattern,
            });
        } catch (error: any) {
            if (error instanceof z.ZodError) {
                return res
                    .status(400)
                    .json({ message: error.errors[0].message });
            }
            console.error("Pattern update error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    },
);

// TOGGLE STARRED STATE
router.patch(
    "/:id/star",
    authenticateToken,
    async (req: AuthenticatedRequest, res) => {
        try {
            const userId = req.user!.id;
            const id = req.params.id as string;
            const { starred } = toggleStarSchema.parse(req.body);

            const solvedProblem = await db.solvedProblem.findFirst({
                where: { id, userId },
            });

            if (!solvedProblem) {
                return res
                    .status(404)
                    .json({ message: "Problem tracking record not found" });
            }

            const updated = await db.solvedProblem.update({
                where: { id },
                data: { isStarred: starred },
            });

            return res.json({
                message: starred ? "Problem starred" : "Problem unstarred",
                solvedProblem: updated,
            });
        } catch (error: any) {
            if (error instanceof z.ZodError) {
                return res
                    .status(400)
                    .json({ message: error.errors[0].message });
            }
            console.error("Star update error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    },
);

// UPDATE STATE STATUS (ACTIVE, PAUSED, COMPLETED)
router.patch(
    "/:id/status",
    authenticateToken,
    async (req: AuthenticatedRequest, res) => {
        try {
            const userId = req.user!.id;
            const id = req.params.id as string;
            const { status } = updateStatusSchema.parse(req.body);

            const solvedProblem = await db.solvedProblem.findFirst({
                where: { id, userId },
            });

            if (!solvedProblem) {
                return res
                    .status(404)
                    .json({ message: "Problem tracking record not found" });
            }

            const updated = await db.solvedProblem.update({
                where: { id },
                data: { status },
            });

            return res.json({
                message: `Problem status set to ${status}`,
                solvedProblem: updated,
            });
        } catch (error: any) {
            if (error instanceof z.ZodError) {
                return res
                    .status(400)
                    .json({ message: error.errors[0].message });
            }
            console.error("Status update error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    },
);

// DELETE SOLVED PROBLEM FROM TRACKING
router.delete(
    "/:id",
    authenticateToken,
    async (req: AuthenticatedRequest, res) => {
        try {
            const userId = req.user!.id;
            const id = req.params.id as string;

            const solvedProblem = await db.solvedProblem.findFirst({
                where: { id, userId },
            });

            if (!solvedProblem) {
                return res
                    .status(404)
                    .json({ message: "Problem tracking record not found" });
            }

            await db.solvedProblem.delete({
                where: { id },
            });

            return res.json({
                message: "Problem tracking removed successfully",
            });
        } catch (error) {
            console.error("Delete problem error:", error);
            return res.status(500).json({ message: "Internal server error" });
        }
    },
);

export default router;
