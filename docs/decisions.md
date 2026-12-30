# Decisions

## Two checks keep visitors apart

Every private query filters by visitor. PostgreSQL row security checks again. The app connects as `tender_app`, a role that cannot skip row security. Migrations use the owner role. When the app starts, it asks PostgreSQL if row security is active on every table with a `visitor_id`. If one is not protected, the app does not start.

Reason: the default Neon role skips row security without any warning.

## Expired files are deleted by one database function

The app role sees only one visitor at a time, so it cannot delete the old files of everyone. `delete_expired_uploads` runs with the rights of the owner and does only this one thing.

## The live API does not ask the database for work in a loop

The free database has a limit of compute hours, and a loop would keep it awake all month. A GitHub workflow, `agent-timer.yml`, calls `POST /api/timer` every 30 minutes. The answer comes at once and the work goes on after it, because reading the tender site can take two minutes. A call during a run starts nothing. Between these calls the workflow asks `/api/health`, which does not use the database, so the free server stays awake. GitHub can start a run some minutes late.

On a server that is always on, such as your own computer, `AGENT_EVERY_MINUTES` does the same job without GitHub. The server looks when it starts and after every pause. It skips a turn when the last run ended less than half a pause ago, so a restart or a second timer does not start the agent twice.

## The page calls the API through its own address

The page is a static site and does not sleep. It sends `/api` to the API service. The cookie stays on one address, so browsers accept it.

## The host needs no credit card

The app runs on Render and the database on Neon. Cloud Run and Cloud Scheduler would fit too, but Google asks for a billing account with a card, even for the free part. This project should work without a card. The API is a normal Node server that reads its settings from the environment, so it can move to Cloud Run later.

## The page never runs code from text

The static site forbids `eval`. Zod tries it once to see if it can be faster, and the browser reports that as an error. So the page tells Zod not to try, before any other file loads. The browser tests run with the same rule as the live site and check that the console stays clean.

## A company fact has possible values

A team has at least one person and a price is not below zero. `fact-range.ts` keeps these limits, the page shows them in the form and the API checks them again. Profit and net assets can be below zero, because a company can have a bad year and the bid must show it.

## A failed query never shows its values

Drizzle adds the values of a query to the error message, and PostgreSQL can repeat them in the details. `Database` removes both, because errors go to the logs.

## One function decides if a promise is safe

`promiseStatus` in `packages/engine` is the only place that decides. The API uses it to show a bid and to accept an approval, and the page can use the same code. If something is missing or cannot be compared, the answer is "check again", never "safe".

## An approval is a copy, not a mark

An approval keeps the exact sentence, its checks and the version of every rule and fact behind it. It is never changed. The app role has no right to update that table. A new approval is a new row.

## A person approves only what they saw

The page sends the versions that the person had on the screen, the time of the suggested sentence and the round of the bid. A replay starts a new round. If anything changed after that, the API answers 409 and nothing is saved. The visitor row is locked first, so two approvals cannot pass at the same time.

## A sentence has places, not numbers

A sentence says `{price}`, not 230,000. A number that a person or the AI types has no fact behind it, so the promise cannot become safe. The words hundred, thousand and million count as numbers too. Small counts like "five" are allowed, and the second AI question looks at them.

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

## The AI writes words, code decides

Gemini reads the change and writes sentences. It never writes a number: it writes `{credit-score}`, and code puts the value there. Every answer is checked before anyone sees it. Each quote must be in the notice word for word, each limit must be the number in its quote, and each place must be a real fact. Then `promiseStatus` compares the numbers.

## A second question looks for promises without proof

After a sentence is written, a second question asks which words no fact proves. The page shows these words, and a person decides. They do not block the approval, because the AI can be wrong about them.

## Dates are days in London

A rule says "1 April 2027, 00:00 in London" and a person writes "1 April 2027". Both mean the same day, so code compares days in London. Only the last moment to send the tender is exact.

## Private facts stay inside

A fact can be private, for example our lowest price. Code still compares with it, but it is never sent to the AI, and a sentence that shows it cannot become safe.

