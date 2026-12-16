import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
    Activity,
    AlertTriangle,
    Bell,
    BellOff,
    CalendarCheck,
    ChevronDown,
    ChevronRight,
    Clock,
    Flame,
    History,
    Layers,
    Layers3,
    Pause,
    Play,
    RefreshCw,
    SkipForward,
    SlidersHorizontal,
} from "lucide-react";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    Cell,
    CartesianGrid,
} from "recharts";
import api from "../services/api.js";
import { Leaderboard } from "../components/Leaderboard.js";
import { DifficultyBadge, Feedback, PageHeader } from "../components/ui.js";
import { useAuth } from "../context/AuthContext.js";
import {
    useAnalytics,
    type WeeklyGoalSummary,
} from "../services/useAnalytics.js";

const difficulties = ["easy", "medium", "hard"] as const;
const reviewDate = (date: string) =>
    new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" });

const presetLabelMap: Record<string, string> = {
    steady: "Steady",
    balanced: "Balanced",
    push: "Push",
    custom: "Custom",
};

interface DueQueueItem {
    id: string;
    currentReviewStage: number;
    intervalDays: number;
    nextReviewAt: string;
    dueStatus: "due" | "overdue";
    isStarred: boolean;
    primaryPattern: string;
    problem: {
        title: string;
        difficulty: string;
        topics: string;
    };
}

interface PatternGroup<T> {
    pattern: string;
    items: T[];
}

interface DashboardQueueResponse {
    focusCount: number;
    visibleItems: DueQueueItem[];
    visibleGroups: PatternGroup<DueQueueItem>[];
    catchUpItems: DueQueueItem[];
    catchUpGroups: PatternGroup<DueQueueItem>[];
    totalDueCount: number;
    filteredDueCount: number;
    patternCounts: { pattern: string; count: number }[];
}

function RevisionEmailControl() {
    const { user, updateProfile } = useAuth();
    const paused = user?.revisionEmailsPaused ?? false;
    const preferences = useMutation({
        mutationFn: (revisionEmailsPaused: boolean) =>
            updateProfile({ revisionEmailsPaused }),
    });
    const ReminderIcon = paused ? BellOff : Bell;
    const ActionIcon = paused ? Play : Pause;

    return (
        <section
            className="panel grid gap-3 p-3"
            aria-labelledby="revision-email-heading"
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="section-icon">
                        <ReminderIcon aria-hidden="true" />
                    </span>
                    <div>
                        <h2
                            id="revision-email-heading"
                            className="panel-heading"
                        >
                            Revision emails
                        </h2>
                        <p className="text-sm text-muted" role="status">
                            {paused
                                ? "Emails are paused until you resume. Your review queue is still available."
                                : "Pause your email reminders whenever you need a break."}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => preferences.mutate(!paused)}
                    disabled={preferences.isPending}
                >
                    <ActionIcon aria-hidden="true" />
                    {preferences.isPending
                        ? "Saving…"
                        : paused
                          ? "Resume Revision"
                          : "Pause Revision"}
                </button>
            </div>
            {preferences.isError && (
                <Feedback tone="error">{preferences.error.message}</Feedback>
            )}
        </section>
    );
}

