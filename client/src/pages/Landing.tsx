import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowRight,
    Award,
    BookOpen,
    Briefcase,
    CalendarCheck,
    CheckCircle2,
    FlaskConical,
    GraduationCap,
    Layers,
    Palmtree,
} from "lucide-react";
import { Brand } from "../components/Brand.js";

const INTERVAL_STEPS = [
    {
        step: "Step 1",
        days: "Day 3",
        label: "First Recall",
        note: "Solidify core pattern",
    },
    {
        step: "Step 2",
        days: "Day 10",
        label: "Mid Spacing",
        note: "Confirm trigger cues",
    },
    {
        step: "Step 3",
        days: "Day 28",
        label: "Deep Retention",
        note: "Recall without hints",
    },
    {
        step: "Step 4",
        days: "Day 60",
        label: "Mastery Check",
        note: "Easy -> Mastered",
    },
] as const;

const RESEARCH_PILLARS = [
    {
        icon: FlaskConical,
        tone: "mint",
        title: "4-Step Spacing (3 -> 10 -> 28 -> 60)",
        description:
            "Calibrated intervals catch memories right before decay. Forgotten problems step back one stage instead of wiping all progress.",
    },
    {
        icon: Layers,
        tone: "butter",
        title: "Pattern-Batched Due Queue",
        description:
            "Surfaces 2-3 pattern-paired reviews first and folds extras into a Catch-up drawer so context switching and backlog overwhelm stay low.",
    },
    {
        icon: BookOpen,
        tone: "peach",
        title: "3-Field Active Recall Notes",
        description:
            "Capture the Trigger, Invariant, and Edge case / bug for every problem so you revise problem recognition instead of memorizing code.",
    },
] as const;

const GOAL_MODES = [
    {
        icon: GraduationCap,
        badge: "Student · Push",
        title: "15 new + 15 reviews / week",
        detail: "1 built-in rest day per week for intense interview prep sprints.",
        tone: "accent",
    },
    {
        icon: Briefcase,
        badge: "Working Pro · Balanced",
        title: "10 new + 10 reviews / week",
        detail: "Default pace: ~2 new + 2 reviews across 5 active days with 2 built-in rest days.",
        tone: "easy",
    },
    {
        icon: CalendarCheck,
        badge: "Light · Steady",
        title: "5 new + 5 reviews / week",
        detail: "Sustainable weekly budget with 2 rest days when schedules get busy.",
        tone: "medium",
    },
    {
        icon: Palmtree,
        badge: "Vacation Mode",
        title: "Pause reminders anytime",
        detail: "Step away cleanly without losing notes, interval history, or momentum.",
        tone: "neutral",
    },
] as const;

function useScrollReveal<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [visible, setVisible] = useState(() => {
        if (typeof window === "undefined") return true;
        return (
            window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ??
            false
        );
    });

    useEffect(() => {
        if (visible) return;
        const node = ref.current;
        if (!node || typeof IntersectionObserver === "undefined") {
            setVisible(true);
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    setVisible(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.14, rootMargin: "0px 0px -32px 0px" },
        );

        observer.observe(node);
        return () => observer.disconnect();
    }, [visible]);

    return { ref, visible };
}