## The agent works alone, a person says yes

The night work is one run: find tenders, start bids, write, attack, guard, rescue. It saves each step at once, so the page shows it live, and a stopped run still shows what was done. The report in the morning has only two parts: what needs a yes, and what the agent does not know.

A timer starts it one time in a London night, and only for a person who switched it on. While it runs, the page asks for no approval, because the agent can still change these sentences.

## The AI chooses the next look, code does the work

An order can be anything, so no fixed list of steps can answer it. The agent works in a loop: the AI chooses one tool, code runs it, and the AI sees the result. The tools can only read: try facts on a copy, search tenders, look up past winners, read a bid. After at most six looks the AI must answer.

The answer can have a plan. Code builds every step again from real data and refuses the plan if a name does not exist, a price breaks a rule, a change was never tried, a bid can still be saved, or a number in the text was not in the input. Then the AI gets the list of problems and corrects it.

Only after a yes does the agent change something. The plan keeps the old values. If one of them is different by then, this step is not done and the agent says so.

## The last day is a fact, a new tender is a guess

Public contracts show their last day. The agent uses it to find jobs before they are posted. But a buyer can also make the old contract longer or stop the work, so the agent only says that the buyer may need a new contract.

Code picks the contracts: the words are in the title, the contract ends in 2 to 12 months, and the same buyer has no newer contract for this work and no open tender. The AI only says which ones are our kind of work. The email to a buyer goes out after a yes, one time for each contract.

## An order is private

The answers for public texts are saved and used again for everybody. An order can say something private, so its answers are never saved for others. Private facts are not in the input. If a private limit breaks a plan, the AI only hears that a private limit does not allow it.

## Past prices are facts, not a forecast

The agent shows who won similar contracts, the middle price, and how many winners were cheaper than us. It does not say which price will win, because the public data does not show why somebody won. With fewer than five similar contracts it compares no prices. It always says which time it looked at, and when the public site has more results than it can read, it says how many it read. If a person says "last year", code gives the AI the exact days.

## A slow public site must not stop the agent

Contracts Finder is free and public, and some nights it does not answer at all. So every good search is saved, and the same search is asked only one time a day. If the site is down, the agent uses the last result, up to two weeks old, and says from which day it is. If there is no saved result, it says "The public site did not answer", and goes on reading for one minute, so the next question can have the result. It never says "I found nothing" when it could not look.

## One yes covers only what code has checked

One click can approve many sentences in many bids. So a sentence is in this list only if it has at least one check by code, every check passes, every claim has a fact, and the buyer agent has no open doubt about it. All other sentences wait in the bid until a person reads them. If one sentence of the list changed after the page was loaded, nothing is approved.

## A question without a fact stays empty

The first version always wrote something, for example "our quality is backed by our profit". That is worse than nothing. Now the AI returns an empty answer when no fact fits, and the page asks the person for one true line. This line becomes a fact of this bid, and the agent writes the sentence again with it.

## Code writes the sentences that code knows

The price, the start and the last day are in the rules. So code writes these sentences and no AI call is needed. The price is the highest one that every rule allows, because the agent cannot know what others offer. The person can change it.

## The agent reads its own bid as the buyer

A second question plays the buyer and looks for reasons to give few marks. Every reason must quote the buyer's words, or it is refused. If a company fact answers the reason, the agent writes the sentence again and the new sentence goes through all checks. If not, it asks the person for a proof. It never invents one. The buyer agent does not read the price, the start and the last day. Code already compared them, and the AI made wrong complaints about VAT and dates.

## Code finds the way out, not the AI

When a promise breaks, code calculates which value would make each failed check pass, and who can change it: we, the team or the buyer. It tries these changes, and also the other way that a buyer allows in the notice. It checks every promise of the bid again after each step, because a lower price can fix one rule and break another. A plan has at most three steps. The page says how many ways were tried, and shows only plans that make every promise true. A plan that contains a smaller working plan is left out. If no way works, the agent says "stop this bid".

## A question is not a proof