function WeeklyBudgetCard({ weeklyGoal }: { weeklyGoal?: WeeklyGoalSummary }) {
    if (!weeklyGoal) return null;

    const newPct =
        weeklyGoal.weeklyNewTarget > 0
            ? Math.min(
                  100,
                  Math.round(
                      (weeklyGoal.weeklyNewCount / weeklyGoal.weeklyNewTarget) *
                          100,
                  ),
              )
            : 0;
    const reviewPct =
        weeklyGoal.weeklyReviewTarget > 0
            ? Math.min(
                  100,
                  Math.round(
                      (weeklyGoal.weeklyReviewCount /
                          weeklyGoal.weeklyReviewTarget) *
                          100,
                  ),
              )
            : 0;
    const presetLabel = presetLabelMap[weeklyGoal.pacePreset] || "Balanced";

    return (
        <section className="panel p-4" aria-labelledby="weekly-budget-heading">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                    <span className="section-icon">
                        <CalendarCheck aria-hidden="true" />
                    </span>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2
                                id="weekly-budget-heading"
                                className="panel-heading"
                            >
                                Weekly Goal Budget
                            </h2>
                            <span className="badge" data-tone="accent">
                                {presetLabel} pace
                            </span>
                        </div>
                        <p className="text-xs text-muted">
                            {weeklyGoal.restDaysRemaining}{" "}
                            {weeklyGoal.restDaysRemaining === 1
                                ? "rest day"
                                : "rest days"}{" "}
                            remaining this week · {weeklyGoal.restDaysUsed} of{" "}
                            {weeklyGoal.weeklyRestDays} used
                        </p>
                    </div>
                </div>
                <Link
                    to="/settings#weekly-pace"
                    className="button button-ghost button-small"
                >
                    <SlidersHorizontal aria-hidden="true" />
                    Adjust pace
                </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-control border border-line bg-inset p-3 grid gap-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span>New problems this week</span>
                        <span className="tabular-nums text-ink">
                            {weeklyGoal.weeklyNewCount} /{" "}
                            {weeklyGoal.weeklyNewTarget} new
                        </span>
                    </div>
                    <div
                        className="progress-track"
                        role="progressbar"
                        aria-label="New problems this week"
                        aria-valuemin={0}
                        aria-valuemax={weeklyGoal.weeklyNewTarget}
                        aria-valuenow={Math.min(
                            weeklyGoal.weeklyNewCount,
                            weeklyGoal.weeklyNewTarget,
                        )}
                    >
                        <div
                            className="progress-fill"
                            style={{ width: `${newPct}%` }}
                        />
                    </div>
                </div>

                <div className="rounded-control border border-line bg-inset p-3 grid gap-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span>Reviews completed this week</span>
                        <span className="tabular-nums text-ink">
                            {weeklyGoal.weeklyReviewCount} /{" "}
                            {weeklyGoal.weeklyReviewTarget} reviews
                        </span>
                    </div>
                    <div
                        className="progress-track"
                        role="progressbar"
                        aria-label="Reviews completed this week"
                        aria-valuemin={0}
                        aria-valuemax={weeklyGoal.weeklyReviewTarget}
                        aria-valuenow={Math.min(
                            weeklyGoal.weeklyReviewCount,
                            weeklyGoal.weeklyReviewTarget,
                        )}
                    >
                        <div
                            className="progress-fill"
                            style={
                                {
                                    width: `${reviewPct}%`,
                                    "--progress-color":
                                        "var(--color-chart-easy)",
                                } as React.CSSProperties
                            }
                        />
                    </div>
                </div>
            </div>
        </section>
    );
}

function DueQueueRow({
    item,
    busyId,
    onSkip,
    onPause,
}: {
    item: DueQueueItem;
    busyId: string | null;
    onSkip: (id: string) => void;
    onPause: (id: string) => void;
}) {
    const isBusy = busyId === item.id;
    const isOverdue = item.dueStatus === "overdue";

    return (
        <li className="due-item-row">
            <div className="min-w-0 flex-1 grid gap-1">
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        to={`/problem/${item.id}`}
                        className="text-sm font-extrabold text-ink hover:text-accent-bright truncate"
                    >
                        {item.problem.title}
                    </Link>
                    <DifficultyBadge difficulty={item.problem.difficulty} />
                    <span
                        className="badge"
                        data-tone={isOverdue ? "medium" : "accent"}
                    >
                        {isOverdue && <AlertTriangle aria-hidden="true" />}
                        {isOverdue ? "Overdue" : "Due today"}
                    </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>
                        Step {item.currentReviewStage + 1} / 4 · Day{" "}
                        {item.intervalDays}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" aria-hidden="true" />
                        {reviewDate(item.nextReviewAt)}
                    </span>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                    type="button"
                    className="button button-ghost button-small"
                    disabled={isBusy}
                    onClick={() => onSkip(item.id)}
                    title="Skip for 1 day"
                >
                    <SkipForward aria-hidden="true" />
                    Skip
                </button>
                <button
                    type="button"
                    className="button button-ghost button-small"
                    disabled={isBusy}
                    onClick={() => onPause(item.id)}
                    title="Pause problem tracking"
                >
                    <Pause aria-hidden="true" />
                    Pause
                </button>
                <Link
                    to={`/problem/${item.id}`}
                    className="button button-accent button-small"
                >
                    Review
                    <ChevronRight aria-hidden="true" />
                </Link>
            </div>
        </li>
    );
}

