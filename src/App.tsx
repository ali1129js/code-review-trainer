import { useEffect, useState } from "react";
import { useStoredState } from "./hooks/useStoredState";
import { useScenarios } from "./scenarios/useScenarios";
import { KEYS, motionSchema, themeSchema } from "./lib/storage";
import { applyMotion } from "./theme/motion";
import { MotionToggle } from "./theme/MotionToggle";
import { applyTheme, preferredTheme } from "./theme/themes";
import { ThemeSwitcher } from "./theme/ThemeSwitcher";

export function App() {
  const [theme, setTheme] = useStoredState(KEYS.theme, themeSchema, preferredTheme());
  const [motion, setMotion] = useStoredState(KEYS.motion, motionSchema, "static");
  const scenarios = useScenarios();
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  useEffect(() => applyMotion(motion), [motion, reduced]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to the content
      </a>
      <header className="app-header">
        <div>
          <h1 className="app-title">Code Review Trainer</h1>
          <p className="muted tagline">
            Read AI-written changes, find the planted bugs, and learn to tell a clean change from a
            risky one.
          </p>
        </div>
        <div className="controls">
          <ThemeSwitcher value={theme} onChange={setTheme} />
          <MotionToggle value={motion} onChange={setMotion} locked={reduced} />
        </div>
      </header>
      <main id="main" className="app-main" tabIndex={-1}>
        <section className="panel">
          <h2 className="panel-title">Scenarios are coming</h2>
          <p>
            The review screen and scoring arrive in the next steps. All code shown here will be
            fictional.
          </p>
          <p role="status">
            {scenarios === null
              ? "Loading scenarios…"
              : `${scenarios.scenarios.length} scenario${scenarios.scenarios.length === 1 ? "" : "s"} loaded.`}
          </p>
          {scenarios && scenarios.errors.length > 0 && (
            <details className="small">
              <summary>
                {scenarios.errors.length} file{scenarios.errors.length === 1 ? "" : "s"} skipped
              </summary>
              <ul className="load-errors">
                {scenarios.errors.map((e) => (
                  <li key={e.file}>
                    <code>{e.file}</code>: {e.message}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      </main>
      <footer className="app-footer muted small">
        Fictional code only. Your progress stays in this browser.
      </footer>
    </div>
  );
}