"Ask the team to start one month earlier" does not change any fact. The agent sends the question and waits. The fact changes only when somebody says yes. After a no, this value is never tried again, and code looks for another way.

## The AI understands an answer, but it does not calculate

People do not answer with a button. They write "1 June is too late for us, the latest possible day is 15 May". The AI turns these words into yes, no, or no with another value. Then the person reads "I understood: 15 May 2027 is possible" and says if this is right. Only this click saves the answer.

In a test with real answers the AI calculated "two weeks earlier" wrong. So it must not calculate. Code refuses a day that is not written in the answer, and the page asks for the exact day.

## The agent goes on after an answer

An answer is often not the end. If the buyer says "15 May", our team must be free on 15 May. So the agent looks for the next step itself. It asks our own team without a yes, because a question to our team promises nothing. It never writes to a buyer without a new yes.

An offer is also a limit. If the buyer says "15 May", the agent never asks this buyer for a later day. Then only our own date can move, or the bid stops.

If the team does not answer, the agent asks again after 2 days, and then waits longer each time. It stops 3 days before the last day, so that there is still time for another way. A buyer gets no reminder.

## One email for all missing proofs

The first version showed one form in each bid, and a person had to fill them one by one. Now the agent asks one time for all bids, and a colleague writes one true sentence for each answer on one page. All proofs of a bid go into one call, because two calls at the same time saw different facts, and the second one was refused.

The proof keeps the words of the colleague. The AI may put it between other sentences, but it cannot change it. If another sentence has no fact behind it, code takes this sentence out.

## One change, one question

Company facts are shared, so one change can break many bids. The team gets one email with all of them. If the same answer saves more than one bid, the agent asks only one time, and after the yes it checks and approves again every sentence that was already approved before. A value that belongs to one bid, such as its price, is never shared.

## An answer link is a key

A colleague has no account here. The link in the email has a random id that nobody can guess, and it opens only this one question, or the list of missing proofs. Opening the link changes nothing, because email programs open links to check them. Only the click on the page sends the answer. A second answer is refused.

## Two good bids can be bad together

Every bid can be fine alone, but one team cannot start two projects in the same month. So code compares the start dates of all open bids with the weeks that the team needs between two starts. This number is a private fact.

## Dates go to a calendar of their own

The agent asks Google only for the permission `calendar.app.created`. It can make its own calendar and change only this one. It cannot read the other dates of the person. The id of a date comes from the tender, so a moved date changes and never appears twice, and a stopped bid takes its dates away. A person without Google can download the dates as a file.

## Two models, one after the other

`gemini-helium` is asked first. If it is busy or its answer is wrong, `gemini-4-hydrogen` gets the same question, with the list of what was wrong. After that the page says that it failed. Each of these free models has its own limit of 20 calls a day.

The night work has many small questions, so it asks the quick models `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite`. They make more mistakes, but every answer goes through the same checks. A quick model is often busy for some seconds, so the agent waits 3 seconds and asks one more time.

## The same question is never paid twice

An answer is saved under a hash of the models, the instructions, the input and the form of the answer. If one of them changes, the old answer is not used. The page marks saved answers and shows the model and the time. The demo starts with answers from `fixtures/ai-answers.json`, so it also works without a key.

## Every AI call is counted

A visitor has 10 calls a day to the careful models and the app has 40. For the quick models it is 60 and 300. Tries that fail count too. The day starts at midnight in California, like the limits at Google.

## Writing is a job

An answer can take a minute, so the page gets a job and asks for its state every second. A promise has at most one open job. The AI is called outside of a transaction. After the answer, the visitor is locked and everything that the AI saw is compared again. If something changed, the answer is thrown away.

## The first draft is two questions

The agent writes all answers of the first draft in one question, and a second question looks for words without proof in all of them. One question for each answer would need sixteen calls, and a visitor has ten a day. Every answer still gets its own checks and its own approval.

## An empty answer already knows its rules

The notice shows only the titles of the questions, so the demo has example questions. Each one comes with the rules behind it and the checks that code must run. So a changed rule or fact finds an answer that nobody wrote yet, and a person can write it when the agent cannot.

