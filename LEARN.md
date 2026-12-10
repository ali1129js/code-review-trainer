# LEARN: Code Review Trainer

What this project teaches, and why the code is shaped the way it is. File pointers are given so you
can read the real thing next to the explanation.

## 1. Reviewing AI-written code

AI-written changes usually look tidy. The bugs hide in the parts that read well: a missing
`await`, a slice end that is off by one, a timezone, a test that asserts nothing. A good review
does not ask "does this look right?" but "what does this line actually do?".

A routine that works:

1. **Read the context first.** What is the change supposed to do? Every scenario starts with that
   (`prompt.context`), because a change can only be wrong relative to a goal.
2. **Read the after side line by line.** For each line ask: what runs, when, and with which value?
   Closures (`shift-timer-stale-closure`), promises (`save-contact-missing-await`) and dates
   (`day-key-utc`) are where "looks right" and "is right" split.
3. **Check what is not there.** A test without a matcher (`contact-test-no-assertion`) passes
   because nothing is checked. A schema that accepts everything validates nothing.
4. **Decide, then explain in one sentence.** If you cannot say why in one sentence you have not
   found the bug yet, or the change is clean.
5. **Clean is a real answer.** Two scenarios are clean on purpose, and every session includes one
   (`src/record/pick.ts`). Rejecting everything is not a review.

## 2. Teaching example: the Khaki `:root` cascade bug

`public/scenarios/khaki-root-cascade.json` is based on a bug that really happened in the gloss
themes. The change adds the default Khaki colours like this, at the end of the file:

```css
[data-theme="graphite"] {
  --bg: #1e2329;
}
[data-theme="midnight"] {
  --bg: #1b1428;
}

/* Khaki is the default look, so set it on :root. */
:root {
  --bg: #d8cdae;
}
```

It looks harmless. It is not: `:root` is a pseudo-class and `[data-theme="..."]` is an attribute
selector, and both have the same specificity, (0,1,0). When specificity ties, the rule that comes
**later** in the file wins. So `:root` overrides both dark themes and every theme shows Khaki.

Fixes, from simplest: put the `:root` block first, or scope it as `:root:not([data-theme])`. The
lesson goes beyond CSS: when two rules have equal weight, order decides, and "I only added
something" can still change behaviour elsewhere. This app avoids the trap by setting theme colours
as inline CSS variables from one table (`src/theme/themes.ts`), which the contrast tests also read.

## 3. Scoring

`src/scoring/score.ts`, up to 6 points per scenario:

| Part        | Points | Rule                                                                        |
| ----------- | ------ | --------------------------------------------------------------------------- |
| Decision    | 2      | approve a clean change, reject a planted one                                |
| Lines       | 2      | every fault touched by a mark and no extra marks (1 if partly right)        |
| Explanation | 1      | fair word match with the hints                                              |
| Fix         | 1      | the right pick, or a written fix that shares enough words with the real one |

"Fair match" means meaningful words, lightly stemmed, not exact phrases: "the promise is never
awaited" matches "the promise is not awaited". Stop words are dropped so a sentence cannot score
just by being long. This is deliberately simple and transparent: you can always see why something
counted, and the tests in `src/test/score.test.ts` show the edge cases (clean approve, right lines,
wrong lines, a missed bug, extra marks, a written fix).

The answer never reaches the review screen: it only gets `toReviewerView(scenario)`
(`src/scenarios/schema.ts`), which drops the `answer` part. Hiding by construction beats hiding by
discipline.

The session report (`src/report/report.ts`) is exceptions-only, like a trainee report: what went
right is counted in the summary, and only misses are listed.

## 4. Storage migration: never wipe saved work

Two kinds of storage, on purpose:

- `sessionStorage` (`src/session/session.ts`) for the current session. It survives a refresh,
  not a closed tab. New fields are added as optional, so a session saved by an older build still
  parses.
- `localStorage` (`src/record/record.ts`) for the long-term weak-spot record. This one must
  survive format changes, so it carries a `version`.

Reading the record:

1. Parse and validate with Zod. If it is the current version (v2), use it.
2. If it is an older version (v1), **migrate it in memory** (`migrateV1`). It is written back as v2
   only on the next real save, so just opening the app never rewrites anything.
3. If it cannot be read at all, **copy the raw text to a backup key first**
   (`crt.record.backup.<time>`), then start an empty record and say so on screen.
4. If even the backup cannot be written (storage full), the visit is **read-only**: nothing is
   saved and the raw value stays exactly where it was.

`src/test/record.test.tsx` covers first use, migration from a v1 fixture
(`src/test/fixtures/record-v1.json`), corrupt input and the read-only case. The rule to remember:
a failed read must never turn into a write that destroys data.

## 5. Scenarios are data

Scenarios are JSON in `public/scenarios/`, fetched at runtime and validated
(`src/scenarios/loader.ts`). A broken file is skipped with a `path: message` error, and the rest
still load. Adding a scenario is a data change, not a code change; see the README.

## 6. Checks

- Unit and component tests: `npm test` (Vitest, Testing Library).
- Browser checks: `npm run e2e` (`scripts/e2e.mjs`): axe, overflow at 1280 and 390 px, keyboard
  reach of the motion toggle, in all three themes. It also runs in CI, as its own job, because GitHub's Ubuntu runners already have Chrome (CRT-12).
- Leak guard: `npm run guard`. Fictional code only, no private terms, no real secrets. The one key
  in the scenarios is an obvious fake, and a test checks that.
