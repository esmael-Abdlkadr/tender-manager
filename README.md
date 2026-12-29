# AI Tender Manager

Live app, no login: https://esmael-tender-manager.onrender.com

Every bid is a list of promises. When the buyer changes a rule, or a fact about the company changes, the tool finds the promises that depend on it and opens only those again.

## What the agent does by itself

A [GitHub workflow](.github/workflows/agent-timer.yml) calls the live API every 30 minutes. On your computer the server starts the agent by itself, every `AGENT_EVERY_MINUTES` minutes. Then the agent:

1. reads every new notice on Find a Tender, the UK site for public contracts, and keeps the software tenders
2. reads their strict rules and says "bid", "bid if", "read the file first" or "do not bid", with the line from the notice
3. reads the tender of our bid again, and finds which promises a change breaks
4. writes an email to the team when there is something to do

When a person asks for it, the agent writes the first draft of the bid from the company facts. When a person adds a PDF from the buyer, the agent also reads the file and shows which rules are different, with the page.

A person approves every sentence and every question to the buyer. The AI finds and writes, plain code compares and decides. The reasons are in [docs/decisions.md](docs/decisions.md). To read the code in a good order, start with [docs/code-tour.md](docs/code-tour.md). [docs/plan-and-result.md](docs/plan-and-result.md) compares the approved plan with what is built.

Outside services: the Find a Tender API, the Gemini API and the Gmail API, all on free plans.

## Run it

You need Node 26, pnpm and Docker.

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm db:migrate
pnpm dev
```

The app also works without `GEMINI_API_KEY`. Then it shows the saved AI answers, but it does not write new ones and does not read new files. Without the four `GMAIL_` values it writes the emails and shows them, but does not send them. `AGENT_EVERY_MINUTES=0` stops the agent from starting by itself.

The page is on http://localhost:5480 and the API is on http://localhost:3000/api.

## Check it

| Command          | What it checks                                         |
| ---------------- | ------------------------------------------------------ |
| `pnpm typecheck` | Types in every package                                 |
| `pnpm lint`      | Code rules and format                                  |
| `pnpm test`      | Logic and API, on a new PostgreSQL database every time |
| `pnpm test:e2e`  | The full path in Chrome, desktop and phone             |

To check a live address: `BASE_URL=https://... TIMER_SECRET=... pnpm test:e2e`

`pnpm ai:record` asks Gemini for the saved answers of the demo again. Run it after a change in a prompt, a demo fact or a demo promise. It asks only for the answers that are missing. With a model name, such as `pnpm ai:record gemini-helium`, it asks only that model. No test calls Gemini.

`pnpm results:ask practice` and `pnpm results:ask final` ask both ways about the marked changes in `fixtures/results`. The numbers are on the Results page.

## Where things are

| Folder              | What is inside                                                      |
| ------------------- | ------------------------------------------------------------------- |
| `apps/web`          | The page: React, Vite, TanStack Query, CSS Modules                  |
| `apps/api`          | The API: NestJS, Drizzle, PostgreSQL                                |
| `packages/engine`   | The rules of the product: checks, promise status, comparing notices |
| `packages/contract` | The data that the page and the API share                            |
| `packages/text`     | Values, reasons and sentences as words, for the page and the API    |
| `packages/pdf`      | The text of a PDF, page by page, in its own thread                  |
| `packages/demo`     | The demo bid: rules from a real tender, facts of a test company     |
| `fixtures`          | Real notices, never edited, and saved AI answers                    |
| `tests/e2e`         | Browser tests                                                       |
| `docs`              | The plan, the decisions and a code tour                             |

## Where the data comes from

The tender is real: [Provision of Financial Management System](https://www.find-tender.service.gov.uk/Notice/118818-2026), First Federation Trust. It contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The eight other tenders in `fixtures/found-tenders.json` are real too and come from the same site. The company facts are test data. The example PDF on the page Buyer documents is written for the demo and does not come from the buyer.
