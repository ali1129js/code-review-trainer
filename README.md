# Code Review Trainer

A desktop-first browser simulator for learning to review AI-written TypeScript and React changes.
Each scenario is a small, realistic change. Some contain a planted bug, some are clean, so "bug" is
never a safe guess. You approve or reject, mark the faulty lines, explain why and pick the fix.

**Status: scaffold.** The app shell, three themes with a motion toggle, tests, CI and a leak guard
are in place. Scenarios, the review screen, scoring and the weak-spot record come next.

## Stack

Vite, React 19, strict TypeScript, Zod, Vitest. No server. Progress is kept in this browser's
`localStorage` under versioned keys (`crt.v1.*`) and will be migrated, never wiped.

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
