import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
    ArrowLeft,
    Award,
    ExternalLink,
    Check,
    Save,
    History,
    Clock,
    FileText,
} from "lucide-react";
import api from "../services/api.js";
import { DifficultyBadge, Feedback } from "../components/ui.js";

const stages = ["3 days", "10 days", "28 days", "60 days"] as const;

type Outcome = "easy" | "effort" | "forgot" | "skipped";

const outcomeLabels: Record<
    Outcome,
    { label: string; tone: "easy" | "accent" | "hard" | undefined }
> = {
    easy: { label: "Easy", tone: "easy" },
    effort: { label: "Effortful", tone: "accent" },
    forgot: { label: "Forgotten", tone: "hard" },
    skipped: { label: "Skip", tone: undefined },
};

export const ProblemDetail: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const [trigger, setTrigger] = useState("");
    const [invariant, setInvariant] = useState("");
    const [edgeCase, setEdgeCase] = useState("");
    const [isSavingNotes, setIsSavingNotes] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [feedback, setFeedback] = useState<{
        tone: "success" | "error";
        message: string;
    } | null>(null);

    const {
        data: problemData,
        isLoading,
        error,
    } = useQuery({
        queryKey: ["problem", id],
        queryFn: async () => {
            const res = await api.get(`/problems/${id}`);
            return res.data;
        },
    });

    const structuredNotes = problemData?.problem?.structuredNotes;
    const legacyNoteText = problemData?.problem?.history?.[0]?.notes || "";

    useEffect(() => {
        if (!problemData?.problem) return;
        if (structuredNotes) {
            setTrigger(structuredNotes.trigger || "");
            setInvariant(structuredNotes.invariant || "");
            setEdgeCase(structuredNotes.edgeCase || "");
        } else {
            setTrigger("");
            setInvariant(legacyNoteText);
            setEdgeCase("");
        }
    }, [problemData, structuredNotes, legacyNoteText]);

    const reviewMutation = useMutation({
        mutationFn: async (result: Outcome) => {
            setFeedback(null);
            const res = await api.post(`/problems/${id}/review`, {
                result,
                trigger,
                invariant,
                edgeCase,
            });
            return res.data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ["problem", id] });
            queryClient.invalidateQueries({ queryKey: ["dashboard-queue"] });
            queryClient.invalidateQueries({ queryKey: ["problems"] });
            queryClient.invalidateQueries({ queryKey: ["analytics"] });
            setFeedback({
                tone: "success",
                message: data.mastered
                    ? "Day 60 complete — problem marked as Mastered and graduated from your active queue!"
                    : `Review logged. Next revision is ${new Date(data.solvedProblem.nextReviewAt).toLocaleDateString()}.`,
            });
        },
        onError: (err: any) => {
            setFeedback({
                tone: "error",
                message: err.response?.data?.message || "Failed to log review.",
            });
        },
    });

    const saveNotesMutation = useMutation({
        mutationFn: async () => {
            setFeedback(null);
            setIsSavingNotes(true);
            setSaveSuccess(false);
            const res = await api.patch(`/problems/${id}/notes`, {
                trigger,
                invariant,
                edgeCase,
            });
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["problem", id] });
            setSaveSuccess(true);
            setTimeout(() => setSaveSuccess(false), 2000);
        },
        onError: (err: any) => {
            setFeedback({
                tone: "error",
                message: err.response?.data?.message || "Failed to save notes.",
            });
        },
        onSettled: () => {
            setIsSavingNotes(false);
        },
    });

    if (isLoading) {
        return (
            <div
                className="page-stack"
                aria-busy="true"
                aria-label="Loading problem"
            >
                <div className="skeleton h-6 w-24" />
                <div className="skeleton h-31" />
                <div className="skeleton h-48" />
            </div>
        );
    }

    if (error || !problemData?.problem) {
        return (
            <div className="panel empty-state">
                <p role="alert">Problem tracking record not found.</p>
                <Link
                    to="/queue"
                    className="button button-secondary button-small"
                >
                    Back to Queue
                </Link>
            </div>
        );
    }

    const { problem } = problemData;
    const pData = problem.problem;
    const history: { id: string; result: Outcome; reviewedAt: string }[] =
        problem.history || [];
    const currentStage = Math.min(
        stages.length - 1,
        Math.max(0, problem.currentReviewStage ?? 0),
    );
    const isMastered = problem.status === "completed";
    const progress = isMastered
        ? 100
        : Math.min(100, (currentStage / (stages.length - 1)) * 100);

    const outcomeButtons: Array<{
        key: Outcome;
        label: string;
        summary: string;
        tone?: "easy" | "accent" | "hard";
    }> = [
        {
            key: "easy",
            label: "Easy",
            summary:
                currentStage >= stages.length - 1
                    ? "Mark Mastered"
                    : `Advance to ${stages[currentStage + 1]}`,
            tone: "easy",
        },
        {
            key: "effort",
            label: "Effortful",
            summary: `Repeat ${stages[currentStage]}`,
            tone: "accent",
        },
        {
            key: "forgot",
            label: "Forgotten",
            summary:
                currentStage > 0
                    ? `Step down to ${stages[currentStage - 1]}`
                    : `Repeat ${stages[0]}`,
            tone: "hard",
        },
        {
            key: "skipped",
            label: "Skip For Now",
            summary: "Postpone 1 day",
        },
    ];

    return (
        <div className="page-stack">
            <div>
                <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="button button-ghost button-small"
                >
                    <ArrowLeft aria-hidden="true" /> Back
                </button>
            </div>

            <header className="panel flex flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-5">
                <div className="grid min-w-0 gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-muted">
                            #{pData.leetcodeProblemId}
                        </span>
                        <DifficultyBadge difficulty={pData.difficulty} />
                        {problem.primaryPattern && (
                            <span className="badge" data-tone="accent">
                                {problem.primaryPattern}
                            </span>
                        )}
                        {isMastered && (
                            <span className="badge" data-tone="easy">
                                <Award aria-hidden="true" /> Mastered
                            </span>
                        )}
                        {problem.status === "paused" && (
                            <span className="badge">Tracking paused</span>
                        )}
                    </div>
                    <h1 className="page-heading break-words">{pData.title}</h1>
                    <div className="flex flex-wrap gap-1">
                        {pData.topics
                            .split(",")
                            .map((topic: string) => topic.trim())
                            .filter(Boolean)
                            .map((topic: string) => (
                                <span key={topic} className="badge">
                                    {topic}
                                </span>
                            ))}
                    </div>
                </div>
                <a
                    href={pData.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="button button-secondary"
                >
                    Open LeetCode <ExternalLink aria-hidden="true" />
                </a>
            </header>

            <section className="panel" aria-labelledby="milestone-heading">
                <header className="panel-header">
                    <h2 id="milestone-heading" className="panel-heading">
                        4-Step Spaced Repetition Milestone
                    </h2>
                    {isMastered && (
                        <span className="panel-action badge" data-tone="easy">
                            Graduated
                        </span>
                    )}
                </header>
                <div className="p-4">
                    <div className="progress-track" aria-hidden="true">
                        <div
                            className="progress-fill"
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                    <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {stages.map((interval, index) => {
                            const step = index + 1;
                            const isComplete =
                                isMastered || index < currentStage;
                            const isCurrent =
                                !isMastered && index === currentStage;
                            return (
                                <li
                                    key={interval}
                                    className="flex flex-col items-center gap-1 text-center"
                                    aria-current={
                                        isCurrent ? "step" : undefined
                                    }
                                >
                                    <span
                                        className={`avatar ${isCurrent ? "ring-2 ring-accent" : ""}`}
                                        aria-hidden="true"
                                    >
                                        {isComplete ? (
                                            <Check className="size-4" />
                                        ) : (
                                            step
                                        )}
                                    </span>
                                    <strong className="text-xs font-semibold">
                                        Step {step}
                                    </strong>
                                    <span className="text-[11px] text-muted">
                                        {interval}
                                        {isComplete ? " · Done" : ""}
                                    </span>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </section>

            <div className="grid gap-4 min-[1120px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <section
                    className="panel self-start"
                    aria-labelledby="notes-heading"
                >
                    <header className="panel-header flex-wrap">
                        <span className="section-icon">
                            <FileText aria-hidden="true" />
                        </span>
                        <div>
                            <h2 id="notes-heading" className="panel-heading">
                                My Notes
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={() => saveNotesMutation.mutate()}
                            disabled={isSavingNotes}
                            className="panel-action button button-secondary button-small"
                        >
                            <Save aria-hidden="true" />{" "}
                            {isSavingNotes
                                ? "Saving…"
                                : saveSuccess
                                  ? "Saved"
                                  : "Save Notes"}
                        </button>
                    </header>
                    <div className="p-4 grid gap-4">
                        <div className="structured-note-block">
                            <label
                                htmlFor="note-trigger"
                                className="field-label"
                            >
                                1. Trigger
                            </label>
                            <textarea
                                id="note-trigger"
                                value={trigger}
                                onChange={(e) => setTrigger(e.target.value)}
                                placeholder="e.g. 'longest contiguous substring with at most K distinct chars -> Sliding Window'."
                                className="field min-h-24 resize-y leading-relaxed"
                            />
                        </div>
                        <div className="structured-note-block">
                            <label
                                htmlFor="note-invariant"
                                className="field-label"
                            >
                                2. Invariant
                            </label>
                            <textarea
                                id="note-invariant"
                                value={invariant}
                                onChange={(e) => setInvariant(e.target.value)}
                                placeholder="e.g. 'Window [l..r] always remains valid before updating maxLen'."
                                className="field min-h-28 resize-y leading-relaxed"
                            />
                        </div>
                        <div className="structured-note-block">
                            <label
                                htmlFor="note-edge-case"
                                className="field-label"
                            >
                                3. Edge cases
                            </label>
                            <textarea
                                id="note-edge-case"
                                value={edgeCase}
                                onChange={(e) => setEdgeCase(e.target.value)}
                                placeholder="e.g. 'empty or single element, negatives and zeros, empty strings, etc'."
                                className="field min-h-24 resize-y leading-relaxed"
                            />
                        </div>
                        <span role="status" className="sr-only">
                            {saveSuccess ? "Notes saved." : ""}
                        </span>
                    </div>
                </section>

                <div className="grid gap-4">
                    <section className="panel" aria-labelledby="log-heading">
                        <header className="panel-header">
                            <h2 id="log-heading" className="panel-heading">
                                Log Revision Result
                            </h2>
                        </header>
                        <div className="grid gap-2 p-4">
                            <p className="mb-1 text-xs text-muted">
                                How did the revision go?
                            </p>
                            {outcomeButtons.map((item) => (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() =>
                                        reviewMutation.mutate(item.key)
                                    }
                                    disabled={reviewMutation.isPending}
                                    className="button button-secondary button-small flex-wrap justify-between gap-1 p-1.5 text-left"
                                >
                                    <span>{item.label}</span>
                                    <span
                                        className="badge"
                                        data-tone={item.tone}
                                    >
                                        {item.summary}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <dl className="grid gap-1 border-t border-line p-4 text-xs text-muted">
                            <div className="flex justify-between gap-2">
                                <dt>Last reviewed</dt>
                                <dd className="font-semibold text-ink">
                                    {problem.lastReviewedAt
                                        ? new Date(
                                              problem.lastReviewedAt,
                                          ).toLocaleDateString()
                                        : "Never"}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt>
                                    {isMastered ? "Status" : "Next scheduled"}
                                </dt>
                                <dd className="flex items-center gap-1 font-semibold text-accent-bright">
                                    {isMastered ? (
                                        "Mastered"
                                    ) : (
                                        <>
                                            <Clock
                                                className="size-3"
                                                aria-hidden="true"
                                            />
                                            {new Date(
                                                problem.nextReviewAt,
                                            ).toLocaleDateString()}
                                        </>
                                    )}
                                </dd>
                            </div>
                        </dl>
                    </section>

                    <section
                        className="panel"
                        aria-labelledby="history-heading"
                    >
                        <header className="panel-header">
                            <span className="section-icon">
                                <History aria-hidden="true" />
                            </span>
                            <h2 id="history-heading" className="panel-heading">
                                Revision History
                            </h2>
                        </header>
                        {history.length === 0 ? (
                            <div className="empty-state">
                                <p>No reviews logged yet.</p>
                            </div>
                        ) : (
                            <ul className="max-h-72 divide-y divide-line overflow-auto px-4">
                                {history.map(({ id, result, reviewedAt }) => (
                                    <li
                                        key={id}
                                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                                    >
                                        <span
                                            className="badge"
                                            data-tone={
                                                outcomeLabels[result]?.tone
                                            }
                                        >
                                            {result === "skipped"
                                                ? "Review postponed"
                                                : outcomeLabels[result]?.label}
                                        </span>
                                        <time
                                            className="text-xs text-muted"
                                            dateTime={reviewedAt}
                                        >
                                            {new Date(
                                                reviewedAt,
                                            ).toLocaleDateString()}
                                        </time>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </div>
            {feedback && (
                <Feedback
                    tone={feedback.tone}
                    onDismiss={() => setFeedback(null)}
                >
                    {feedback.message}
                </Feedback>
            )}
        </div>
    );
};
