import { useCallback, useEffect, useRef, useState } from "react";
import { useStoredState } from "./hooks/useStoredState";
import { resolveTrainerShortcut, TRAINER_SHORTCUTS } from "./lib/shortcuts";
import { useScenarios } from "./scenarios/useScenarios";
import { Trainer } from "./Trainer";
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
  const [helpOpen, setHelpOpen] = useState(false);
  const helpBtnRef = useRef<HTMLButtonElement>(null);
  const closeHelpRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const openHelp = useCallback((opener?: HTMLElement | null) => {
    returnFocusRef.current =
      opener ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : helpBtnRef.current);
    setHelpOpen(true);
  }, []);

  const closeHelp = useCallback(() => {
    setHelpOpen(false);
    const target = returnFocusRef.current ?? helpBtnRef.current;
    returnFocusRef.current = null;
    if (target && target.isConnected) {
      target.focus();
    }
  }, []);

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  useEffect(() => applyMotion(motion), [motion, reduced]);

  useEffect(() => {
    if (helpOpen) closeHelpRef.current?.focus();
  }, [helpOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = resolveTrainerShortcut(event, { helpOpen, canNext: false });
      if (action === "open-help") {
        event.preventDefault();
        openHelp();
      } else if (action === "close-help") {
        event.preventDefault();
        closeHelp();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [helpOpen, openHelp, closeHelp]);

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
          <button
            ref={helpBtnRef}
            type="button"
            className="btn"
            aria-label="Keyboard shortcuts (?)"
            aria-haspopup="dialog"
            aria-expanded={helpOpen}
            onClick={() => openHelp(helpBtnRef.current)}
          >
            ?
          </button>
        </div>
      </header>
      <main id="main" className="app-main" tabIndex={-1}>
        <Trainer loaded={scenarios} />
      </main>
      <footer className="app-footer muted small">
        Fictional code only. Your progress stays in this browser.
      </footer>
      {helpOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.45)",
            display: "grid",
            placeItems: "center",
            zIndex: 100,
            padding: "1rem",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeHelp();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="crt-shortcuts-title"
            className="panel"
            style={{ maxWidth: 420, width: "100%", padding: "1.25rem" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "0.75rem",
                marginBottom: "0.75rem",
              }}
            >
              <h2 id="crt-shortcuts-title" style={{ margin: 0 }}>
                Keyboard shortcuts
              </h2>
              <button ref={closeHelpRef} type="button" className="btn" onClick={closeHelp}>
                Close
              </button>
            </div>
            <dl
              style={{
                display: "grid",
                gridTemplateColumns: "auto 1fr",
                gap: "0.5rem 1rem",
                margin: 0,
              }}
            >
              {TRAINER_SHORTCUTS.map((item) => (
                <div key={item.keys} style={{ display: "contents" }}>
                  <dt>
                    <kbd>{item.keys}</kbd>
                  </dt>
                  <dd style={{ margin: 0 }}>{item.description}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
