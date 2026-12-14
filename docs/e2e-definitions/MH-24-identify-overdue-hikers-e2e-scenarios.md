# MH-24 - Identify overdue hikers

> As an employee, I want to be alerted when a hiker has not checked in by the
> expected time so that I can assess the situation and initiate the appropriate
> safety procedure.
>
> "If a hiker does not record the end of the hike, after 2 hours from the expected
> return time is considered missing and the system sends a notification, and a new
> notification is sent after each following hour until 6 hours reached. The
> notification is a pop-up on the app web page and an email to the warden."

These Given/When/Then scenarios define end-to-end coverage for the alerts about
the hikes that are not back: the pop-up **Overdue hiker** on the staff pages, the
pop-up **Hiker returned**, the emails to the warden and the three states on
**Active hikes**. They are written so that they can be translated directly into
Playwright tests.

PO clarification #52 says that after a period in which the server was not working
or not reachable a single notification is enough. PO clarification #69 (in the
story) says that when a hiker marks a safe arrival after the warden was notified,
the notifications stop, the hike leaves the active hikes, the warden gets a
"hiker returned" email and the staff sees a pop-up. The 6 hours counted from the
expected return (alerts at +2, +3, +4, +5 and +6 hours), who sees the pop-up,
what **Close** does, the three states and the moments of the checks are team
decisions that the product owner has not confirmed yet (see the
[mockup](../mockups/overdue-hikers/README.md) and its open questions).

