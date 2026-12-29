# Code tour

Read the files in this order. Each part answers one question. The reasons are in [decisions.md](decisions.md).

## The idea in one line

The AI reads and writes, code compares and decides, and a person approves.

```
timer ──> guard ──> new notice ──> rules with a version ──┐
                                                          ├──> promiseStatus ──> page and email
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

- `apps/api/src/timer/timer.service.ts`: starts the guard and the scout every 30 minutes, by a call from GitHub or by its own clock.
- `apps/api/src/guard/watch.service.ts`: asks Find a Tender for new notices of our tender and saves a notice together with its rules and the email.
- `packages/engine/src/compare-sections.ts`: finds the sections that are different.
- `apps/api/src/guard/read-change.ts`: the question to Gemini and the checks of its answer.
- `apps/api/src/guard/changed-rules.ts`: turns the answer into new versions of the rules.

Nothing marks a promise as broken. The new version of the rule is enough, because the status is calculated for every request.

## 3. How is the AI kept under control?

- `apps/api/src/ai/ai-task.ts`: every task has instructions, a schema and `findProblems`. A wrong answer goes to the second model with the list of problems.
- `apps/api/src/ai/ai.service.ts`: saved answers, the limit for each visitor and the limit for the app.
- `apps/api/src/ai/gemini.ts`: the only file that knows Gemini.

## 4. How does the agent write a sentence?

- `apps/api/src/jobs/jobs.service.ts`: a job, so the page can show the progress. A job that stopped in the middle is taken again.
- `apps/api/src/writer/writer.service.ts`: reads the bid, asks the AI outside of a transaction, then compares everything the AI saw. If something changed, the answer is thrown away.
- `apps/api/src/writer/write-sentence.ts` and `find-unproven.ts`: the two questions, "write it" and "which words have no proof?".
- `apps/api/src/first-draft/draft-answers.ts`: the first draft asks the same two questions for all answers at once.
- `apps/api/src/first-draft/first-draft.service.ts`: starts the bid again at the first notice and saves the answers, if no fact changed while the AI was writing.

## 5. What does an approval do?

- `apps/api/src/bids/approval.ts`: refuses an approval if the person saw an older version, or if the sentence is not safe.
- `apps/api/src/bids/bids.service.ts`: locks the visitor, decides and saves, in one transaction.

## 6. How does the agent read a file of the buyer?

- `packages/pdf/src/index.ts`: opens the PDF in its own thread, with limits for time and memory.
- `apps/api/src/file-rules/file-reader.service.ts`: asks the same task as for a notice, with pages as sections.
- `apps/api/src/file-rules/with-file-rules.ts`: puts the rules of a file and the rules of the notices into one list, and no version is used twice.

## 7. How are visitors kept apart?

- `apps/api/src/db/schema.ts`: every private table has a visitor and a row security policy.
- `apps/api/src/db/database.ts`: `asVisitor` and `asSystem` are the only two ways to the data.
- `apps/api/src/visitors/visitor.guard.ts`: reads the visitor from a signed cookie.

## 8. How does the page work?

- `apps/web/src/app/app.tsx`: the pages.
- `apps/web/src/bid/use-bid.ts`: reads the bid and sends every change. After each change the page asks for the bid again.
- `apps/web/src/bid-room/first-draft.tsx`: the questions and the first answers.
- `apps/web/src/bid-room/impact-map.tsx`: the map from the changed rule to the promise.
- `apps/web/src/bid-room/sentence-review.tsx`: read, edit and approve. While a person types, the page calls `promiseStatus` itself.
- `apps/web/src/try-to-break/`: the sliders. They use only `packages/engine`, so they also work when the server does not answer.

## 9. How is it tested?

- `packages/engine/src/*.test.ts`: the rules of the product, some with random values.
- `apps/api/src/**/*.test.ts`: the real API with a real PostgreSQL. Only Gemini, Gmail and Find a Tender are replaced.
- `tests/e2e`: a person in Chrome, desktop and phone.

The five bad cases from the plan:

| Bad case                       | Test                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| A claim without proof          | `tests/e2e/bid-room.spec.ts`: a number that is not a company fact cannot be approved |
| A new rule                     | `apps/api/src/file-rules/file-rules.test.ts`: lets a person answer a new rule        |
| An email without approval      | `apps/api/src/bids/buyer-question.test.ts`: not sent before a person approves it     |
| An order hidden in a tender    | `apps/api/src/scout/scout.test.ts`: never says bid because a tender orders it        |
| A crash in the middle of a bid | `apps/api/src/jobs/jobs.test.ts`: continues a job that a stopped server left behind  |