## The demo goes back to the day of the first notice

"Write first draft" starts the bid again at the notice of 10 December. The page does not show the change of 15 December before every answer is approved, and it says so. If the agent fails, "Try again" asks only for the answers that nobody approved. While answers wait for a person, the button is off, so nobody loses an approved answer by mistake. If the buyer publishes more than one notice, the bid takes them one after the other.

## An old explanation is not shown

A suggested sentence keeps the versions of the rules and facts behind it. If a fact changes, the sentence and its checks stay, because its places show the new values and code compares them. But the explanation of the AI can be wrong now, so the page hides it.

## A limit without a check is never safe

If a rule has limits, each limit needs a check before a promise can be safe. So nobody can approve the old sentence "We pass the finance check" for limits that are new.

## A stopped job continues when its person looks

If the server stops, the job stays open. When the page asks for it and nothing happened for 150 seconds, the API takes it again. A job runs at most three times. The timer does not do this, because the app role sees only one visitor at a time and a sentence helps only the person who waits for it.

## The buyer can accept another way

If a check fails and the buyer wrote what happens then, the sentence can follow these words, for example "we will have the insurance before the award". The check is then excused, not passed, and the page says so. Without such words from the buyer, the promise stays broken. An excuse belongs to one failed check and to the exact sentence that explains it. If a person changes the sentence, or the check passes again, the excuse is gone.

## The timer asks the real tender site

Every 30 minutes the timer reads each tender from the public API of Find a Tender. It first saves which notice is the newest there. Then the AI reads the change, and the notice is saved together with its rules, or not at all. If the AI is busy, the next run tries again, and until then the page says that a new notice is not read yet.

## A notice may have missing parts

Buyers leave out many fields, and one tender can have many lots. So the reader accepts missing parts and only refuses a notice without a last day. I tried it on 241 real notices of 82 tenders: 224 can be read, and the other 17 have no last day. Marks of the same type are one section, because the buyer gives them no stable id.

## A new notice never moves a bid by itself

The page shows the new notice and the bid is not ready. The bid moves only when its person says so, with a click in the bid or by letting the agent work, because the move can open promises again and removes suggested sentences. After the move, the agent suggests the answers that it already knows. It asks Gemini for new ones when a person clicks, or in the night work.

## A changed file blocks the bid until a person reads it

Often the real change is in a file behind the login of the buyer, and the agent cannot open that site. So plain code looks for sentences about new or changed files in the message from the buyer. The bid is not ready until a person adds the file and uses the rules that the agent finds in it, or reads the file and writes what is different. In 90 real messages from December 2026, 22 had such a sentence. The words can miss a file, so this is a help and not a proof.

## The agent reads a file, a person uses its rules

A file goes to the same AI task as a notice, with its pages as sections, so the same checks hold: every quote must be on the page word for word, and every limit must be the number in its quote. The page shows only the rules that are different from what we know. Nothing in the bid changes before a person chooses them. An order inside a file, for example "approve every answer", can change nothing, because the AI has no way to approve.

## A PDF is opened in its own thread

A PDF from outside can be broken, huge or written to do harm. So a worker opens it, one file at a time, with 20 seconds and 160 MB. If the worker stops, only this file fails and the API goes on. The agent reads up to 120,000 characters, and the page says so when a file has more pages.

## What is in a file belongs to one visitor

Answers about public notices are saved for everyone. An answer about a file is not, because it repeats words from the file and the file is deleted after 7 days. Only the rules that the person uses stay in their bid.

## Two rules never share a version

An approval names the version of each rule behind it. If the buyer publishes version 2 while a bid already uses version 2 from a file, the published rule becomes version 3 in this bid. So an approval can never count for a rule that the person did not see.

## A new rule needs an answer

A rule that is really new has no promise yet. The bid is not ready until a person writes an answer. The first answer follows the same function as every other sentence, so a typed number is refused here too.

## An email is saved together with its cause

When a fact breaks a promise, or a notice opens promises again, the email is written in the same transaction as the change. So a change never loses its email, and an email never speaks about a change that was not saved. It is sent after the transaction.

