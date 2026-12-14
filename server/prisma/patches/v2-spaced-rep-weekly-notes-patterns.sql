-- Migration patch for 4-step SRS intervals, weekly goal budgets, pattern tags, and 3-field structured notes

ALTER TABLE "User"
    ADD COLUMN IF NOT EXISTS "pacePreset" TEXT NOT NULL DEFAULT 'balanced',
    ADD COLUMN IF NOT EXISTS "weeklyNewTarget" INTEGER NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS "weeklyReviewTarget" INTEGER NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS "weeklyRestDays" INTEGER NOT NULL DEFAULT 2;

ALTER TABLE "Problem"
    ADD COLUMN IF NOT EXISTS "primaryPattern" TEXT;

ALTER TABLE "SolvedProblem"
    ADD COLUMN IF NOT EXISTS "noteTrigger" TEXT,
    ADD COLUMN IF NOT EXISTS "noteInvariant" TEXT,
    ADD COLUMN IF NOT EXISTS "noteEdgeCase" TEXT;

-- One-time legacy 6-stage [1, 3, 7, 14, 30, 90] -> 4-stage [3, 10, 28, 60] stage migration:
-- Old 0 (1d)  -> New 0 (3d)
-- Old 1 (3d)  -> New 0 (3d)
-- Old 2 (7d)  -> New 1 (10d)
-- Old 3 (14d) -> New 1 (10d)
-- Old 4 (30d) -> New 2 (28d)
-- Old 5 (90d) -> New 3 (60d)
UPDATE "SolvedProblem"
SET "currentReviewStage" = CASE "currentReviewStage"
    WHEN 0 THEN 0
    WHEN 1 THEN 0
    WHEN 2 THEN 1
    WHEN 3 THEN 1
    WHEN 4 THEN 2
    WHEN 5 THEN 3
    ELSE LEAST(GREATEST("currentReviewStage", 0), 3)
END
WHERE "currentReviewStage" > 0;
