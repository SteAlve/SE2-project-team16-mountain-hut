# MH-24 - Identify overdue hikers

> As an employee, I want to be alerted when a hiker has not checked in by the
> expected time so that I can assess the situation and initiate the appropriate
> safety procedure.
>
> "If a hiker does not record the end of the hike, after 2 hours from the expected
> return time is considered missing and the system sends a notification, and a new
> notification is sent after each following hour until 6 hours reached. The
> notification is a pop-up on the app web page and an email to the warden."

These Given/When/Then scenarios define end-to-end coverage for YouTrack story
MH-226: the pop-up **Overdue hiker** on the staff pages, the pop-up **Hiker
returned**, the emails to the warden and the three states on **Active hikes**.
They are written so that they can be translated directly into Playwright tests.

The unit and integration tests of MH-24 (PRs #265 and #266) already cover the
alert rules and their boundaries, the complete hourly sequence, the API and its
authorization, the text of the emails, email failures, a hut without a warden and
concurrent checks. These scenarios therefore test only what they cannot: the
running server with its periodic check and its email service, and what the staff
sees in the browser. Registering a hike is covered by MH-20, the list of the
active hikes by MH-21 and finishing a hike by MH-22. They are used here only to
create fixtures or to check what an alert changes. The notifications of late
hikers (MH-26), the emergency details (MH-25) and ending a hike for a hiker
(MH-30) have their own scope.

Left out on purpose: a real restart of the server after hours down (#52 is checked
with a hike already late, Scenario 3), the 6 hours for which a returned hiker is
still shown (integration tests), and the automatic refresh of **Active hikes** on
the 5-minute marks (the MH-21 suite already tests it).

> **Implementation note:** the QA baseline contains the MH-24 mockup (PR #240),
> backend (PR #260), frontend (PR #270), unit tests (PR #265) and integration
> tests (PR #266). No MH-24 work is pending. The MH-23 frontend (PR #279) has
> merged into `dev` and is pending promotion to `qa`: it adds party information
> to the cards of **Active hikes**, a line to **Good to know** and changes to **My
> hikes**. The scenarios do not depend on it, and their assertions are written to
> hold with and without it.

## Requirements and decisions

### Confirmed by the product owner

1. A hiker who does not record the end of the hike is missing 2 hours after the
   expected return. A new notification is sent after each following hour, until 6
   hours are reached. The notification is a pop-up on the web page and an email to
   the warden (story).
2. After a period in which the server was not working or not reachable, a single
   notification is enough (#52).
3. A hike starts and ends at the hut (#64).
4. When a hiker marks a safe arrival after the warden was notified, the
   notifications stop, the hike leaves the active hikes, the warden gets a "hiker
   returned" email and the staff sees a pop-up (#69).

### Team decisions not confirmed by the product owner

See the [mockup](../mockups/overdue-hikers/README.md) and its open questions.

1. The 6 hours are counted from the expected return: alerts at +2, +3, +4, +5 and
   +6 hours.
2. Employees and the warden see the pop-up; hikers and visitors never do.
3. **Close** affects only that browser, and the notification of the next hour is
   shown again. Who logs in after a notification still sees it, once.
4. One dialog lists all the new notifications; these dialogs never stack.
5. **Active hikes** marks each hike as on time, late or overdue.
6. The server checks the hikes periodically; the browser asks at login and every 5
   minutes on the clock.

### Behaviour of the implementation

The scenarios follow the code where the mockup does not say.

1. The server checks at start-up and then every minute. The browser also asks when
   the tab becomes visible again.
2. Returned and overdue hikers are not in the same dialog: the returned ones are
   shown first, then the overdue ones.
3. A dismissed notification is remembered by the browser, not by the user: another
   member of the staff who logs in on the same browser does not see it.
4. A row shows the time of the expected return without its day.
5. **I'm back safely** and **I didn't leave** send the same request: a hike already
   started is completed with both, and only the message to the hiker differs.

## Frontend contract for E2E testability

The implementation may use any component structure, but it must expose the
following observable behaviour to users and Playwright tests.

### Where and who

1. The pop-up can open on every page an **employee** or the **warden** can reach,
   except login and sign-up. It stays mounted across page changes.
2. A **hiker** and a **visitor** never see it, and their browser does not ask for
   the alerts.

### The pop-up of the overdue hikers

1. A dialog named **Overdue hiker** with one row, **Overdue hikers** with more,
   with the text `Not back 2 hours or more after the expected time.`
2. One row (list item) for each hike that is not finished and has alerts: the name
   of the hiker, under it `<destination> · back by HH:MM` (the expected return)
   and on the right `N h late`, from 2 to 5, or `6 h · last alert`. The longest
   delay comes first.
3. Buttons **Close** and **View active hikes**. **View active hikes** is not shown
   on **Active hikes**. **Escape** does what **Close** does.

### The pop-up of a hiker who returned

1. A dialog named **Hiker returned**, with the text `The emergency is solved: you
   can stop any safety procedure you have started.`
2. Rows as above, with `<destination> · back at HH:MM` (the moment the hike was
   ended) and the label `Safe`. The only button is **Close**.
3. When there are both returned and overdue hikes, **Hiker returned** is shown
   first; closing it shows the overdue ones. There is never more than one of
   these dialogs.

### Checks and Close

1. The browser asks for the alerts (`GET /api/staff/hike-alerts`) when a staff
   page is loaded (so at login and at a reload), then every 5 minutes on the
   clock, 5 seconds after :00, :05, :10…, and when the tab becomes visible again.
2. A notification that arrives while the dialog is open is added to it.
3. **Close** hides the notifications shown, in that browser only: the other tabs
   of the browser close them too, and they are not shown again after a reload or a
   new login there. The notification of the next hour is shown.
4. A failed check shows no message and keeps what is shown; the next one tries
   again. A check answered `401` or `403` removes the dialog.

### Active hikes

1. Each card (list item `<name>, hike to <destination>` in the list **Active
   hikes**) has a badge and a return box that say its state:

| Server state | When | Badge | Return box | Colour |
|---|---|---|---|---|
| `ON_TIME` | the expected return has not passed | **On time** | `On time` | green #1F6B3B |
| `LATE` | passed, for less than 2 hours | **Late** | `Late`, then `1 h late` | yellow #855800 |
| `OVERDUE` | 2 hours or more | **Overdue** | `N h late`, at most `6 h late` | red #A3271E |

2. The labels of the return box are drawn in capitals by the style, so tests match
   them case-insensitively. Badge and box can carry the same words: look for each
   one inside its own part of the card.
3. **Good to know** has the lines `Green: on time. Yellow: late. Red: overdue, 2
   hours or more late.`, `A hike starts and ends at the hut. The destination is
   the point it reaches.` and `The list refreshes every 5 minutes (:00, :05,
   :10…). Use Refresh to update it now.` Other stories may add lines.

## Shared constraints

1. The server checks the hikes at start-up and then every minute (one second after
   the minute). An alert is a row of `hike_alert`, raised once for each hike, kind
   and level. A check raises only the level reached at that moment.
2. A hike that has not started, or was finished before it was 2 hours late, never
   has an alert.
3. The warden gets one email for each new level: subject `Overdue hiker: <name>
   (N h late)`, at 6 hours `Last alert: <name> (6 h late)`. All the wardens are
   recipients of the same message; employees and hikers get none.
4. When a hike with alerts is finished, the next check raises a **returned**
   alert. The warden gets `Hiker returned: <name>` if an overdue email had been
   sent for that hike.
5. Days and times are the local time of the hut (`HUT_TIME_ZONE`, default
   `Europe/Rome`).

## Scenario 1: A hike 2 hours late raises the pop-up and the email

**Given**

1. An employee and the warden are logged in, each in its own browser context with
   its own session. Both are on **Slots & tables**, their first check has answered
   and no alert exists.
2. Three hikes of three hikers are then seeded together. All three have started
   and are unfinished: A is expected back 2 hours and 5 minutes ago, B 1 hour ago
   and C in 2 hours.

**When**

1. The test waits for the server to raise the alert of A and to email it.
2. Each browser checks again (the tab becomes visible).

**Then**

1. Both the employee and the warden see **Overdue hiker** with A only: name,
   destination, `back by HH:MM` and `2 h late`, with **Close** and **View active
   hikes**.
2. The page behind is still **Slots & tables**.
3. A has one alert, of level 2; B and C have none.
4. The warden receives one email `Overdue hiker: <name of A> (2 h late)`. The
   employee and A receive none. No email is about B or C.

## Scenario 2: A page left open gets the pop-up at the next 5-minute mark

The clock of the browser is controlled as in the MH-21 suite. It drives only the
timers and the date of the browser: the server and the database keep the real
clock, and the fixtures are derived from the real one.

**Given**

1. `T0` is the real time at the start of the test. Before the first page loads,
   the browser clock is installed (`page.clock.install`) and paused at `T0`
   (`page.clock.pauseAt`). The requests for the alerts are recorded from then on.
2. An employee logs in on **Slots & tables**. The first check has answered with no
   alert and no dialog is shown.
3. An overdue hike is then seeded with its alert.

**When** (up to the mark)

1. The browser clock runs up to one millisecond before `M`, the first instant
   after `T0` that is 5 seconds after :00, :05, :10…

**Then**

1. No new request for the alerts was made and no dialog is shown.

**When** (at the mark)

1. The browser clock runs one millisecond more.

**Then**

1. Exactly one new request is made and, once it has answered, **Overdue hiker**
   opens with the seeded hike.

## Scenario 3: Several overdue hikers, one notification each

**Given**

1. A warden exists. No alert exists. Three unfinished hikes of three hikers are
   seeded together: A expected back 2 hours and 5 minutes ago, B 4 hours and 5
   minutes ago, C 3 days ago.

**When** (first login)

1. The test waits for the server to raise and email the three alerts.
2. An employee logs in.

**Then**

1. The dialog is **Overdue hikers** and lists C (`6 h · last alert`), B (`4 h
   late`) and A (`2 h late`), in this order.
2. A, B and C have exactly one alert each, of level 2, 4 and 6: the missed hours
   are not sent one by one (#52).
3. The warden receives one email for each hike, the one of C with the subject
   `Last alert: <name> (6 h late)`.

**When** (a fourth hiker, with the dialog still open)

1. A hike D, expected back 3 hours and 5 minutes ago, is seeded with its alert and
   the browser checks again.

**Then**

1. D is added to the same dialog, which lists C, B, D and A. There is one dialog.

## Scenario 4: Close stays closed in that browser only

Run the **Close** and the **Escape** variants independently.

**Given**

1. An employee is on **Slots & tables** with the dialog **New table set** open and
   a value typed in it. A second tab of the same browser context is open.
2. The warden is logged in in another context.
3. An overdue hike is seeded with its alert, and both tabs of the employee check.

**When** (dismissal)

1. In the first tab the employee presses **Close** (variant: **Escape**).

**Then**, before any reload

1. The pop-up closes and **New table set** is still open, with the value typed
   unchanged.
2. The pop-up closes in the second tab too.

**When** (same browser)

1. The employee closes **New table set**, reloads, moves to another page and the
   tab becomes visible again.
2. The employee logs out and logs in again in the same browser context.

**Then**

1. The notification is not shown again, either before or after the new login.

**When** (other browsers)

1. The warden's browser checks.
2. The employee logs in from a new browser context.

**Then**

1. The warden still sees the notification: **Close** acts on one browser only.
2. The new browser shows it once: after **Close**, a reload does not show it again.

## Scenario 5: View active hikes opens the list

Run the variants from **Slots & tables**, **Reservations** and the hut page
independently.

**Given**

1. An employee is on the page of the variant; an overdue hike with its alert
   exists.

**When** (first pop-up)

1. The employee presses **View active hikes**.

**Then**

1. The dialog closes and **Active hikes** opens with the overdue hike on it.

**When** (a pop-up on Active hikes)

1. A second overdue hike is seeded with its alert and the browser checks, on
   **Active hikes**.

**Then**

1. The dialog has **Close** and no **View active hikes**.

## Scenario 6: Hikers and visitors are never alerted

Run the hiker, the visitor and the after-logout variants independently. In all of
them the observation window is deterministic: the browser clock is controlled as
in Scenario 2, the requests for the alerts are recorded, the tab becomes visible
again (`visibilitychange`) and the clock then runs 10 minutes, past two polling
marks.

**Given**

1. An overdue hike with its alert belongs to hiker A.
2. In the after-logout variant an employee is logged in, has closed the pop-up and
   has logged out.

**When**

1. Hiker variant: A logs in, opens **My hikes** and moves to the hut page.
   Visitor variant: a visitor opens the hut page. After-logout variant: A logs in
   on the browser the employee has just left.
2. The observation window runs.

**Then**

1. No pop-up is shown.
2. No request for the alerts is made: none at all for the hiker and the visitor,
   none after the logout in the third variant.

## Scenario 7: A new notification every hour, up to 6 hours

Representative levels are enough: the backend tests cover the whole sequence.

**Given**

1. An employee is logged in and a warden exists. One hike is seeded, expected back
   2 hours and 5 minutes ago.
2. The server has raised and emailed its first alert, and the employee has closed
   the first pop-up.

**When** (3 hours late)

1. The test moves departure and expected return 1 hour earlier, waits for the
   alert and its email and makes the browser check.

**Then**

1. The pop-up opens again with `3 h late`, and the warden receives `Overdue hiker:
   <name> (3 h late)`.

**When** (6 hours late)

1. The employee closes the dialog. The test moves the hike 3 hours earlier, waits
   for the alert and its email and makes the browser check.

**Then**

1. The pop-up shows `6 h · last alert`, and the warden receives `Last alert:
   <name> (6 h late)`.

**When** (after the last alert)

1. The employee closes the dialog.
2. The test moves the hike 3 hours earlier still, then seeds a sentinel hike and
   waits for its alert and its email, which proves that a later check has run.
3. The browser checks, and the employee closes the pop-up of the sentinel.

**Then**

1. That pop-up lists the sentinel and not the hike of this scenario, and no pop-up
   remains after it.
2. The hike has no alert and the warden no email beyond those of levels 2, 3 and
   6.
3. On **Active hikes** its card is still **Overdue** with `6 h late`.

## Scenario 8: A failed check is retried

Run the server error and the network failure variants independently. Only the
requests said to fail are intercepted.

**Given**

1. An employee and an overdue hike with its alert exist.
2. The first request for the alerts is set to fail.

**When** (failed first check)

1. The employee logs in.

**Then**

1. There is no dialog and no error message.

**When** (next check)

1. The tab becomes visible again.

**Then**

1. The dialog opens with the hike.

**When** (failed later check)

1. With the dialog open, the next request is made to fail and the tab becomes
   visible again.

**Then**

1. The dialog and its row are still there.

**When** (session removed)

1. The cookies of the context are cleared and the tab becomes visible again, so
   the real server answers `401`.

**Then**

1. The dialog is gone.

## Scenario 9: The hiker ends the hike after the alerts

Run the **I'm back safely** and the **I didn't leave** variants independently.

**Given**

1. A warden exists, an employee is logged in and hiker A is logged in in another
   context.
2. A hike of A is seeded, expected back 2 hours and 5 minutes ago, with no alert.
3. The server has raised its alert, the warden has really received the overdue
   email in Mailpit, and the employee's browser shows **Overdue hiker** with A.

**When** (the hiker ends the hike)

1. A opens **My hikes**, selects **End hike** and the choice of the variant.
2. The test waits for the server to raise the returned alert and to email it, and
   the employee's browser checks.

**Then**

1. The dialog is **Hiker returned** with A: `<destination> · back at HH:MM`, the
   time A ended the hike, and `Safe`. It has **Close** and no **View active
   hikes**. The overdue row of A is gone.
2. The warden receives `Hiker returned: <name>`.

**When** (afterwards)

1. The employee closes the dialog and opens **Active hikes**.
2. Another employee logs in from a new browser context and closes the dialog.

**Then**

1. The hike is not on **Active hikes**.
2. The second employee sees **Hiker returned** for A once, and no overdue pop-up
   for that hike.

**When** (beyond the next threshold)

1. The test moves departure and expected return of the finished hike 1 hour
   earlier, so that 3 hours have passed since the expected return.
2. A sentinel hike is seeded, the test waits for its alert and email, and both
   employees' browsers check.

**Then**

1. The hike of A has no new alert and no new email.
2. The pop-ups list the sentinel only.

## Scenario 10: A hiker back before 2 hours causes nothing

**Given**

1. A hiker has a hike expected back 1 hour ago, with no alert. An employee is
   logged in and a warden exists.

**When**

1. The hiker ends the hike with **I'm back safely**.
2. A sentinel hike is seeded, the test waits for its alert and email, and the
   employee's browser checks.

**Then**

1. The hike of the hiker has no alert of either kind.
2. The pop-up is **Overdue hiker** with the sentinel only, and **Hiker returned**
   is never shown.
3. No email is about this hiker.

## Scenario 11: Returned and overdue hikers at the same time

**Given**

1. An employee exists. These hikes and alerts are seeded together, all marked as
   emailed: hikes A and D, finished, with their overdue and returned alerts (the
   returned alert of D is the newer); unfinished hikes B, expected back 4 hours
   and 5 minutes ago, and C, 2 hours and 5 minutes ago, with their overdue alerts.

**When** (login)

1. The employee logs in.

**Then**

1. There is one dialog, **Hiker returned**, with a row each for D and A, the
   newest first, each with `Safe`.

**When** (first Close)

1. The employee presses **Close**.

**Then**

1. The dialog is **Overdue hikers** with B and C.

**When** (second Close)

1. The employee presses **Close**.

**Then**

1. No dialog remains. At no moment were two of these dialogs open.

## Scenario 12: Active hikes shows on time, late and overdue

**Given**

1. Four unfinished hikes, each with its own hiker and destination: A expected back
   2 hours and 20 minutes ago, with its alert; B 1 hour and 20 minutes ago; C 20
   minutes ago; D in 2 hours.
2. An employee has logged in and closed the pop-up of A.

**When** (first view)

1. The employee opens **Active hikes**.

**Then**

1. The cards are ordered by expected return, the earliest first: A, B, C, D.
2. A shows **Overdue** with `2 h late`, B **Late** with `1 h late`, C **Late**
   with `Late`, D **On time** with `On time`.
3. The background of each badge and the outline of each card are the colour of
   the state.
4. **Good to know** contains the three lines of the contract.
5. A stays marked although its pop-up was closed.

**When** (expected return modified)

1. The test moves A so that it was expected back 40 minutes ago, and the employee
   selects **Refresh**.

**Then**

1. The cards are ordered B, A, C, D.
2. A shows **Late** with `Late`; B, C and D are unchanged.

## Scenario 13: The pop-ups and the states on a phone

**Given**

1. The viewport is 390 × 844 CSS pixels.
2. Four unfinished hikes are seeded: A, overdue, with a long name and destination,
   and B, overdue, both with their alerts; C, late by 20 minutes; D, on time.
3. An employee is logged in.

**When** (the pop-up)

1. The pop-up opens.

**Then**

1. The dialog is horizontally centred, entirely inside the viewport with space on
   both sides; it is not a sheet on the bottom edge.
2. Names, delays and both buttons are readable and reachable by their accessible
   names; long texts wrap and nothing scrolls horizontally.

**When** (Active hikes)

1. The employee selects **View active hikes**.

**Then**

1. A and B are **Overdue**, C is **Late** and D **On time**, with badge and state
   visible on each card.
2. The page does not scroll horizontally.

**When** (a returned hiker)

1. A finished hike E is seeded with its returned alert and the browser checks.

**Then**

1. **Hiker returned** is centred and inside the viewport too, with its row, `Safe`
   and **Close** fully visible.

## Test data and environment

### Configuration and fixtures

1. Use the existing [Playwright configuration](../../e2e/playwright.config.js),
   with its single worker, and the dedicated, migrated PostgreSQL database in
   `E2E_DATABASE_URL`.
2. Reuse the login and fixture patterns of the existing suites, above all
   [MH-21](../../e2e/tests/mh-21-view-active-hikes.spec.js): a random token in
   names, emails and destinations, one hiker for each hike.
3. The pop-up lists every overdue hike of the database. Before each scenario check
   that no unfinished hike of others is 2 hours late and that no alert exists, and
   fail with a clear message otherwise.
4. Seed hikes directly in the database (MH-20 refuses a departure in the past).
   Insert the hikes and alerts of one step in a single transaction, so that the
   running server never sees a hike without its alert.
5. Delete the hikes of the fixture before their users: their alerts are deleted
   with them. Remove only the records and the emails that the test created.

### Time

1. Derive the instants from the real clock of the host, which is the server's, and
   never from the controlled clock of the browser. Keep a margin of at least 5
   minutes from every boundary.
2. Format the expected days and times in `HUT_TIME_ZONE`, and give the browser
   contexts that `timezoneId`.
3. Control the browser clock only for the timers and the polling of the browser
   (Scenarios 2 and 6).

### Real check or seeded alert

1. Scenarios 1, 3, 7, 9 and 10 use the server's own check: wait for `hike_alert`
   and Mailpit with `expect.poll`, with a timeout of at least 75 seconds for each
   check.
2. Set the timeout of a test from the number of checks it waits for, plus a minute
   for the rest: one in Scenarios 1, 3 and 10, three in Scenario 9, four in
   Scenario 7.
3. The other scenarios test the page only and insert the alert rows: with
   `hours_late` equal to the delay of the seeded hike, so that the server's check
   adds nothing, and with `emailed_at` set, so that it sends nothing. A row marked
   as emailed is not a delivered email: assert deliveries only in Mailpit.

### Negative assertions

1. Assert that something was not raised or sent only after a later check has run:
   seed a sentinel hike, 2 hours late, and wait for its alert and its email.
2. Scope those assertions to the hike under test (its rows in `hike_alert`, the
   unique name of its hiker in Mailpit).
3. Before asserting that there is no dialog, wait for the response of the request
   for the alerts.

### Emails, browser and interception

1. The E2E server must send its emails to Mailpit (`SMTP_HOST`, `SMTP_PORT`;
   `MAILPIT_URL` for the test). The mailbox is shared and an alert email goes to
   all the wardens: filter by the unique name of the hiker in the subject, and
   check that the fixture's warden is among the recipients.
2. Make the browser check by loading the page or by dispatching
   `visibilitychange`. Do not use `page.waitForTimeout()`.
3. All the successful flows use the real backend. Intercept requests only to
   simulate the failures of Scenario 8; recording them does not intercept them.
4. Use accessible roles (dialog names, list items, buttons) and stable
   user-facing text, not CSS classes. Read the colours of Scenario 12 with the
   computed style.
5. Set the phone viewport explicitly in Scenario 13 (`page.setViewportSize`).

## Sources

- Official story [MH-24](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-24.md).
- PO answers on [sending notifications (#52)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/52),
  [hike start and end at the hut (#64)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/64)
  and [a missing hiker who completes the hike (#69)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/69).
- [Overdue hikers mockup](../mockups/overdue-hikers/README.md) and
  [emails mockup](../mockups/emails/README.md) (emails 7, 8 and 9).
- Implementation:
  [mockup PR #240](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/240),
  [backend PR #260](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/260),
  [frontend PR #270](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/270),
  [unit tests PR #265](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/265)
  and [integration tests PR #266](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/266).
- The frontend (`StaffHikeAlerts`, `useStaffHikeAlerts`, `scheduleHikeRefresh`,
  `ActiveHikeCard`, `ActiveHikesPage`) and the backend
  (`usecases/checkOverdueHikes.js`, `usecases/listHikeAlerts.js`,
  `domain/overdueHike.js`, `dao/hikeAlerts.js`, `scheduler.js`).
- [OpenAPI](../openapi.json) (`GET /api/staff/hike-alerts`,
  `GET /api/staff/hikes/active`) and [architecture](../architecture.md) (Overdue
  hikes).
- Existing E2E definitions for [MH-20](MH-20-register-a-hike-e2e-scenarios.md),
  [MH-21](MH-21-view-active-hikes-e2e-scenarios.md) and
  [MH-22](MH-22-confirm-safe-arrival-e2e-scenarios.md), and their Playwright specs
  [MH-20](../../e2e/tests/mh-20-register-a-hike.spec.js),
  [MH-21](../../e2e/tests/mh-21-view-active-hikes.spec.js) and
  [MH-22](../../e2e/tests/mh-22-confirm-safe-arrival.spec.js).
- [E2E environment setup](../../README.md),
  [Playwright configuration](../../e2e/playwright.config.js),
  [server launcher](../../e2e/start-server.js) and
  [CI workflow](../../.github/workflows/ci.yml).
