import { ArrowRight, CalendarCheck, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Brand } from "../components/Brand.js";

export function Landing() {
    return (
        <div className="landing-page">
            <header className="landing-nav">
                <div className="landing-container landing-nav-inner">
                    <Brand />
                    <div className="landing-nav-actions">
                        <Link to="/login" className="button button-ghost button-small">Log in</Link>
                        <Link to="/signup" className="button button-primary button-small">
                            Sign up <ArrowRight aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            </header>
            <main className="landing-container landing-hero">
                <h1 className="landing-title">Remember what you solve on LeetCode.</h1>
                <p className="landing-lead">
                    Sync your solves. Our algorithm picks up to three problems due each day,
                    mixing patterns to better simulate interview conditions.
                    You practice spotting the right approach on your own.
                </p>
                <Link to="/signup" className="button button-primary">
                    Start revising for free <ArrowRight aria-hidden="true" />
                </Link>
                <section id="flow-preview" className="panel landing-flow">
                    <h2 className="panel-heading">
                        <CalendarCheck aria-hidden="true" /> Your review schedule
                    </h2>
                    <ol>
                        {[3, 10, 28, 60].map((day) => (
                            <li key={day}>
                                <CheckCircle2 aria-hidden="true" />
                                Day {day}
                            </li>
                        ))}
                    </ol>
                    <p>Recall it easily to advance. Need another try? Repeat the step or move back one.</p>
                </section>
            </main>
        </div>
    );
}
