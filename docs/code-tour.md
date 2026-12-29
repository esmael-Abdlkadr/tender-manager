# Code tour

Read the files in this order. Each part answers one question. The reasons are in [decisions.md](decisions.md).

## The idea in one line

The AI reads and writes, code compares and decides, and a person approves.

```
timer ──> guard ──> new notice ──> rules with a version ──┐
                                                          ├──> promiseStatus ──> rescue ──> one yes
person ─> company facts with a version ───────────────────┘
```

## 1. When is a promise safe?

Start in `packages/engine`. It has no database, no network and no AI.

- `src/promise-status.ts`: the one function that decides. A promise is broken, "check again", waiting for approval, or safe.
- `src/check.ts`: a comparison, for example "yearly sales must be at least 5 × our price".
- `src/wording.ts`: a sentence with the version of every rule and fact behind it.
- `src/sentence.ts`: finds places like `{price}` and numbers that somebody typed.

The API and the page both import this package, so they cannot disagree.

## 2. What happens when the buyer changes a rule?

- `apps/api/src/timer/timer.service.ts`: starts the guard, the scout and the night work, by a call from GitHub or by its own clock.
- `apps/api/src/guard/watch.service.ts`: asks Find a Tender for new notices of our tender and saves a notice together with its rules and the email.
- `packages/engine/src/compare-sections.ts`: finds the sections that are different.
- `apps/api/src/guard/read-change.ts`: the question to Gemini and the checks of its answer.
- `apps/api/src/guard/changed-rules.ts`: turns the answer into new versions of the rules.

Nothing marks a promise as broken. The new version of the rule is enough, because the status is calculated for every request.

## 3. What does the agent do at night?

- `apps/api/src/shifts/night-work.service.ts`: the whole run, one step after the other. Start here to see what the agent does alone.
- `apps/api/src/scout/choose-tenders.ts` and `apps/api/src/bids/new-bid.ts`: choose a tender, then turn its notice into rules, a price and questions.
- `apps/api/src/review/review-bid.ts`: the agent plays the buyer, and repairs weak answers.
- `packages/engine/src/rescue.ts`: tries ways to save a broken bid. `solve-check.ts` calculates the value that makes one check pass.
- `packages/engine/src/clashes.ts` and `apps/api/src/bids/shared-rescue.ts`: look at all bids together.
- `apps/api/src/shifts/decisions.ts`: turns the state of all bids into the few things that need a yes. Nothing here is saved, it is calculated for every request.
- `apps/api/src/ending-contracts/`: finds jobs before they are posted. `pick-ending.ts` has the rules, without AI. `ending-contracts.service.ts` searches, asks the AI which ones are our work, and sends the emails after a yes.
- `apps/api/src/helpers/helpers.service.ts`: sends a question to the team or, after a yes, to a buyer.
- `apps/api/src/helpers/answers.service.ts`: works with the answer. `read-answer.ts` understands own words, `follow-up.ts` says when to ask again.
- `apps/api/src/helpers/proofs.service.ts`: asks the team one time for all missing proofs. `apps/api/src/writer/proof-answers.ts` writes the answers with them.
- `apps/api/src/calendar/`: the dates of all bids, as a file or in Google Calendar.

## 4. What happens with an order?

- `apps/api/src/orders/order-planner.service.ts`: the loop. The AI chooses a tool, code runs it, until there is an answer.
- `apps/api/src/orders/next-move.ts`: the tools and the instructions for the AI.
- `apps/api/src/orders/desk.ts`: a copy of the facts, bids and tenders. The agent tries every change here first.
- `apps/api/src/orders/check-move.ts`: refuses a plan that code cannot prove.
- `apps/api/src/shifts/carry-out.service.ts`: does the plan after the yes.
- `apps/api/src/winners/past-winners.ts`: turns public contracts into winners and prices. `contract-searches.service.ts` saves every search, for the days when the public site is down.

## 5. How is the AI kept under control?

