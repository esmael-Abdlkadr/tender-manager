# AI Tender Manager

Live app, no login: https://esmael-tender-manager.onrender.com

You sleep, the agent works. In the morning you only say yes.

The agent finds public tenders, writes the bids, attacks them like the buyer, and repairs them. Then it guards every promise until the last day. When the buyer changes a rule, or a fact about the company changes, it finds the promises that are not true anymore, in every bid.

## Tell it what you want

Write or say any order on the page Today, like to a colleague:

- "Our team is busy until June. What now?"
- "Find us a website job that starts after May."
- "Which website contracts end soon?"
- "Who wins GIS jobs, and at what price?"
- "From now on, never take jobs from housing associations."

The agent decides alone what to look at. It tries the change on a copy of all bids, searches the open tenders, looks up who won such jobs before, and comes back with one plan. Nothing happens before your yes. After it, the agent does every step and checks all bids again. If you speak, it answers with its voice.

## What the agent does alone

Click "Let the agent work" on the page Today, or switch on "Work every night by itself". Then the agent:

1. **finds** the open tenders that fit the company, and says no to the others with a reason
2. **starts a bid** for each good one, and sets the highest price that the rules allow
3. **looks up the past**: who won such jobs before, at what price, and how many of them were cheaper than us
4. **writes the answers** from the company facts, and leaves a question empty when no fact answers it
5. **plays the buyer**: it reads its own bid, looks for reasons to say no, and makes weak answers better
6. **guards** every promise, and compares all bids together: can one team start two projects in the same month?
7. **rescues** broken bids: code tries many ways to make every promise true again, and keeps the ones that work
8. **looks ahead**: it finds public contracts of other companies that end in the next 12 months, and offers to say hello to the buyers before a new tender is posted. Then it watches these buyers

In the morning there is one page and one email with what needs a yes. One yes can approve all sentences that code has checked, or save two bids that the same change broke.

When the agent needs an answer, it finishes the job itself:

- A colleague or a buyer answers on a small page, with one click or in their own words, for example "1 June is too late, the latest possible day is 15 May". The agent looks for the day that works for both sides and asks our own team alone. If a buyer must be asked again, it needs a new yes.
- If answers have no proof, one email asks the team for all of them. The agent writes the answers with these proofs, and takes out every sentence that no proof supports.
- If our team does not answer, it asks again. If time is short, it looks for another way.

Nothing goes to a buyer without a yes, and the agent never submits a bid.

A timer also looks at Find a Tender, the UK site for public contracts, every 30 minutes. A [GitHub workflow](.github/workflows/agent-timer.yml) calls the live API. On your computer the server does it by itself, every `AGENT_EVERY_MINUTES` minutes.

The AI finds and writes, plain code compares and decides, and a person approves. The reasons are in [docs/decisions.md](docs/decisions.md). To read the code in a good order, start with [docs/code-tour.md](docs/code-tour.md). [docs/plan-and-result.md](docs/plan-and-result.md) compares the approved plan with what is built.

Outside services: the Find a Tender API, the Contracts Finder API, the Gemini API, the Gmail API and the Google Calendar API, all on free plans.

## Run it

You need Node 26, pnpm and Docker.

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm db:migrate
pnpm dev
```

The app also works without `GEMINI_API_KEY`. Then it shows the saved AI answers, but it does not write new ones and does not read new files. Without the four `GMAIL_` values it writes the emails and shows them, but does not send them. Google Calendar uses the same Google login, so it needs the `GMAIL_` values too. Without the two `CALENDAR_` values, the page has a button that downloads the dates for any calendar. `AGENT_EVERY_MINUTES=0` stops the agent from starting by itself.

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

The tender is real: [Provision of Financial Management System](https://www.find-tender.service.gov.uk/Notice/118818-2026), First Federation Trust. It contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The eight other tenders in `fixtures/found-tenders.json` are real too and come from the same site. Past winners, prices and the last days of contracts come from [Contracts Finder](https://www.contractsfinder.service.gov.uk), under the same licence. The company facts are test data. The example PDF on the page Buyer documents is written for the demo and does not come from the buyer.
