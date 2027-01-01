import { useState } from "react";
import { CheckCircle2, CircleHelp, Target } from "lucide-react";
import type { WeeklyGoalSummary } from "../services/useAnalytics.js";

export const practiceListUrl =
    "https://neetcode.io/practice/practice/neetcode150";

function GoalProgress({
    label,
    count,
    target,
}: {
    label: string;
    count?: number;
    target: number;
}) {
    const progress = count === undefined ? undefined : Math.min(count, target);
    const ratio = target > 0 ? ((progress ?? 0) / target) * 100 : 0;
    return (
        <div className="grid gap-1.5">
            <div className="goal-row">
                <span>{label}</span>
                <span className="flex shrink-0 items-center gap-1 whitespace-nowrap tabular-nums">
                    {progress !== undefined && progress >= target && (
                        <CheckCircle2
                            className="size-3.5 text-easy"
                            aria-hidden="true"
                        />
                    )}
                    {count ?? "—"} / {target}
                </span>
            </div>
            <div
                className="progress-track"
                role="progressbar"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={target}
                aria-valuenow={progress}
            >
                <div className="progress-fill" style={{ width: `${ratio}%` }} />
            </div>
        </div>
    );
}

export function DailyGoal({
    weeklyGoal,
    unavailable,
}: {
    weeklyGoal?: WeeklyGoalSummary;
    unavailable: boolean;
}) {
    const newTarget = weeklyGoal?.weeklyNewTarget ?? 10;
    const reviewTarget = weeklyGoal?.weeklyReviewTarget ?? 10;
    const newCount = weeklyGoal?.weeklyNewCount;
    const reviewCount = weeklyGoal?.weeklyReviewCount;
    const restRemaining = weeklyGoal?.restDaysRemaining;
    const totalRest = weeklyGoal?.weeklyRestDays ?? 2;
    const goalMet =
        (newCount ?? 0) >= newTarget && (reviewCount ?? 0) >= reviewTarget;
    const GoalIcon = goalMet ? CheckCircle2 : Target;
    const [showSolveHelp, setShowSolveHelp] = useState(false);

    return (
        <section className="goal" aria-labelledby="weekly-goal-title">
            <div className="goal-title">
                <div className="flex items-center gap-1">
                    <h2
                        id="weekly-goal-title"
                        className="flex items-center gap-2"
                    >
                        <GoalIcon
                            className={goalMet ? "text-easy" : "text-accent"}
                            aria-hidden="true"
                        />
                        Weekly Budget
                    </h2>
                    <button
                        type="button"
                        className="icon-button goal-help-button"
                        aria-label="How weekly budget works"
                        aria-expanded={showSolveHelp}
                        aria-controls="solve-goal-help"
                        onClick={() => setShowSolveHelp((open) => !open)}
                        onBlur={() => setShowSolveHelp(false)}
                        onKeyDown={(event) => {
                            if (event.key === "Escape" && showSolveHelp) {
                                event.stopPropagation();
                                setShowSolveHelp(false);
                            }
                        }}
                    >
                        <CircleHelp aria-hidden="true" />
                    </button>
                </div>
                {goalMet ? (
                    <span role="status" className="text-easy">
                        Complete
                    </span>
                ) : restRemaining !== undefined ? (
                    <span className="text-[11px] font-bold text-muted tabular-nums">
                        {restRemaining}/{totalRest} rest left
                    </span>
                ) : null}
                <p
                    id="solve-goal-help"
                    className="goal-help"
                    hidden={!showSolveHelp}
                >
                    Weekly Mon–Sun budget with {totalRest} built-in rest{" "}
                    {totalRest === 1 ? "day" : "days"} so resting never breaks
                    your streak. Adjust pace in Settings.
                </p>
            </div>
            <div className="budget-metrics">
                <div className="grid gap-1.5">
                    <GoalProgress
                        label="New problems"
                        count={newCount}
                        target={newTarget}
                    />
                    <p className="text-xs text-muted">Counts new problems you import this week.</p>
                </div>
                <div className="grid gap-1.5">
                    <GoalProgress
                        label="Reviews logged"
                        count={reviewCount}
                        target={reviewTarget}
                    />
                </div>
            </div>
            {unavailable && (
                <p className="mt-2 text-xs text-muted">
                    Progress is unavailable.
                </p>
            )}
        </section>
    );
}