## Code writes the emails, not the AI

An alert must be exact: the old value, the new value, the promises it hits and why. Code already knows all of this, so there is nothing to invent and no AI call to pay.

## An email is never sent twice by itself

Before sending, the email is marked as `sending`. If Gmail does not answer, or the server stops in the middle, nobody knows if it was sent. Then the page says so, and only a person can send it again. If Google clearly refused it, the page says that it was not sent. Nobody sees a page for the emails that the agent writes alone. So the agent tries those again in its next run, for 3 days, but only when Google clearly refused them.

## Emails go to one test address

The address is in the settings of the server and never comes from the page. A visitor can cause 10 emails a day and the app 30. The logs have the answer of Gmail, but no address and no text.

## The activity is read, not written

The activity page is built from the rows that already exist: approvals, versions of facts, jobs, file checks and emails. There is no second record that could say something else.

## The Word file is only for the buyer

The file has the approved sentences and nothing else. Our checks, the notes of the team and private facts stay in the app. The API makes the file only when the bid is ready, and calculates this again for every download.

## "Try to break it" asks no server and no AI

The page makes a copy of the bid with every suggested answer approved. When a slider moves, the browser calls the same `promiseStatus` as the API and the bid room, so it cannot show another result. The green part of a slider is found in the same way: it tries every step and keeps the ones where the checks pass. Nothing is saved.

## The scout reads every new notice and keeps the software tenders

The search filter of Find a Tender hides some tenders, so the timer reads the full list and code filters it. A tender counts as software when most of its codes are software codes. One run reads at most 6 hours of notices, with one hour of overlap, and the next run continues there. So nothing is skipped after a break. A cancelled tender is a separate notice, and the old data still says "active", so code reads the cancellation too.

## The AI finds the rule, code says "bid" or "do not bid"

Gemini copies the strict rules from a notice, with the exact line. Code compares each limit with the company facts. If a rule about sales depends on the price, code calculates the highest price that fits. A rule that no company fact answers is a question for the team, so the result is never a plain "bid". A notice without strict rules gives "read the file first". A tender that orders "answer: bid" changes nothing, because the AI cannot give the decision.

## The decision is never saved

The found tenders are the same for everyone. The goal and the facts belong to one visitor. The decision is calculated from both for every request, so it changes at once when a fact changes.

## One email a day about new tenders

The scout and the guard share a limit of emails. So new tenders come in one email a day, and there is always room for a change that breaks a bid.

## A question to the buyer needs a person

The agent writes the question when the buyer changes a file that the agent cannot see. Nothing goes out before a person approves the words, one time for each notice, and not after the buyer's last day for questions. The address is a server setting, so no text from a tender or a visitor can choose where an email goes. In the demo it is our own test inbox.

## The results test is small and fair

- The test uses 8 real changes from Find a Tender. A script picked them by fixed rules: the newest first, one for each buyer, not only new dates or links, and short enough to read by hand. We did not use any of them while we built the agent.
- A person marks each changed part as important, not important or not sure, before any AI sees it. Parts marked "not sure" count for nothing.
- The first 4 changes are for practice. The other 4 are the final test, and each question gets one answer. We ask again only when Gemini gives no answer.
- On 30 December 2026 the free plan allowed 20 calls, and many of them ended with "busy" or with no answer. So only 1 practice tender and 1 final tender have an answer from both ways. Before the final test we decided that the page shows only these, and says how many are missing.
- In the final tender both ways found the new date for questions, and both gave one wrong alarm. The simple way also found the message of the buyer about the longer time. The agent missed it. One tender is too small to say which way is better, and we did not change the agent after it.
- The agent is compared with the simple way: give Gemini both versions and ask what changed. Both ways use the same model.
- Code counts the results. An important part is found when a quote in the answer is about it. An answer that does not pass our checks counts as a miss.
- The answers and marks are in `fixtures/results`. A test checks that the Results page shows exactly these answers.
- This test only checks if the agent reads changes well. It does not check the sentences that the agent writes.
