import {
    calculateNextReview,
    MAX_STAGE,
    migrateLegacyIntervalDays,
    migrateLegacyStage,
    normalizeReviewStage,
    scheduleInitialReview,
    STAGE_INTERVALS,
} from "./scheduler.js";

describe("4-step spaced repetition scheduler", () => {
    const baseDate = new Date("2026-01-15T12:00:00.000Z");

    it("uses the revised 3, 10, 28, 60 day intervals", () => {
        expect(STAGE_INTERVALS).toEqual([3, 10, 28, 60]);
        expect(MAX_STAGE).toBe(3);
    });

    it("schedules initial review 3 days after solving at stage 0", () => {
        const initial = scheduleInitialReview(baseDate);
        expect(initial).toEqual({
            nextStage: 0,
            intervalDays: 3,
            mastered: false,
            nextReviewAt: new Date("2026-01-18T12:00:00.000Z"),
        });
    });

    it("advances 3 -> 10 -> 28 -> 60 on Easy and marks Day 60 as Mastered", () => {
        const step1 = calculateNextReview(0, "easy", baseDate);
        expect(step1).toMatchObject({ nextStage: 1, intervalDays: 10, mastered: false });
        expect(step1.nextReviewAt).toEqual(new Date("2026-01-25T12:00:00.000Z"));

        const step2 = calculateNextReview(1, "easy", baseDate);
        expect(step2).toMatchObject({ nextStage: 2, intervalDays: 28, mastered: false });
        expect(step2.nextReviewAt).toEqual(new Date("2026-02-12T12:00:00.000Z"));

        const step3 = calculateNextReview(2, "easy", baseDate);
        expect(step3).toMatchObject({ nextStage: 3, intervalDays: 60, mastered: false });
        expect(step3.nextReviewAt).toEqual(new Date("2026-03-16T12:00:00.000Z"));

        const mastered = calculateNextReview(3, "easy", baseDate);
        expect(mastered).toMatchObject({ nextStage: 3, intervalDays: 60, mastered: true });
    });

    it("repeats the current interval on Effortful without changing stage or graduating", () => {
        expect(calculateNextReview(0, "effort", baseDate)).toMatchObject({ nextStage: 0, intervalDays: 3, mastered: false });
        expect(calculateNextReview(1, "effort", baseDate)).toMatchObject({ nextStage: 1, intervalDays: 10, mastered: false });
        expect(calculateNextReview(2, "effort", baseDate)).toMatchObject({ nextStage: 2, intervalDays: 28, mastered: false });
        expect(calculateNextReview(3, "effort", baseDate)).toMatchObject({ nextStage: 3, intervalDays: 60, mastered: false });
    });

    it("steps down one interval on Forgotten (60 -> 28 -> 10 -> 3 -> 3)", () => {
        expect(calculateNextReview(3, "forgot", baseDate)).toMatchObject({ nextStage: 2, intervalDays: 28, mastered: false });
        expect(calculateNextReview(2, "forgot", baseDate)).toMatchObject({ nextStage: 1, intervalDays: 10, mastered: false });
        expect(calculateNextReview(1, "forgot", baseDate)).toMatchObject({ nextStage: 0, intervalDays: 3, mastered: false });
        expect(calculateNextReview(0, "forgot", baseDate)).toMatchObject({ nextStage: 0, intervalDays: 3, mastered: false });
    });

    it("postpones by 1 day on Skip without changing stage", () => {
        const skipped = calculateNextReview(2, "skipped", baseDate);
        expect(skipped).toEqual({
            nextStage: 2,
            intervalDays: 1,
            mastered: false,
            nextReviewAt: new Date("2026-01-16T12:00:00.000Z"),
        });
    });

    it("migrates legacy 6-interval records (1->3, 3->3, 7->10, 14->10, 30->28, 90->60)", () => {
        expect(migrateLegacyIntervalDays(1)).toBe(3);
        expect(migrateLegacyIntervalDays(3)).toBe(3);
        expect(migrateLegacyIntervalDays(7)).toBe(10);
        expect(migrateLegacyIntervalDays(14)).toBe(10);
        expect(migrateLegacyIntervalDays(30)).toBe(28);
        expect(migrateLegacyIntervalDays(90)).toBe(60);

        expect(migrateLegacyStage(0)).toBe(0);
        expect(migrateLegacyStage(1)).toBe(0);
        expect(migrateLegacyStage(2)).toBe(1);
        expect(migrateLegacyStage(3)).toBe(1);
        expect(migrateLegacyStage(4)).toBe(2);
        expect(migrateLegacyStage(5)).toBe(3);

        // Runtime normalization safely bounds legacy stages 4 & 5 without corrupting active 0..3
        expect(normalizeReviewStage(-1)).toBe(0);
        expect(normalizeReviewStage(1)).toBe(1);
        expect(normalizeReviewStage(4)).toBe(2);
        expect(normalizeReviewStage(5)).toBe(3);
    });
});
