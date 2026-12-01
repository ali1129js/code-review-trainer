# Code Review Trainer

A desktop-first browser simulator for learning to review AI-written TypeScript and React changes.
Each scenario is a small, realistic change. Some contain a planted bug, some are clean, so "bug" is
never a safe guess. You approve or reject, mark the faulty lines, explain why and pick the fix.

**Status: early.** The app shell, three themes with a motion toggle, tests, CI, a leak guard, the
scenario format with its loader, the first ten scenarios and the review screen are in place.
Scoring, the session report and the weak-spot record come next.

## Review screen

`src/review/ReviewScreen.tsx` shows a scenario as a diff (`src/review/diffLines.ts` turns both
change forms into rows). Each line on the "after" side is a toggle button: click it, or Tab to it
and press Space; Arrow Up/Down moves between lines. Then approve or reject. The screen only ever
receives `toReviewerView(scenario)`, so the answer is not in the page. Decisions and marks are
saved per scenario in `sessionStorage` (`src/session/session.ts`) for the scoring step.

## Stack

Vite, React 19, strict TypeScript, Zod, Vitest. No server. Progress is kept in this browser's
`localStorage` under versioned keys (`crt.v1.*`) and will be migrated, never wiped.

## Scenario files

Scenarios are data, not code. They live in `public/scenarios/` and are fetched at runtime, so
adding one means adding a JSON file and its name to `public/scenarios/index.json`. No app source
changes.

- `src/scenarios/schema.ts`: the Zod schema (format version 1). `prompt` holds what the reviewer
  sees first (context plus the change, as before/after files or a unified diff). `answer` holds
  the clean or faulty verdict with planted-fault lines, the explanation hints and an optional fix.
  The review screen only gets `toReviewerView()`, which drops `answer`.
- `src/scenarios/loader.ts`: reads the index, validates every file, skips broken ones with a
  `path: message` error and keeps the valid rest. Missing or unknown `formatVersion` and duplicate
  ids are rejected with a clear message.
- `src/test/scenarios.test.ts`: valid, broken and version cases.

The two `sample-*` files only show the format. The first set (CRT-03) has ten more: eight with a
planted bug (a Khaki `:root` cascade override, an off-by-one, a missing `await`, a stale
`useEffect` closure, a leaked key, a test with no assertion, a wrong Zod schema, a UTC date key)
and two clean ones, so "there is a bug" is never a safe guess. All code is fictional, and the one
key is an obvious fake. `src/test/scenario-set.test.ts` checks that they load, that the answer
stays hidden, that fault lines exist, and that secret-like values are fake.

## Themes and motion

Khaki (light), Graphite and Midnight (dark). There is no high-contrast theme. The animated
background is off by default; the play/pause toggle turns it on, and `prefers-reduced-motion`
always forces it off. Colour contrast is checked in `src/test/theme.test.tsx`.

## Scripts

```bash
npm install
npm run dev         # local dev server
npm run typecheck
npm run lint
npm test
npm run build
npm run guard       # leak guard: no private terms, no logos, no secrets
```

All code shown in scenarios is fictional.
