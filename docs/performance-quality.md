# Performance & quality

## Lighthouse (production build, mobile)

A reproducible harness is committed at `frontend-web/scripts/lighthouse.mjs`:

```bash
pnpm --filter frontend-web build
CHROME_PATH=/usr/bin/google-chrome pnpm --filter frontend-web lighthouse
```

It starts `next start`, runs Lighthouse mobile on `/` and `/login`, writes
reports to `frontend-web/.lighthouse/`, and fails if the median score is below
the minimum (`LIGHTHOUSE_MIN`, default 85).

Measured 2026-12-18 (median of 3 runs):

| Route | Performance | Target |
|---|---|---|
| `/` (landing) | **91** | ≥85 |
| `/login` | **95** | ≥85 |

CLS is 0. The earlier "83/85" figure was from the previous build and is
superseded.

## What improved the score

- Client providers (`ThemeProvider`, `ToastProvider`) are no longer mounted in
  the root layout; they are mounted only on the dashboard and auth routes. The
  landing route ships no required client components.
- The landing footer year is computed at build time rather than by a client
  component.
- Only one font is loaded (`Geist`, `display: swap`, preloaded).
- Static `/_next/static/*` assets are served with a one-year immutable cache
  header.

Do not reintroduce client providers into the root layout — that regresses the
landing score.

## Other quality gates

`pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` all pass. Backend
tests cover handlers, services, auth, payments, S3 presign and SES email. SAM
validate/build pass. Security headers and CSP are set in `frontend-web/next.config.ts`.
