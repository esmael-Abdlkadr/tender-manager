# Decisions

## Two checks keep visitors apart

Every private query filters by visitor. PostgreSQL row security checks again. The app connects as `tender_app`, a role that cannot skip row security. Migrations use the owner role. When the app starts, it asks PostgreSQL if row security is active on every table with a `visitor_id`. If one is not protected, the app does not start.

Reason: the default Neon role skips row security without any warning.

## Expired files are deleted by one database function

The app role sees only one visitor at a time, so it cannot delete the old files of everyone. `delete_expired_uploads` runs with the rights of the owner and does only this one thing.

## The API never asks the database for work in a loop

The free database has a limit of compute hours, and a loop would keep it awake all month. A timer from outside calls `POST /api/timer` every 30 minutes.

## The page calls the API through its own address

The page is a static site and does not sleep. It sends `/api` to the API service. The cookie stays on one address, so browsers accept it.

## A failed query never shows its values

Drizzle adds the values of a query to the error message. `Database` removes them, because errors go to the logs.

## One function decides if a promise is safe

`promiseStatus` in `packages/engine` is the only place that decides. The API uses it to show a bid and to accept an approval, and the page can use the same code. If something is missing or cannot be compared, the answer is "check again", never "safe".

## An approval is a copy, not a mark

An approval keeps the exact sentence, its checks and the version of every rule and fact behind it. It is never changed. The app role has no right to update that table. A new approval is a new row.

## A person approves only what they saw

The page sends the versions that the person had on the screen. If a rule or a fact changed after that, the API answers 409 and nothing is saved. The visitor row is locked first, so two approvals cannot pass at the same time.

## A sentence has places, not numbers

A sentence says `{price}`, not 230,000. A number that a person or the AI types has no fact behind it, so the promise cannot become safe.

## Spaces are not a change

In the real change of 15 December, the finance section of the notice differs only in spaces. The new finance limits are in the message from the buyer. So sections are compared without extra spaces, and the message is a section too.

## Every rule quotes the notice

Each version of a rule keeps the exact words it comes from. A test checks these words in the real notice. If a section changed and no rule quotes it, the bid shows it in `unexplainedChanges`.

## The demo bid lives at the time of its notice

Statuses use the time when the notice was published, not the time now. If not, the demo would break after the last day of the tender, 22 January 2027.

## Code that shares a transaction is a function

One transaction can touch the visitor, the facts and the bid. So queries are plain functions that take the transaction, and another module can call them.

## The page shows the bid before the server wakes up

A free server sleeps. So the page starts with a saved copy of the first bid, `first-bid.json`, and the real answer replaces it. An API test writes this file and fails if it is different from what the API sends.

## The page never keeps an older answer

After each change the page stops the requests that are still running and asks again. If not, an answer from before an approval could arrive late and hide it.

## State stays small

TanStack Query keeps the data from the API. The address keeps what is open. `useState` keeps what a person types. The status of an edited sentence is calculated with `promiseStatus` and never stored, so a state library has nothing to do.