The unit and integration tests of MH-24 (PRs #265 and #266) already cover the
alert rules and their boundaries, the API and its authorization, the text of the
emails, email failures, a hut without a warden and concurrent checks. These
scenarios therefore test only what they cannot: the running server with its
periodic check and its email service, and what the staff sees in the browser.
Registering a hike is covered by MH-20, the list of the active hikes by MH-21 and
finishing a hike by MH-22. They are used here only to create fixtures or to check
what an alert changes. The notifications of late hikers (MH-26), the emergency
details (MH-25) and ending a hike for a hiker (MH-30) have their own scope.

Left out on purpose: a real restart of the server after hours down (#52 is checked
with a hike already late, Scenario 3), the 6 hours for which a returned hiker is
still shown (integration tests), and the automatic refresh of **Active hikes** on
the 5-minute marks (the MH-21 suite already tests it).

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

1. The browser asks for the alerts when the staff page is loaded (so at login and
   at a reload), then every 5 minutes on the clock, 5 seconds after :00, :05,
   :10…, and when the tab becomes visible again.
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
   :10…). Use Refresh to update it now.`

## Shared constraints

1. The server checks the hikes at start-up and then every minute (one second after
   the minute). An alert is a row of `hike_alert`, raised once for each hike and
   level. A check raises only the level reached at that moment.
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

1. An employee is logged in on **Slots & tables**, and the warden is logged in in
   another context. No alert exists.
2. Three hikes of three hikers are seeded: A started, unfinished and expected back
   2 hours and 5 minutes ago; B expected back 1 hour ago; C expected back in 2
   hours.

**When**

1. The test waits for the server to raise the alert of A.
2. Each browser checks again (the tab becomes visible).

**Then**

1. Both the employee and the warden see **Overdue hiker** with A only: name,
   destination, `back by HH:MM` and `2 h late`, with **Close** and **View active
   hikes**.
2. The page behind is still **Slots & tables**.
3. The warden receives one email `Overdue hiker: <name of A> (2 h late)`. The
   employee and A receive none. No email is about B or C.

## Scenario 2: A page left open gets the pop-up at the next 5-minute mark

**Given**

1. The browser clock is controlled (`page.clock`), installed before the page
   loads. An employee is logged in on **Slots & tables** and no alert exists.
2. After the first check, an overdue hike with its alert is seeded.

**When**

1. The browser clock runs up to one millisecond before the next mark (:00, :05…
   plus 5 seconds).
2. It runs one millisecond more.

**Then**

1. Before the mark no request for the alerts is made and no dialog is shown.
2. At the mark exactly one request is made and **Overdue hiker** opens.

## Scenario 3: Several overdue hikers, one notification each

**Given**

1. A warden exists. No alert exists. Three unfinished hikes of three hikers are
   seeded at the same time: A expected back 2 hours and 5 minutes ago, B 4 hours
   and 5 minutes ago, C 3 days ago.

**When**

1. The test waits for the server to raise the three alerts.
2. An employee logs in.

**Then**

1. The dialog is **Overdue hikers** and lists C (`6 h · last alert`), B (`4 h
   late`) and A (`2 h late`), in this order.
2. B has exactly one alert, of level 4, and C exactly one, of level 6: the missed
   hours are not sent one by one (#52). The warden receives one email for each
   hike, the one of C with the subject `Last alert: <name> (6 h late)`.
3. With the dialog still open, a fourth overdue hike with its alert is seeded and
   the browser checks again: it is added to the same dialog, which now has four
   rows. There is one dialog.

## Scenario 4: Close stays closed in that browser only

**Given**

1. An employee is on **Slots & tables** with the dialog **New table set** open and
   a value typed in it. The warden is logged in in another context. A second tab of
   the employee's browser is open.
2. An overdue hike with its alert is seeded, and the employee's two tabs check.

**When**

1. The employee presses **Close** (second variant: **Escape**).
2. The employee reloads, moves to another page and checks again.
3. The warden's browser checks.
4. The employee logs in from a new browser, presses **Close** and reloads.

**Then**

1. The pop-up closes and **New table set** is still open with the value typed.
2. The pop-up closes in the other tab of the employee too.
3. The employee does not see that notification again.
4. The warden still sees it: **Close** acts on one browser only.
5. The new browser shows the notification once: after **Close**, the reload does
   not show it again.

## Scenario 5: View active hikes opens the list

**Given**

1. An employee is on **Slots & tables** (other variants: **Reservations** and the
   hut page); an overdue hike with its alert exists.

**When**

1. The employee presses **View active hikes**.
2. A second overdue hike with its alert is seeded and the browser checks, on
   **Active hikes**.

**Then**

1. The dialog closes and **Active hikes** opens with the overdue hike on it.
2. The second dialog has **Close** and no **View active hikes**.

## Scenario 6: Hikers and visitors are never alerted

**Given**

1. An overdue hike with its alert belongs to hiker A.

**When**

1. A opens **My hikes** and moves to other pages, and the tab becomes visible
   again. A visitor opens the hut page.

**Then**

1. Neither sees a pop-up.
2. Neither browser requests `/api/staff/hike-alerts`.
3. In a second variant an employee closes the pop-up, logs out, and A logs in on
   the same browser: no pop-up and no further request.

## Scenario 7: A new notification every hour, up to 6 hours

**Given**

1. An employee is logged in and a warden exists. One hike is seeded, expected back
   2 hours and 5 minutes ago. Its first pop-up is closed and its email received.

**When**

1. The test moves departure and expected return one hour earlier, so the hike is
   3 hours late, waits for the alert and makes the browser check.
2. The employee closes the dialog; the test moves the hike to 6 hours late, waits
   and checks again.
3. After the last alert, the hike is moved 3 hours earlier still.

**Then**

1. At 3 hours the pop-up opens again with `3 h late`, and the warden receives
   `Overdue hiker: <name> (3 h late)`.
2. At 6 hours it opens with `6 h · last alert`, and the warden receives `Last
   alert: <name> (6 h late)`.
3. After that no new alert, pop-up or email is raised for the hike, although a
   check has run (see *Negative checks* in the test data).
4. The hike is still on **Active hikes** with `6 h late`.

## Scenario 8: A failed check is retried

**Given**

1. An employee is logged in and an overdue hike with its alert exists.
2. The first request for the alerts fails (server error; second variant: network
   failure).

**When**

1. The page loads, then the tab becomes visible again.
2. With the dialog open, the next request fails.
3. The session of the employee is removed and the browser checks.

**Then**

1. After the failed first check there is no dialog and no error message; after the
   second the dialog opens.
2. After the failed later check the dialog and its row are still there.
3. After the `401` the dialog is gone.

## Scenario 9: The hiker ends the hike after the alerts

**Given**

1. An employee is logged in with the pop-up of hiker A's overdue hike open, and a
   warden exists. The alert of the hike is already emailed.
2. A is logged in in another context.
3. In a second variant A selects **I didn't leave** instead of **I'm back safely**:
   the outcomes are the same.

**When**

1. A opens **My hikes**, selects **End hike** and **I'm back safely**.
2. The test waits for the server to raise the returned alert, and the employee's
   browser checks.

**Then**

1. The dialog is **Hiker returned** with A: `<destination> · back at HH:MM`, the
   time A ended the hike, and `Safe`. It has **Close** and no **View active
   hikes**. The overdue row of A is gone.
2. The warden receives `Hiker returned: <name>`, and no further overdue email.
3. After **Close** and **Refresh**, the hike is no longer on **Active hikes**.
4. An employee who logs in afterwards sees **Hiker returned** once, and no
   overdue pop-up for that hike.

## Scenario 10: A hiker back before 2 hours causes nothing

**Given**

1. A hiker has a hike expected back 1 hour ago, with no alert. An employee is
   logged in and a warden exists.

**When**

1. The hiker ends the hike.
2. The test waits for a check to run, and the employee's browser checks.

**Then**

1. The hike has no alert of either kind.
2. No pop-up and no email is about this hiker.

## Scenario 11: Returned and overdue hikers at the same time

**Given**

1. Seeded alerts: returned alerts for hikes A and D (finished; D's alert is the
   newer) and overdue alerts for hikes B and C.

**When**

1. An employee logs in, reads the dialog and presses **Close**, then **Close**
   again.

**Then**

1. First one dialog **Hiker returned** with a row each for D and A, the newest
   first, each with `Safe`.
2. Then **Overdue hikers** with B and C.
3. Then no dialog. At no moment are two of these dialogs open.

## Scenario 12: Active hikes shows on time, late and overdue

**Given**

1. An employee is logged in. Four unfinished hikes are seeded, expected back: in 2
   hours, 20 minutes ago, 1 hour and 20 minutes ago, 2 hours and 20 minutes ago.
   The alert of the last one is already closed in this browser.

**When**

1. The employee opens **Active hikes**.
2. The first hike is moved so that its return was 20 minutes ago, and the
   employee selects **Refresh**.

**Then**

1. The cards are ordered by expected return, the soonest first: overdue, late 1
   hour, late, on time.
2. They show **Overdue** with `2 h late`, **Late** with `1 h late`, **Late** with
   `Late`, **On time** with `On time`.
3. The background of each badge and the outline of each card are the colour of
   the state.
4. **Good to know** has the three lines of the contract.
5. After **Refresh** the first hike is **Late**.
6. The overdue card stays marked although its pop-up was closed.

## Scenario 13: The pop-ups and the states on a phone

**Given**

1. The viewport is 390 × 844 CSS pixels. An employee is logged in. Two overdue
   hikes with alerts exist, one with a long name and destination.

**When**

1. The pop-up opens, the employee selects **View active hikes**.
2. A returned alert is seeded for a third hike and the browser checks.

**Then**

1. The dialog is in the middle of the screen, inside the viewport, with about 16
   CSS pixels on each side; it is not a sheet on the bottom edge.
2. Every row, its delay and both buttons are fully visible and can be pressed;
   long texts wrap without horizontal scrolling.
3. On **Active hikes** the badge and the state of each card are visible, and the
   page does not scroll horizontally.
4. **Hiker returned** is in the middle of the screen too, with its row, `Safe`
   and **Close** fully visible.

## Test data and environment

1. Use the dedicated, migrated PostgreSQL database in `E2E_DATABASE_URL` and the
   login and fixture patterns of the existing suites (MH-20, MH-21, MH-22).
   Create hikers, employees and wardens with unique names and emails. Delete the
   hikes of the fixture before their users: their alerts are deleted with them.
2. The pop-up lists every overdue hike of the database. Before each scenario check
   that no unfinished hike of others is 2 hours late and that no alert exists, and
   fail with a clear message otherwise, as the MH-21 suite does.
3. Seed hikes directly in the database (MH-20 refuses a departure in the past),
   with instants relative to now, one hiker for each hike and a unique
   destination. Keep a margin of at least 5 minutes from every boundary.
4. **Real check or seeded alert.** Scenarios 1, 3, 7, 9 (the returned alert) and
   10 use the server's own check: poll `hike_alert` with `expect.poll` and a
   timeout of at least 75 seconds, and raise the timeout of the test accordingly.
   The other scenarios test the page only, so they insert the alert rows: with
   `hours_late` equal to the delay of the seeded hike, so that the server's check
   adds nothing, and with `emailed_at` set, so that it sends nothing. In Scenario
   9 the overdue alert is inserted in the same way and the returned one is raised
   by the server.
5. **Negative checks.** To prove that a check has run without raising something,
   seed afterwards a second "sentinel" overdue hike and wait for its alert and its
   email. A run that sees the sentinel has also seen what was there before it.
6. Make the browser check by loading the page or by dispatching
   `visibilitychange`; control the browser clock only in Scenario 2. Wait for the
   response of `GET /api/staff/hike-alerts` before asserting that there is no
   dialog. Do not use `page.waitForTimeout()`.
7. The E2E server must send its emails to Mailpit (`SMTP_HOST`, `SMTP_PORT`;
   `MAILPIT_URL` for the test). The mailbox is shared and an alert email goes to
   all the wardens: filter by the unique name of the hiker in the subject, and
   check that the fixture's warden is among the recipients.
8. Use accessible roles (dialog names, list items, buttons) and stable
   user-facing text, not CSS classes. Read the colours of Scenario 12 with the
   computed style.
9. Set the phone viewport explicitly in Scenario 13 (`page.setViewportSize`).

## Points to confirm

1. **A shared computer.** **Close** is remembered by the browser, not by the user:
   after an employee closes a notification, a warden who logs in on the same
   browser does not see it. The mockup says both that **Close** affects only that
   browser and that who logs in after a notification still sees it once.
2. **The day is missing.** A row says `back by HH:MM`: for a hike one or more days
   late it looks like a time of today.
3. **Two dialogs in a row.** The mockup says that one dialog lists all the new
   notifications; the code shows the returned hikers and then the overdue ones.
   Scenario 11 follows the code.
4. **Open questions of the mockup for the product owner:** from when the 6 hours
   are counted, who sees the pop-ups, whether a late login still sees them,
   whether someone can stop the notifications, what happens to hikes more than 6
   hours late, and what the emails must contain. Until they are answered the
   scenarios follow the team decisions.
5. **Duration.** The check runs every minute and cannot be shortened from the
   outside: the scenarios that wait for it add several minutes to the E2E job.

## Sources

- Official story [MH-24](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-24.md).
- PO answers on [sending notifications (#52)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/52),
  [hike start and end at the hut (#64)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/64)
  and [a missing hiker who completes the hike (#69)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/69).
- [Overdue hikers mockup](../mockups/overdue-hikers/README.md) and
  [emails mockup](../mockups/emails/README.md) (emails 7, 8 and 9).
- The frontend (`StaffHikeAlerts`, `useStaffHikeAlerts`, `scheduleHikeRefresh`,
  `ActiveHikeCard`, `ActiveHikesPage`) and the backend
  (`usecases/checkOverdueHikes.js`, `usecases/listHikeAlerts.js`,
  `domain/overdueHike.js`, `dao/hikeAlerts.js`, `scheduler.js`).
- [OpenAPI](../openapi.json) (`GET /api/staff/hike-alerts`,
  `GET /api/staff/hikes/active`) and [architecture](../architecture.md) (Overdue
  hikes).
- Existing E2E definitions for [MH-20](MH-20-register-a-hike-e2e-scenarios.md),
  [MH-21](MH-21-view-active-hikes-e2e-scenarios.md) and
  [MH-22](MH-22-confirm-safe-arrival-e2e-scenarios.md).
