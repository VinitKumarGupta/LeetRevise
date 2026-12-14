import {
    calculateWeeklyStreak,
    getWeeklyGoalProgress,
    normalizeWeeklyConfig,
    PACE_PRESETS,
} from "./weeklyGoal.js";

const utc = (iso: string) => new Date(iso);
const review = (iso: string, result = "easy") => ({ reviewedAt: utc(iso), result });

describe("Weekly Goal Budget & Streak Rest-Day Logic", () => {
    it("defaults to Balanced preset (10 new + 10 reviews / week, 2 rest days)", () => {
        expect(PACE_PRESETS.balanced).toEqual({
            weeklyNewTarget: 10,
            weeklyReviewTarget: 10,
            weeklyRestDays: 2,
        });
        expect(normalizeWeeklyConfig()).toEqual({
            pacePreset: "balanced",
            weeklyNewTarget: 10,
            weeklyReviewTarget: 10,
            weeklyRestDays: 2,
        });
    });

    it("tracks weekly new solves, reviews, and remaining rest days in user timezone", () => {
        // Week: Mon 2026-11-16 .. Sun 2026-11-22
        // Today is Thu 2026-11-19T12:00:00Z
        // Active on Mon (1 new, 1 review), Tue (rest day), Wed (2 new, 2 reviews) -> 1 past rest day used
        const now = utc("2026-11-19T12:00:00Z");
        const problems = [
            { solvedAt: utc("2026-11-16T10:00:00Z"), history: [] },
            { solvedAt: utc("2026-11-18T10:00:00Z"), history: [] },
            { solvedAt: utc("2026-11-18T11:00:00Z"), history: [] },
            {
                solvedAt: utc("2026-11-01T10:00:00Z"),
                history: [
                    review("2026-11-16T12:00:00Z", "easy"),
                    review("2026-11-18T12:00:00Z", "effort"),
                ],
            },
            {
                solvedAt: utc("2026-11-02T10:00:00Z"),
                history: [
                    review("2026-11-18T13:00:00Z", "forgot"),
                    review("2026-11-19T09:00:00Z", "skipped"), // skipped does not count as completed review
                ],
            },
        ];

        const progress = getWeeklyGoalProgress(problems, "UTC", now);
        expect(progress.weeklyNewCount).toBe(3);
        expect(progress.weeklyReviewCount).toBe(3);
        expect(progress.restDaysUsed).toBe(1);
        expect(progress.restDaysRemaining).toBe(1);
        expect(progress.onTrack).toBe(true);
    });

    it("preserves streak across up to 2 rest days per week when meeting weekly budget", () => {
        // Week 1: Mon Nov 16 .. Sun Nov 22 (Balanced: 10 new + 10 reviews = 20 units, 2 rest days)
        // Active Mon, Tue, Thu, Fri, Sun (rested Wed & Sat = 2 rest days).
        // Each active day: 2 new solves + 2 reviews = 4 units/day -> 20 units total!
        // Today is Mon Nov 23 (also active with 1 solve).
        const activeDays = ["2026-11-16", "2026-11-17", "2026-11-19", "2026-11-20", "2026-11-22"];
        const problems: { solvedAt: Date; history: { reviewedAt: Date; result: string }[] }[] = [];

        activeDays.forEach((day, idx) => {
            problems.push({ solvedAt: utc(`${day}T10:00:00Z`), history: [] });
            problems.push({ solvedAt: utc(`${day}T11:00:00Z`), history: [] });
            problems.push({
                solvedAt: utc(`2026-10-0${idx + 1}T10:00:00Z`),
                history: [review(`${day}T14:00:00Z`, "easy")],
            });
            problems.push({
                solvedAt: utc(`2026-10-1${idx + 1}T10:00:00Z`),
                history: [review(`${day}T15:00:00Z`, "effort")],
            });
        });
        problems.push({ solvedAt: utc("2026-11-23T09:00:00Z"), history: [] });

        const streak = calculateWeeklyStreak(problems, "UTC", utc("2026-11-23T18:00:00Z"));
        expect(streak.currentStreak).toBe(6); // 5 active days in Week 1 + Mon in Week 2
        expect(streak.maxStreak).toBe(6);
    });

    it("breaks streak when exceeding rest-day budget (e.g. 3 rest days when 2 allowed) before budget is complete", () => {
        // Week: Mon Nov 16 .. Sun Nov 22
        // Active Mon Nov 16 (2 units), then rested Tue, Wed, Thu (3 rest days > 2), then active Fri Nov 20
        const problems = [
            { solvedAt: utc("2026-11-16T10:00:00Z"), history: [] },
            { solvedAt: utc("2026-11-16T11:00:00Z"), history: [] },
            { solvedAt: utc("2026-11-20T10:00:00Z"), history: [] },
        ];

        const streak = calculateWeeklyStreak(problems, "UTC", utc("2026-11-20T18:00:00Z"));
        // Streak broke on Thu Nov 19 (3rd rest day) and restarted on Fri Nov 20
        expect(streak.currentStreak).toBe(1);
    });

    it("breaks streak at week rollover if weekly budget was missed in the completed week", () => {
        // Active 5 days Mon-Fri of Week 1 (within 2 rest days), but only 1 problem/day = 5 units < 20 required
        const activeDays = ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"];
        const problems = activeDays.map((day) => ({
            solvedAt: utc(`${day}T10:00:00Z`),
            history: [],
        }));
        problems.push({ solvedAt: utc("2026-11-23T10:00:00Z"), history: [] });

        const streak = calculateWeeklyStreak(problems, "UTC", utc("2026-11-23T18:00:00Z"));
        expect(streak.currentStreak).toBe(1); // Reset when Week 1 ended below budget
        expect(streak.maxStreak).toBe(5);
    });
});