function PatternGroupList({
    groups,
    busyId,
    onSkip,
    onPause,
}: {
    groups: PatternGroup<DueQueueItem>[];
    busyId: string | null;
    onSkip: (id: string) => void;
    onPause: (id: string) => void;
}) {
    return (
        <div className="grid gap-3">
            {groups.map((group, index) => (
                <div key={group.pattern} className="pattern-group">
                    <div className="pattern-group-header">
                        <span className="badge" data-tone="accent">
                            Group {index + 1}
                        </span>
                        <span className="text-xs text-muted tabular-nums">
                            {group.items.length}{" "}
                            {group.items.length === 1 ? "review" : "reviews"}
                        </span>
                    </div>
                    <ul className="divide-y divide-line">
                        {group.items.map((item) => (
                            <DueQueueRow
                                key={item.id}
                                item={item}
                                busyId={busyId}
                                onSkip={onSkip}
                                onPause={onPause}
                            />
                        ))}
                    </ul>
                </div>
            ))}
        </div>
    );
}

function DueQueueSection() {
    const { user } = useAuth();
    const timeZone = user?.timezone || "UTC";
    const [day, setDay] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone }));
    useEffect(() => {
        const updateDay = () => setDay(new Date().toLocaleDateString("en-CA", { timeZone }));
        updateDay();
        const timer = window.setInterval(updateDay, 30_000);
        window.addEventListener("focus", updateDay);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", updateDay);
        };
    }, [timeZone]);

    const queryClient = useQueryClient();
    const [selectedPattern, setSelectedPattern] = useState<string | null>(null);
    const [catchUpOpen, setCatchUpOpen] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [actionFeedback, setActionFeedback] = useState<string | null>(null);

    const { data: queue, isLoading, isError } = useQuery({
        queryKey: ["dashboard-queue", user?.id, timeZone, day, selectedPattern],
        enabled: Boolean(user),
        queryFn: async ({ signal }) => {
            const { data } = await api.get<DashboardQueueResponse>(
                "/problems/dashboard-queue",
                { params: { limit: 3, pattern: selectedPattern || undefined }, signal },
            );
            return data;
        },
    });

    const invalidateAll = () => {
        queryClient.invalidateQueries({ queryKey: ["dashboard-queue"] });
        queryClient.invalidateQueries({ queryKey: ["problems"] });
        queryClient.invalidateQueries({ queryKey: ["analytics"] });
    };

    const skipMutation = useMutation({
        mutationFn: async (id: string) => {
            setBusyId(id);
            setActionFeedback(null);
            await api.post(`/problems/${id}/review`, { result: "skipped" });
        },
        onSuccess: () => {
            setActionFeedback("Postponed to tomorrow.");
            invalidateAll();
        },
        onSettled: () => setBusyId(null),
    });

    const pauseMutation = useMutation({
        mutationFn: async (id: string) => {
            setBusyId(id);
            setActionFeedback(null);
            await api.patch(`/problems/${id}/status`, { status: "paused" });
        },
        onSuccess: () => {
            setActionFeedback("Problem paused out of due queue.");
            invalidateAll();
        },
        onSettled: () => setBusyId(null),
    });

    const totalDue = queue?.totalDueCount ?? 0;
    const visibleGroups = queue?.visibleGroups ?? [];
    const catchUpGroups = queue?.catchUpGroups ?? [];
    const catchUpCount = queue?.catchUpItems.length ?? 0;
    const patternCounts = queue?.patternCounts ?? [];

    return (
        <section className="panel focus-queue" aria-labelledby="due-queue-heading">
            <header className="panel-header flex-wrap">
                <span className="section-icon">
                    <Layers aria-hidden="true" />
                </span>
                <div>
                    <h2 id="due-queue-heading" className="panel-heading">
                        Today’s Focus Queue
                    </h2>
                    <p className="text-xs text-muted">
                        Up to three reviews a day. Catch-up is optional.
                    </p>
                </div>
                <Link
                    to="/queue"
                    className="panel-action button button-ghost button-small"
                >
                    Full Queue
                    <ChevronRight aria-hidden="true" />
                </Link>
            </header>

            <div className="p-4 grid gap-4">
                {(patternCounts.length > 0 || selectedPattern) && (
                    <details className="pattern-filters">
                        <summary>Filter by pattern{selectedPattern && " · Active"}</summary>
                        <div
                            className="pattern-chip-bar"
                            role="group"
                            aria-label="Filter due queue by pattern"
                        >
                            <button
                                type="button"
                                className="pattern-chip"
                                aria-pressed={selectedPattern === null}
                                onClick={() => setSelectedPattern(null)}
                            >
                                All ({totalDue})
                            </button>
                            {patternCounts.map(({ pattern, count }) => (
                                <button
                                    key={pattern}
                                    type="button"
                                    className="pattern-chip"
                                    aria-pressed={selectedPattern === pattern}
                                    onClick={() =>
                                        setSelectedPattern(
                                            selectedPattern === pattern
                                                ? null
                                                : pattern,
                                        )
                                    }
                                >
                                    {pattern} ({count})
                                </button>
                            ))}
                        </div>
                    </details>
                )}

                {isLoading ? (
                    <div className="grid gap-2.5" aria-busy="true">
                        <div className="skeleton h-20" />
                        <div className="skeleton h-20" />
                    </div>
                ) : isError ? (
                    <Feedback tone="error">Could not load today’s reviews. Refresh to try again.</Feedback>
                ) : visibleGroups.length === 0 ? (
                    <div className="empty-state">
                        <CalendarCheck aria-hidden="true" />
                        <p className="font-semibold text-ink">
                            {selectedPattern
                                ? `No ${selectedPattern} reviews left in today’s focus queue.`
                                : (queue?.focusCount ?? 0) > 0
                                  ? "Today’s focus queue is clear!"
                                  : "No focus reviews for today."}
                        </p>
                        <p>
                            {selectedPattern ? (
                                <button
                                    type="button"
                                    className="button button-secondary button-small"
                                    onClick={() => setSelectedPattern(null)}
                                >
                                    Show all patterns
                                </button>
                            ) : (
                                "Your next focus queue starts tomorrow."
                            )}
                        </p>
                    </div>
                ) : (
                    <PatternGroupList
                        groups={visibleGroups}
                        busyId={busyId}
                        onSkip={(id) => skipMutation.mutate(id)}
                        onPause={(id) => pauseMutation.mutate(id)}
                    />
                )}

                {catchUpCount > 0 && (
                    <div className="catchup-drawer">
                        <button
                            type="button"
                            className="catchup-toggle"
                            aria-expanded={catchUpOpen}
                            aria-controls="catchup-drawer-panel"
                            onClick={() => setCatchUpOpen((open) => !open)}
                        >
                            <span className="flex items-center gap-2 font-extrabold text-sm text-ink">
                                {catchUpOpen ? (
                                    <ChevronDown
                                        className="size-4"
                                        aria-hidden="true"
                                    />
                                ) : (
                                    <ChevronRight
                                        className="size-4"
                                        aria-hidden="true"
                                    />
                                )}
                                Catch-up
                                <span className="badge" data-tone="medium">
                                    {catchUpCount}
                                </span>
                            </span>
                            <span className="text-xs text-muted">
                                {catchUpOpen
                                    ? "Collapse extra due items"
                                    : `Expand ${catchUpCount} remaining due ${catchUpCount === 1 ? "review" : "reviews"}`}
                            </span>
                        </button>
                        {catchUpOpen && (
                            <div
                                id="catchup-drawer-panel"
                                className="catchup-body"
                            >
                                <PatternGroupList
                                    groups={catchUpGroups}
                                    busyId={busyId}
                                    onSkip={(id) => skipMutation.mutate(id)}
                                    onPause={(id) => pauseMutation.mutate(id)}
                                />
                            </div>
                        )}
                    </div>
                )}

                {actionFeedback && (
                    <Feedback
                        tone="success"
                        onDismiss={() => setActionFeedback(null)}
                    >
                        {actionFeedback}
                    </Feedback>
                )}
            </div>
        </section>
    );
}

