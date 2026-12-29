# AI Tender Manager

Every bid is a list of promises. When the buyer changes a rule, or a fact about the company changes, the tool finds the promises that depend on it and opens only those again.

## Run it

You need Node 26, pnpm and Docker.

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm db:migrate
pnpm dev
```

The page is on http://localhost:5173 and the API is on http://localhost:3000/api.

## Check it

| Command          | What it checks                                         |
| ---------------- | ------------------------------------------------------ |
| `pnpm typecheck` | Types in every package                                 |
| `pnpm lint`      | Code rules and format                                  |
| `pnpm test`      | Logic and API, on a new PostgreSQL database every time |
| `pnpm test:e2e`  | The full path in Chrome, desktop and phone             |

To check a live address: `BASE_URL=https://... TIMER_SECRET=... pnpm test:e2e`

## Where things are

| Folder              | What is inside                           |
| ------------------- | ---------------------------------------- |
| `apps/web`          | The page: React, Vite, TanStack Query    |
| `apps/api`          | The API: NestJS, Drizzle, PostgreSQL     |
| `packages/contract` | The data that the page and the API share |
| `tests/e2e`         | Browser tests                            |
| `docs`              | Decisions and their reasons              |