export function Landing() {
    const researchReveal = useScrollReveal<HTMLElement>();
    const goalsReveal = useScrollReveal<HTMLElement>();
    const ctaReveal = useScrollReveal<HTMLElement>();

    return (
        <div className="landing-page">
            <header className="landing-nav">
                <div className="landing-container landing-nav-inner">
                    <Brand />
                    <nav
                        className="landing-nav-links"
                        aria-label="Landing sections"
                    >
                        <a href="#flow-preview">Revision flow</a>
                        <a href="#research">Research</a>
                        <a href="#goals">Weekly goals</a>
                    </nav>
                    <div className="landing-nav-actions">
                        <Link
                            to="/login"
                            className="button button-ghost button-small"
                        >
                            Log in
                        </Link>
                        <Link
                            to="/signup"
                            className="button button-primary button-small"
                        >
                            Sign up
                            <ArrowRight aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            </header>

            <main>
                <section className="landing-hero">
                    <div className="landing-container landing-hero-grid">
                        <div className="landing-hero-copy">
                            <h1
                                className="landing-title landing-rise"
                                style={
                                    { "--stagger": 1 } as React.CSSProperties
                                }
                            >
                                The most efficient and effective revision
                                platform for LeetCode
                            </h1>
                            <p
                                className="landing-lead landing-rise"
                                style={
                                    { "--stagger": 2 } as React.CSSProperties
                                }
                            >
                                Stop endlessly re-grinding solved problems.
                                LeetRevise pairs a research-backed 4-step review
                                rhythm with pattern-grouped queues, structured
                                3-field recall notes, and flexible weekly
                                budgets with built-in rest days.
                            </p>
                            <div
                                className="landing-ctas landing-rise"
                                style={
                                    { "--stagger": 3 } as React.CSSProperties
                                }
                            >
                                <Link
                                    to="/signup"
                                    className="button button-primary"
                                >
                                    Sign up free
                                    <ArrowRight aria-hidden="true" />
                                </Link>
                                <Link
                                    to="/login"
                                    className="button button-secondary"
                                >
                                    Log in
                                </Link>
                            </div>
                            <ul
                                className="landing-trust landing-rise"
                                style={
                                    { "--stagger": 4 } as React.CSSProperties
                                }
                            >
                                <li>
                                    <CheckCircle2 aria-hidden="true" />
                                    <span>
                                        Auto-syncs accepted LeetCode solves
                                    </span>
                                </li>
                                <li>
                                    <CheckCircle2 aria-hidden="true" />
                                    <span>
                                        1–2 rest days / week protect your streak
                                    </span>
                                </li>
                                <li>
                                    <CheckCircle2 aria-hidden="true" />
                                    <span>
                                        Capped daily view + Catch-up drawer
                                    </span>
                                </li>
                            </ul>
                        </div>

                        <div
                            id="flow-preview"
                            className="landing-preview-stack landing-rise"
                            style={{ "--stagger": 2 } as React.CSSProperties}
                            aria-label="Preview of 4-step revision flow and 3-field note card"
                        >
                            <div className="panel landing-preview-card">
                                <div className="landing-preview-head">
                                    <span className="text-xs font-extrabold uppercase tracking-wider text-muted">
                                        4-Step Mastery Rhythm
                                    </span>
                                    <span className="badge" data-tone="easy">
                                        <Award aria-hidden="true" />
                                        Day 60 Easy → Mastered
                                    </span>
                                </div>
                                <ol className="landing-flow-grid">
                                    {INTERVAL_STEPS.map((item, idx) => (
                                        <li
                                            key={item.days}
                                            className="landing-flow-step"
                                        >
                                            <span className="landing-flow-index">
                                                {idx + 1}
                                            </span>
                                            <strong className="text-sm font-extrabold text-ink">
                                                {item.days}
                                            </strong>
                                            <span className="text-[11px] font-bold text-accent-bright">
                                                {item.label}
                                            </span>
                                            <span className="text-[11px] text-muted">
                                                {item.note}
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                                <div
                                    className="landing-outcome-strip"
                                    aria-label="Review outcomes"
                                >
                                    <span className="badge" data-tone="easy">
                                        Easy: Next step
                                    </span>
                                    <span className="badge" data-tone="accent">
                                        Effortful: Repeat
                                    </span>
                                    <span className="badge" data-tone="hard">
                                        Forgotten: Step down 1
                                    </span>
                                    <span className="badge">Skip: +1 day</span>
                                </div>
                            </div>

                            <div className="panel landing-preview-card">
                                <div className="landing-preview-head">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <span className="text-sm font-extrabold text-ink truncate">
                                            3. Longest Substring Without
                                            Repeating Characters
                                        </span>
                                    </div>
                                    <span className="badge" data-tone="accent">
                                        Sliding Window
                                    </span>
                                </div>
                                <dl className="landing-note-fields">
                                    <div className="landing-note-field">
                                        <dt>1. Trigger</dt>
                                        <dd>
                                            Contiguous substring/subarray with a
                                            uniqueness or frequency constraint.
                                        </dd>
                                    </div>
                                    <div className="landing-note-field">
                                        <dt>2. Invariant</dt>
                                        <dd>
                                            Window [l..r] always holds unique
                                            characters; shrink l when a
                                            duplicate enters.
                                        </dd>
                                    </div>
                                    <div className="landing-note-field">
                                        <dt>3. Edge case / bug</dt>
                                        <dd>
                                            Jump l = max(l, lastSeen[ch] + 1) so
                                            stale indices never move l
                                            backwards.
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        </div>
                    </div>
                </section>

                <section
                    id="research"
                    ref={researchReveal.ref}
                    className="landing-section landing-reveal"
                    data-visible={researchReveal.visible}
                    aria-labelledby="research-heading"
                >
                    <div className="landing-container">
                        <div className="landing-section-head">
                            <span className="badge" data-tone="easy">
                                Evidence-driven design
                            </span>
                            <h2 id="research-heading" className="landing-h2">
                                Backed by careful research
                            </h2>
                            <p className="landing-sub">
                                Built around spacing effect science, cognitive
                                load limits, and retrieval cues—so every
                                15-minute review session builds durable
                                interview recall.
                            </p>
                        </div>
                        <div className="landing-three-col">
                            {RESEARCH_PILLARS.map(
                                (
                                    { icon: Icon, tone, title, description },
                                    index,
                                ) => (
                                    <article
                                        key={title}
                                        className="panel landing-pillar-card"
                                        style={
                                            {
                                                "--stagger": index,
                                            } as React.CSSProperties
                                        }
                                    >
                                        <span
                                            className="landing-pillar-icon"
                                            data-tone={tone}
                                        >
                                            <Icon aria-hidden="true" />
                                        </span>
                                        <h3 className="panel-heading">
                                            {title}
                                        </h3>
                                        <p className="text-sm text-muted leading-relaxed">
                                            {description}
                                        </p>
                                    </article>
                                ),
                            )}
                        </div>
                    </div>
                </section>

                <section
                    id="goals"
                    ref={goalsReveal.ref}
                    className="landing-section landing-reveal"
                    data-visible={goalsReveal.visible}
                    aria-labelledby="goals-heading"
                >
                    <div className="landing-container">
                        <div className="landing-section-head">
                            <span className="badge" data-tone="medium">
                                Flexible weekly budget
                            </span>
                            <h2 id="goals-heading" className="landing-h2">
                                Goals suited to all kinds of people — whether
                                you're a student, working professional, or in
                                vacation mode
                            </h2>
                            <p className="landing-sub">
                                Rigid daily quotas break on busy workdays.
                                LeetRevise uses a weekly budget defaulting to 10
                                new + 10 reviews per week with 1–2 built-in rest
                                days that keep your streak intact.
                            </p>
                        </div>
                        <div className="landing-four-col">
                            {GOAL_MODES.map(
                                (
                                    { icon: Icon, badge, title, detail, tone },
                                    index,
                                ) => (
                                    <article
                                        key={badge}
                                        className="panel landing-goal-card"
                                        style={
                                            {
                                                "--stagger": index,
                                            } as React.CSSProperties
                                        }
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="section-icon">
                                                <Icon aria-hidden="true" />
                                            </span>
                                            <span
                                                className="badge"
                                                data-tone={
                                                    tone === "neutral"
                                                        ? undefined
                                                        : tone
                                                }
                                            >
                                                {badge}
                                            </span>
                                        </div>
                                        <h3 className="text-base font-extrabold text-ink">
                                            {title}
                                        </h3>
                                        <p className="text-xs text-muted leading-relaxed">
                                            {detail}
                                        </p>
                                    </article>
                                ),
                            )}
                        </div>
                    </div>
                </section>

                <section
                    ref={ctaReveal.ref}
                    className="landing-section landing-reveal"
                    data-visible={ctaReveal.visible}
                    aria-labelledby="cta-heading"
                >
                    <div className="landing-container">
                        <div className="landing-cta-banner">
                            <div>
                                <h2 id="cta-heading" className="landing-h2">
                                    Ready to remember every pattern you solve?
                                </h2>
                                <p className="mt-2 text-sm text-muted max-w-[54ch]">
                                    Link your public LeetCode profile, organize
                                    your Trigger / Invariant / Edge case notes,
                                    and stay on track with a humane weekly
                                    budget.
                                </p>
                            </div>
                            <div className="landing-ctas">
                                <Link
                                    to="/signup"
                                    className="button button-primary"
                                >
                                    Sign up
                                    <ArrowRight aria-hidden="true" />
                                </Link>
                                <Link
                                    to="/login"
                                    className="button button-secondary"
                                >
                                    Log in
                                </Link>
                            </div>
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}