- `apps/api/src/ai/ai-task.ts`: every task has instructions, a schema and `findProblems`. A wrong answer goes to the second model with the list of problems.
- `apps/api/src/ai/ai.service.ts`: saved answers, the limit for each visitor and the limit for the app.
- `apps/api/src/ai/gemini.ts`: the only file that knows Gemini.

## 6. How does the agent write a sentence?

- `apps/api/src/jobs/jobs.service.ts`: a job, so the page can show the progress. A job that stopped in the middle is taken again.
- `apps/api/src/writer/writer.service.ts`: reads the bid, asks the AI outside of a transaction, then compares everything the AI saw. If something changed, the answer is thrown away.
- `apps/api/src/writer/write-sentence.ts` and `find-unproven.ts`: the two questions, "write it" and "which words have no proof?".
- `apps/api/src/first-draft/draft-answers.ts`: the first draft asks the same two questions for all answers at once.
- `apps/api/src/first-draft/first-draft.service.ts`: starts the bid again at the first notice and saves the answers, if no fact changed while the AI was writing.

## 7. What does an approval do?

- `apps/api/src/bids/approval.ts`: refuses an approval if the person saw an older version, or if the sentence is not safe.
- `apps/api/src/bids/bids.service.ts`: locks the visitor, decides and saves, in one transaction.

## 8. How does the agent read a file of the buyer?

- `packages/pdf/src/index.ts`: opens the PDF in its own thread, with limits for time and memory.
- `apps/api/src/file-rules/file-reader.service.ts`: asks the same task as for a notice, with pages as sections.
- `apps/api/src/file-rules/with-file-rules.ts`: puts the rules of a file and the rules of the notices into one list, and no version is used twice.

## 9. How are visitors kept apart?

- `apps/api/src/db/schema.ts`: every private table has a visitor and a row security policy.
- `apps/api/src/db/database.ts`: `asVisitor` and `asSystem` are the only two ways to the data.
- `apps/api/src/visitors/visitor.guard.ts`: reads the visitor from a signed cookie.

## 10. How does the page work?

- `apps/web/src/app/app.tsx`: the pages.
- `apps/web/src/today/today-page.tsx`: the morning page. `apps/web/src/decisions/` has one card for each kind of decision.
- `apps/web/src/orders/`: write or speak an order, read the plan, hear the answer.
- `apps/web/src/answer/answer-page.tsx` and `apps/web/src/proof/proof-page.tsx`: the two pages for a person without an account, one for a question and one for missing proofs.
- `apps/web/src/bid/use-bid.ts`: reads the bid and sends every change. After each change the page asks for the bid again.
- `apps/web/src/bid-room/first-draft.tsx`: the questions and the first answers.
- `apps/web/src/bid-room/impact-map.tsx`: the map from the changed rule to the promise.
- `apps/web/src/bid-room/sentence-review.tsx`: read, edit and approve. While a person types, the page calls `promiseStatus` itself.
- `apps/web/src/try-to-break/`: the sliders. They use only `packages/engine`, so they also work when the server does not answer.

## 11. How is it tested?

- `packages/engine/src/*.test.ts`: the rules of the product, some with random values.
- `apps/api/src/**/*.test.ts`: the real API with a real PostgreSQL. Only Gemini, Gmail, Google Calendar, Find a Tender and Contracts Finder are replaced. `apps/api/src/shifts/night-work.test.ts` plays a whole night, and `apps/api/src/orders/orders.test.ts` gives orders, also wrong ones.
- `tests/e2e`: a person in Chrome, desktop and phone.

The five bad cases from the plan:

| Bad case                       | Test                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| A claim without proof          | `tests/e2e/bid-room.spec.ts`: a number that is not a company fact cannot be approved |
| A new rule                     | `apps/api/src/file-rules/file-rules.test.ts`: lets a person answer a new rule        |
| An email without approval      | `apps/api/src/bids/buyer-question.test.ts`: not sent before a person approves it     |
| An order hidden in a tender    | `apps/api/src/scout/scout.test.ts`: never says bid because a tender orders it        |
| A crash in the middle of a bid | `apps/api/src/jobs/jobs.test.ts`: continues a job that a stopped server left behind  |
