import { DailyGoal } from "../components/DailyGoal.js";
import { SyncDialog } from '../components/SyncDialog.js';
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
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
    Pause,
    Play,
    RefreshCw,
    SkipForward,
} from "lucide-react";
import api from "../services/api.js";
import { Leaderboard } from "../components/Leaderboard.js";
import { DifficultyBadge, Feedback, PageHeader } from "../components/ui.js";
import { useAuth } from "../context/AuthContext.js";
import { useAnalytics } from "../services/useAnalytics.js";

const reviewDate = (date: string) =>
    new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" });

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
                          ? "Resume emails"
                          : "Pause emails"}
                </button>
            </div>
            {preferences.isError && (
                <Feedback tone="error">{preferences.error.message}</Feedback>
            )}
        </section>
    );
}

function overdueLabel(value: string) {
    const due = new Date(value);
    const today = new Date();
    const dayNumber = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
    const days = dayNumber(today) - dayNumber(due);
    if (!Number.isFinite(days)) return "Overdue";
    if (days <= 0) return "Overdue · today";
    return days < 30 ? `Overdue · ${days}d ago` : `Overdue · ${Math.floor(days / 30)}mo ago`;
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
                        className="text-sm font-extrabold text-ink hover:text-accent-bright due-title"
                    >
                        {item.problem.title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                        <DifficultyBadge difficulty={item.problem.difficulty} />
                    <span
                        className="badge"
                        data-tone={isOverdue ? "overdue" : "accent"}
                    >
                        {isOverdue && <AlertTriangle aria-hidden="true" />}
                        {isOverdue ? overdueLabel(item.nextReviewAt) : "Due today"}
                    </span>
                    </div>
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
            <div className="due-actions flex flex-wrap items-center gap-1.5 shrink-0">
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
                    className="button button-primary button-small"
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
    const visibleItems = queue?.visibleItems ?? [];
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
                ) : visibleItems.length === 0 ? (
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
                    <ul className="pattern-group divide-y divide-line">
                        {visibleItems.map((item) => (
                            <DueQueueRow
                                key={item.id}
                                item={item}
                                busyId={busyId}
                                onSkip={(id) => skipMutation.mutate(id)}
                                onPause={(id) => pauseMutation.mutate(id)}
                            />
                        ))}
                    </ul>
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

    const [syncOpen, setSyncOpen] = useState(false);
    const handleImported = (count: number) => {
        setSyncOpen(false);
        for (const key of ["analytics", "dashboard-queue", "problems", "leaderboard", "syncHistory"]) {
            queryClient.invalidateQueries({ queryKey: [key] });
        }
        setSyncFeedback({
            tone: "success",
            message: `Imported ${count} new ${count === 1 ? "problem" : "problems"}.`,
        });
    };

    const title = "Dashboard";
    const description =
        "Start with up to three reviews. Your focus queue refreshes tomorrow.";

    if (isLoading) {
        return (
            <div className="page-stack dashboard-page" aria-busy="true">
                <PageHeader title={title} description={description} />
                <div className="skeleton h-52" />
                <RevisionEmailControl />
                <div className="dashboard-grid">
                    <div className="skeleton h-88" />
                    <div className="skeleton h-88" />
                </div>
            </div>
        );
    }

    if (error || !analytics) {
        return (
            <div className="page-stack dashboard-page">
                <PageHeader title={title} description={description} />
                <RevisionEmailControl />
                <Feedback tone="error">
                    Could not load the dashboard. Refresh the page or sign in
                    again.
                </Feedback>
            </div>
        );
    }

    const { summary, lastSync, latestProblems } = analytics;

    return (
        <div className="page-stack dashboard-page">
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
                                className="button button-secondary sync-utility"
                                onClick={() => { setSyncFeedback(null); setSyncOpen(true); }}

                            >
                                <RefreshCw
                                    aria-hidden="true"
                                />
                                Sync Now
                            </button>
                        </div>
                    }
                />
                {syncOpen && <SyncDialog onClose={() => setSyncOpen(false)} onImported={handleImported} />}
                <img
                    className="dashboard-art"
                    src="/study-buddy.png"
                    width="1448"
                    height="1086"
                    alt=""
                />
            </div>

            <DailyGoal weeklyGoal={analytics.weeklyGoal} unavailable={false} />
            <DueQueueSection />
            <p className="dashboard-quote">Show up for one problem, even on the days your brain feels slow. The habit matters more than the score.</p>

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
