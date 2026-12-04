# Run CampusFlow Locally (Task 1.1)

## Prerequisites

- Node.js 20+ (tested with Node 22)
- pnpm 10+ (workspace uses pnpm)
- Expo Go app / Android emulator for mobile (optional for web-only smoke)

## Install

```bash
pnpm install
```

## Run frontend web (Next.js)

```bash
pnpm dev:web
```

Default URL: `http://localhost:3000`

## Run frontend mobile (Expo)

```bash
pnpm dev:mobile
```

Then scan QR with Expo Go or press `a` for Android emulator / `w` for web.

## Run backend local placeholder

```bash
pnpm dev:backend
```

Health endpoint: `http://localhost:4000/v1/health`

## Build / checks

```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

## Environment

Copy `.env.example` values into package-specific env files when needed.

- Web: `frontend-web/.env.local`
- Mobile: `frontend-mobile/.env`
- Backend: `backend/.env`

Do not commit real secrets.