export function Dashboard() {
    const queryClient = useQueryClient();
    const [syncFeedback, setSyncFeedback] = useState<{
        tone: "success" | "error";
        message: string;
    } | null>(null);

    const { data: analytics, isLoading, error } = useAnalytics();

    const syncMutation = useMutation({
        mutationFn: async () => {
            setSyncFeedback(null);
            const res = await api.post("/sync");
            return res.data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ["analytics"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard-queue"] });
            queryClient.invalidateQueries({ queryKey: ["problems"] });
            queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
            setSyncFeedback({
                tone: "success",
                message: `Sync successful. Imported ${data.newProblemsCount} new ${data.newProblemsCount === 1 ? "problem" : "problems"}.`,
            });
        },
        onError: (err: any) => {
            setSyncFeedback({
                tone: "error",
                message:
                    err.response?.data?.message ||
                    "Sync failed. Check username configuration.",
            });
        },
    });

    const title = "Dashboard";
    const description =
        "Focus on today’s pattern-batched reviews and stay steady with your weekly budget.";

    if (isLoading) {
        return (
            <div className="page-stack" aria-busy="true">
                <PageHeader title={title} description={description} />
                <RevisionEmailControl />
                <div className="skeleton h-28" />
                <div className="skeleton h-52" />
                <div className="dashboard-grid">
                    <div className="skeleton h-88" />
                    <div className="skeleton h-88" />
                </div>
            </div>
        );
    }

    if (error || !analytics) {
        return (
            <div className="page-stack">
                <PageHeader title={title} description={description} />
                <RevisionEmailControl />
                <Feedback tone="error">
                    Could not load the dashboard. Refresh the page or sign in
                    again.
                </Feedback>
            </div>
        );
    }

    const {
        summary,
        difficulty,
        lastSync,
        solvedPerWeek,
        latestProblems,
        weeklyGoal,
    } = analytics;
    const total = difficulty.easy + difficulty.medium + difficulty.hard;

    return (
        <div className="page-stack">
            <div className="dashboard-hero">
                <PageHeader
                    title={title}
                    description={description}
                    actions={
                        <div className="dashboard-actions">
                            <div
                                className="streak"
                                title="Built-in rest days each week keep your streak intact while you stay on pace"
                            >
                                <Flame aria-hidden="true" />
                                <div>
                                    <span className="streak-value tabular-nums">
                                        {summary.streak}{" "}
                                        {summary.streak === 1 ? "day" : "days"}{" "}
                                        streak
                                    </span>
                                    {summary.maxStreak > 0 && (
                                        <span className="streak-best">
                                            Best {summary.maxStreak}d
                                        </span>
                                    )}
                                </div>
                            </div>
                            {lastSync && (
                                <div className="sync-status">
                                    <span className="sync-label">
                                        Last synced
                                    </span>
                                    <span
                                        className="sync-value"
                                        data-failed={!lastSync.success}
                                    >
                                        {lastSync.success
                                            ? `${new Date(lastSync.syncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · ${lastSync.newProblemsCount} new`
                                            : "Sync failed"}
                                    </span>
                                </div>
                            )}
                            <button
                                type="button"
                                className="button button-primary"
                                onClick={() => syncMutation.mutate()}
                                disabled={syncMutation.isPending}
                            >
                                <RefreshCw
                                    aria-hidden="true"
                                    className={
                                        syncMutation.isPending
                                            ? "animate-spin"
                                            : ""
                                    }
                                />
                                {syncMutation.isPending
                                    ? "Syncing…"
                                    : "Sync Now"}
                            </button>
                        </div>
                    }
                />
                <img
                    className="dashboard-art"
                    src="/study-buddy.jpg"
                    width="960"
                    height="720"
                    alt=""
                />
            </div>

            <WeeklyBudgetCard weeklyGoal={weeklyGoal} />

            <DueQueueSection />

            <RevisionEmailControl />

            <div className="dashboard-grid">
                <Leaderboard />

                <section
                    className="panel recent-card"
                    aria-labelledby="recent-heading"
                >
                    <header className="panel-header">
                        <span className="section-icon">
                            <History aria-hidden="true" />
                        </span>
                        <h2 id="recent-heading" className="panel-heading">
                            Recently Solved &amp; Synced
                        </h2>
                    </header>
                    {latestProblems.length === 0 ? (
                        <div className="empty-state">
                            <History aria-hidden="true" />
                            <p>No problems tracked yet.</p>
                            <p>
                                <Link
                                    to="/settings"
                                    className="text-accent-bright underline underline-offset-3"
                                >
                                    Link your LeetCode account
                                </Link>{" "}
                                and run a sync to get started.
                            </p>
                        </div>
                    ) : (
                        <ul className="activity-list">
                            {latestProblems.map((problem) => (
                                <li key={problem.id}>
                                    <Link
                                        to={`/problem/${problem.id}`}
                                        className="activity-row"
                                    >
                                        <div className="grid min-w-0 gap-0.5">
                                            <span
                                                className="truncate text-sm font-semibold"
                                                title={problem.title}
                                            >
                                                {problem.title}
                                            </span>
                                            <div className="flex items-center gap-2 text-xs text-muted">
                                                <time
                                                    dateTime={problem.solvedAt}
                                                >
                                                    {reviewDate(
                                                        problem.solvedAt,
                                                    )}
                                                </time>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-2">
                                            <DifficultyBadge
                                                difficulty={problem.difficulty}
                                            />
                                            <ChevronRight
                                                className="activity-arrow size-4"
                                                aria-hidden="true"
                                            />
                                        </div>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            <div className="dashboard-grid dashboard-charts">
                <section
                    className="panel"
                    aria-labelledby="consistency-heading"
                >
                    <header className="panel-header">
                        <span className="section-icon">
                            <Activity aria-hidden="true" />
                        </span>
                        <h2 id="consistency-heading" className="panel-heading">
                            Solve Consistency
                        </h2>
                        <span className="panel-action text-xs text-muted">
                            Last 6 weeks
                        </span>
                    </header>
                    <div className="chart-body h-64">
                        {total === 0 ? (
                            <div className="empty-state">
                                <Activity aria-hidden="true" />
                                <p>No submissions tracked yet.</p>
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={solvedPerWeek}
                                    margin={{
                                        top: 4,
                                        right: 6,
                                        left: 0,
                                        bottom: 0,
                                    }}
                                >
                                    <CartesianGrid
                                        vertical={false}
                                        stroke="var(--color-line)"
                                        strokeDasharray="3 4"
                                    />
                                    <XAxis
                                        dataKey="weekStart"
                                        stroke="var(--color-muted)"
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <YAxis
                                        width={28}
                                        stroke="var(--color-muted)"
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                        allowDecimals={false}
                                    />
                                    <Tooltip
                                        content={({ active, payload }) =>
                                            active && payload?.length ? (
                                                <div className="chart-tooltip">
                                                    <p className="text-muted">
                                                        {
                                                            payload[0].payload
                                                                .weekRange
                                                        }
                                                    </p>
                                                    <p className="font-semibold">
                                                        {payload[0].value}{" "}
                                                        solved
                                                    </p>
                                                </div>
                                            ) : null
                                        }
                                        cursor={{ fill: "var(--accent-soft)" }}
                                    />
                                    <Bar
                                        name="Problems solved"
                                        dataKey="count"
                                        radius={[4, 4, 0, 0]}
                                        maxBarSize={52}
                                        isAnimationActive={false}
                                    >
                                        {solvedPerWeek.map(
                                            ({ weekStart }, index) => (
                                                <Cell
                                                    key={weekStart}
                                                    fill="var(--color-chart-accent)"
                                                    fillOpacity={
                                                        index ===
                                                        solvedPerWeek.length - 1
                                                            ? 1
                                                            : 0.53
                                                    }
                                                />
                                            ),
                                        )}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </section>

                <section
                    className="panel flex flex-col"
                    aria-labelledby="difficulty-heading"
                >
                    <header className="panel-header">
                        <span className="section-icon">
                            <Layers3 aria-hidden="true" />
                        </span>
                        <h2 id="difficulty-heading" className="panel-heading">
                            Difficulty Allocation
                        </h2>
                    </header>
                    <div className="chart-body grow">
                        {total === 0 ? (
                            <div className="empty-state">
                                <Layers3 aria-hidden="true" />
                                <p>
                                    Sync your account to see your difficulty
                                    breakdown.
                                </p>
                            </div>
                        ) : (
                            <ul className="grid gap-4">
                                {difficulties.map((level) => {
                                    const count = difficulty[level];
                                    const percent = Math.round(
                                        (count / total) * 100,
                                    );
                                    return (
                                        <li key={level} className="grid gap-2">
                                            <div className="flex justify-between gap-2 text-xs">
                                                <span
                                                    className="font-semibold capitalize"
                                                    style={{
                                                        color: `var(--color-${level})`,
                                                    }}
                                                >
                                                    {level}
                                                </span>
                                                <span className="tabular-nums text-muted">
                                                    <strong className="font-semibold text-ink">
                                                        {count}
                                                    </strong>{" "}
                                                    · {percent}%
                                                </span>
                                            </div>
                                            <div
                                                className="progress-track"
                                                aria-hidden="true"
                                            >
                                                <div
                                                    className="progress-fill"
                                                    style={{
                                                        width: `${percent}%`,
                                                        backgroundColor: `var(--color-chart-${level})`,
                                                    }}
                                                />
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                    <footer className="flex justify-between gap-2 border-t border-line px-4 py-3 text-xs text-muted">
                        <span>Total synced</span>
                        <span className="font-semibold tabular-nums text-ink">
                            {total} solved problems
                        </span>
                    </footer>
                </section>
            </div>

            {syncFeedback && (
                <Feedback
                    tone={syncFeedback.tone}
                    onDismiss={() => setSyncFeedback(null)}
                >
                    {syncFeedback.message}
                </Feedback>
            )}
        </div>
    );
}
