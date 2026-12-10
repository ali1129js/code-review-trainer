# Code Review Trainer

A desktop-first browser simulator for learning to review AI-written TypeScript and React changes.
Each scenario is a small, realistic change. Some contain a planted bug, some are clean, so "bug" is
never a safe guess. You approve or reject, mark the faulty lines, explain why and pick the fix.

**Live:** https://ali1129js.github.io/code-review-trainer/

![Review screen in Khaki: a diff with a marked line and the Read & explain hint](docs/screenshot-khaki.png)

![Feedback in Graphite after scoring a scenario](docs/screenshot-graphite.png)

What is in it: ten scenarios plus two format samples, a review screen with line marking, an
explanation and fix step, scoring, an exceptions-only session report, a long-term weak-spot record,
adaptive picking, four levels with a timed interview mode, and browser checks. How it works and
why is in [LEARN.md](LEARN.md).

## Add a scenario

1. Copy one of the files in `public/scenarios/`, for example `paginate-off-by-one.json`, and give
   it a new kebab-case `id` and file name.
2. Fill in `prompt` (what the reviewer sees: context and the change, as before/after files or a
   unified diff) and `answer` (clean or faulty with the fault's file and after-side lines, the
   explanation hints, the fix and up to four wrong fixes). Fictional code only.
3. Add the file name to `public/scenarios/index.json`.
4. Run `npm test`. `src/test/scenario-set.test.ts` checks the shipped files, and the loader shows
   any file it skips, with the reason, on the start screen.

No app code changes are needed.

## Review screen

`src/review/ReviewScreen.tsx` shows a scenario as a diff (`src/review/diffLines.ts` turns both
change forms into rows). Each line on the "after" side is a toggle button: click it, or Tab to it
and press Space; Arrow Up/Down moves between lines. Then approve or reject. The screen only ever
receives `toReviewerView(scenario)`, so the answer is not in the page. Decisions and marks are
saved per scenario in `sessionStorage` (`src/session/session.ts`) for the scoring step.

## Scoring

After the decision you write one sentence on why, then pick a fix from a short list or write your
own (`src/review/ExplainStep.tsx`). `src/scoring/score.ts` gives up to 6 points: 2 for the right
decision, 2 for marking every planted fault with no extra lines (1 if partly right), 1 for an
explanation that shares enough meaningful words with the hints, and 1 for the right fix. Free text
is matched on words, not exact phrases, so your own wording still counts. Results are kept in the
session for the report.

## Session report

When a session ends (or you press End session) `src/report/SessionReport.tsx` shows a short score
summary and then only what needs following up: wrong decisions, missed or extra lines, weak
explanations and wrong fixes (`src/report/report.ts`). A clean session says so in one line. The
finished session stays in `sessionStorage`, so the report is still there after a refresh.

## Weak-spot record

`src/record/record.ts` keeps per-category results in `localStorage` under `crt.record`, with a
version inside. Every read is validated; an older v1 record is migrated to v2 in memory and only
written back on the next real save. Data that cannot be read is copied to
`crt.record.backup.<time>` before anything else happens, and if even that copy fails the visit is
read-only. Saved progress is never silently wiped.

## Adaptive picking

Each session has five scenarios, picked by `src/record/pick.ts` from the weak-spot record. Weaker
categories are picked up to four times as often, scenarios seen in the last day or week count
less, every category is balanced by how many scenarios it has, and at least one clean scenario is
always included so guessing "bug" does not pay. With no history you get a balanced mix.

## Levels

Pick a level before a session (`src/session/levels.ts`):

| Level             | Help up front                                          | Fix step         | Answers                               |
| ----------------- | ------------------------------------------------------ | ---------------- | ------------------------------------- |
| Read & explain    | category, and whether the change is clean or has a bug | pick from a list | after each scenario                   |
| Find              | category                                               | pick from a list | after each scenario                   |
| Fix without hints | none                                                   | write it         | in the report                         |
| Interview         | none                                                   | write it         | in the report, with a 10 minute timer |

The interview timer is plain text that updates once a second, with no animation. The session
records whether it finished in time, and the report says so.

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

## Browser checks

`npm run e2e` (`scripts/e2e.mjs`) builds the app, serves it with `vite preview` and drives Chrome
through the whole loop (start, review, explain, feedback, report) in Khaki, Graphite and Midnight
at 1280 px and 390 px. It fails on any serious or critical axe violation, any horizontal overflow,
a theme that is not applied, motion that is not static by default, or a motion toggle that Tab
and Space cannot reach. It also adds a missing file to the index so the "skipped files" area is
checked. CI runs it as the separate `e2e` job, using the Google Chrome already on GitHub's Ubuntu runners; set `CHROME` to point at a browser locally.

## Deploy

`.github/workflows/pages.yml` runs on every push to `main`: leak guard, typecheck, tests and build,
then it deploys `dist/` to GitHub Pages. `ci.yml` runs the same checks plus lint on pull requests.

## Scripts

```bash
npm install
npm run dev         # local dev server
npm run typecheck
npm run lint
npm test
npm run build
npm run guard       # leak guard: no private terms, no logos, no secrets
npm run e2e         # browser checks (needs Chrome; runs in CI as the e2e job)
```

All code shown in scenarios is fictional.
