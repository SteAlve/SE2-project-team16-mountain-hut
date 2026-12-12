# MH-22 - Confirm safe arrival

> As a hiker, I want to mark my hike as safely completed so that the hut knows
> no follow-up action is required.
>
> Clarification: "It is also possible to declare completed a hike before it
> started, meaning that it has been cancelled."

These Given/When/Then scenarios define end-to-end coverage for the hiker's way
of finishing a hike on **My hikes**: **End hike** for a hike in progress
(*I'm back safely* or *I didn't leave*) and **Cancel hike** for a hike that has
not started. They are written so that they can be translated directly into
Playwright tests.

PO clarification #53 says that a hike is considered started at its planned
departure time and that a hiker who decides not to leave can declare it
finished, even before it starts. PO clarification #64 says that a hike starts
and ends at the hut. The four statuses (**Planned**, **In progress**,
**Completed**, **Cancelled**), the tabs, the single button per hike, the two
choices of **End hike**, the rule that finishing cannot be undone, the rule that
the server decides between *completed* and *cancelled* from the clock and the
absence of an email are team decisions that the product owner has not confirmed
yet (see the [mockup](../mockups/confirm-safe-arrival/README.md) and its open
questions).

The backend integration tests (PRs #258 and #263) already cover the finish use
case, authorization, invalid and repeated requests, database concurrency and the
overlap constraints. These scenarios therefore test only what a browser adds: the
page, its dialogs and states, and the effects on other pages. Registering a hike, its validation and its confirmation email are covered by
MH-20; the staff list of active hikes by MH-21. They are used here only to
create fixtures or to check what finishing a hike changes elsewhere. The alerts
for late and overdue hikes (MH-24, MH-26), editing a hike (MH-27) and finishing
a hike on behalf of a hiker (MH-30) have their own scope.

> **Implementation note:** the QA baseline contains the MH-22 backend
> (`POST /api/hikes/{hikeId}/finish`, `status` and `finishedAt` on every hike of
> `GET /api/hikes`, migration `008_hike_finished.sql`) with its unit and
> integration tests. The hiker frontend was inspected on the `dev` branch:
> `MyHikesPage`, `HikeTabs`, `HikeCard`, `FinishHikeDialog` and `useMyHikes`
> implement it, with unit tests for the helpers only. Review the integrated
> page and API before writing the Playwright tests; the labels below are the
> ones of the `dev` code and of the mockup, and the points where they differ
> are listed in **Points to confirm**.

## Frontend contract for E2E testability

The implementation may use any component structure, but it must expose the
following observable behaviour to users and Playwright tests.

### Where and who

1. The page is **My hikes** (route `/hikes`), reached from the navbar link
   **My hikes**. Only hikers have it: the employee and the warden are sent to
   `/slots`, a visitor to `/login`. A `401` while using the page sends the
   hiker to the login, which returns to `/hikes`.
2. The page shows only the hikes of the logged-in hiker.

### Tabs

1. A tab list named **Your hikes** has three tabs: **In progress**, **Planned**
   and **Finished**. Each tab's name carries its number of hikes (for example
   `In progress 1`).
2. **In progress** lists the hikes in progress in order of departure (there can be
   several: two hikes of one hiker may not overlap in time, but an earlier hike
   stays in progress after its expected return until it is finished),
   **Planned** the hikes to come by departure date and **Finished** the completed and the cancelled hikes by departure date,
   the most recent first.
3. On load the page opens **In progress** when there is at least one hike in
   progress, otherwise **Planned**. An empty tab says **No hike in progress.**,
   **No planned hikes.** or **No finished hikes yet.**
4. After a hike is finished the page opens **Finished**, where the hike is.

### Hike card

1. A card is a list item named `Hike to <destination>` in the list **Your
   hikes**. It shows the status (**Planned**, **In progress**, **Completed** or
   **Cancelled**; the label is drawn in capitals by the style, so tests match it
   case-insensitively), the destination, the route, the departure and the
   return, and the planned route as in MH-20.
2. The footer of the card depends on the status:
   - **Planned:** `Not leaving? Cancel the hike.` and the button **Cancel hike**.
   - **In progress:** `Back, or never left? End the hike.` and the button
     **End hike**.
   - **Completed:** `Completed on <day · HH:MM>.` and no button.
   - **Cancelled:** `Cancelled on <day · HH:MM>.`, no button and the destination
     crossed out.
3. The status is worked out by the server when the list is loaded. A planned hike
   whose departure passes while the page is open stays on the page as **Planned**
   with **Cancel hike** until the page is loaded again.
4. A hike past its expected return is still **In progress** and still has
   **End hike**.

### The finish dialog

1. **End hike** opens a dialog **End your hike?** with the text `Tell the hut how
   your hike to <destination> went. This cannot be undone.`, two choices,
   **I’m back safely** (`I went and I am back.`) and **I didn’t leave** (`I never
   set off.`), and the button **Not now**. A choice finishes the hike at once: no
   other confirmation follows. Note the typographic apostrophes in the labels.
2. **Cancel hike** opens **Cancel this hike?** with the text `Your hike to
   <destination> (<day · HH:MM>) will be cancelled. This cannot be undone.` and
   the buttons **Keep the hike** and **Cancel hike**.
3. While the request is sent, the pressed choice of **End your hike?** reads
   **Saving…** and the other choice and **Not now** are disabled; in **Cancel this
   hike?** both buttons are disabled and the confirm button reads **Cancelling…**.
   A second request cannot be started.
4. After a success the dialog closes and a blue note (role *status*) is shown
   above the list:
   - *I'm back safely:* `Welcome back! Your hike to <destination> is completed.`
   - *I didn't leave:* `Your hike to <destination> is ended.`
   - *Cancel hike:* `Your hike to <destination> is cancelled.`
   - *Cancel hike confirmed after the departure:* `Your hike to <destination> had
     already started, so it is completed, not cancelled.`
5. Errors leave the hike as it was:
   - Server error or network failure: a red note (role *alert*) in the dialog,
     `Your hike is not ended yet: something went wrong on our side, try again.`
     or, for the cancellation, `Your hike is not cancelled yet: ...` with the
     confirm button now reading **Try again**.
   - `409` (already finished): the dialog is titled **Hike already finished**,
     with a blue note `This hike is already <completed or cancelled> (<day ·
     HH:MM>).` and only **Close**. Close reloads the list and opens **Finished**.
   - `404`: the dialog is titled **Hike not found**, with a red note `This hike
     cannot be found. Reload the page.` and only **Close**; Close reloads the
     list.
   - `401`: the hiker is taken to the login.
6. **Not now**, **Keep the hike** and **Close** close the dialog. While a request
   is pending the dialog cannot be closed.

### Formatting

1. Days and times are the local time of the hut, as the API sends them
   (`YYYY-MM-DDTHH:MM`): the client converts no time zone. They are shown as
   `Sat 17 Jul · 15:12` (with the year when it is not the current one).
2. Only the confirmation note is temporary: a reload of the page removes it. The
   finished hike and its time are persisted and stay visible in **Finished**.

## Shared constraints

1. Only the hiker who registered a hike can finish it, with
   `POST /api/hikes/{hikeId}/finish` (no body). Authorization, invalid ids, repeated
   and simultaneous requests are covered by the backend integration tests. Finishing
   a hike for a hiker is MH-30.
2. The server saves the minute of the request, rounded down (seconds and
   milliseconds zero), as `finished_at`. The status is decided from the server clock, not from the
   button pressed: a hike finished **before** its planned departure is
   `CANCELLED`, one finished at or after it is `COMPLETED`, also when the hiker
   never left.
3. Finishing cannot be undone. A hike already finished answers `409` with the
   code `HIKE_ALREADY_FINISHED` and, in `details.hike`, its `destination`,
   `departureAt`, `returnAt`, `status` and `finishedAt`. Nothing writes
   `finished_at` twice.
4. A finished hike leaves the list of the active hikes of the staff (MH-21). It
   stops taking time for the rule against overlapping hikes of the same hiker
   (MH-20): its time ends at the moment it was finished when that came first, and
   a cancelled hike takes none. The enforcement of that rule is covered by the
   existing DAO integration tests; here only a new registration that is allowed
   afterwards is checked.
5. MH-22 itself sends no email when a hike is finished. If the hike had overdue
   alerts, MH-24 raises a "hiker returned" alert within a minute, and emails the
   warden only if an overdue notification had been emailed to the warden before
   and the email is delivered successfully; that belongs to MH-24. The no-email assertions below therefore use hikes
   that are not overdue (less than 2 hours past their expected return, no alert).
6. Status times and the order of the list use the hut time zone
   (`HUT_TIME_ZONE`, default `Europe/Rome`).

## Scenario 1: My hikes groups the hikes in tabs with their buttons

Run desktop and a phone variant (390 × 844 CSS pixels) independently.

**Given**

1. A hiker is logged in. Distinct, identifiable hikes exist, seeded directly
   because registration refuses a hike that has already started: two in progress
   that do not overlap (A departed 6 hours ago and was expected back 90 minutes
   ago, so it is late but not overdue, and is still unfinished; B departed 1 hour
   ago and is expected back in 3 hours), two planned (different departures), one
   completed and one cancelled (the completed one with the later departure).
2. In a second variant the hiker has no hike in progress.

**When**

1. The hiker opens **My hikes** and inspects the tabs, then each tab in turn.

**Then**

1. The page opens on **In progress** (on **Planned** in the second variant). The
   tab names carry `2`, `2` and `2` (`0`, `2` and `2` in the second variant).
2. **In progress** shows, in the first variant, A and then B (in order of
   departure), each with status **In progress**, the text `Back, or never left? End
   the hike.` and **End hike**. In the second variant it shows **No hike in
   progress.** and no card.
3. **Planned** shows the two hikes by departure date, each with **Planned**, `Not
   leaving? Cancel the hike.` and **Cancel hike**.
4. **Finished** shows the completed hike first and then the cancelled one (the
   most recent departure first). The completed card says `Completed on ...`, the
   cancelled card says `Cancelled on ...` with its destination crossed out. Neither
   has a button.
5. An empty tab shows its own message. Nothing is changed by looking.
6. On a phone (390 × 844 CSS pixels) the status is above the destination, the
   three tabs share the width of the screen and the action button of each card occupies the full width of its footer.

## Scenario 2: "I'm back safely" completes the hike in progress

Run desktop and a phone variant (390 × 844 CSS pixels) independently.

**Given**

1. Hiker A is logged in with one hike in progress (seeded; not overdue) and no
   other. Hiker B is logged in in another context with a different hike in
   progress at an overlapping time.
2. The mailbox is recorded (Mailpit) before the action.

**When**

1. The hiker selects **End hike** on the card. The dialog **End your hike?** is
   shown with the destination.
2. The hiker selects **I’m back safely**.

**Then**

1. The request is `POST /api/hikes/{hikeId}/finish` and answers `200` with the
   hike, `status` `COMPLETED` and a `finishedAt`.
2. The dialog closes, the page opens **Finished** and shows `Welcome back! Your
   hike to <destination> is completed.`
3. The hike is in **Finished** as **Completed**, with `Completed on <day ·
   HH:MM>` where the time is the minute of the request in the hut time zone (read
   the server minute before and after the request and accept either value, since
   the click can fall on a minute boundary), and no button. **In progress** now says **No hike in progress.** and its count is `0`;
   **Finished** counts the hike.
4. After a reload the note is gone, but the hike is still **Completed** in
   **Finished** with the same time. The database has `finished_at` with seconds and
   milliseconds equal to zero.
5. B reloads **My hikes**: B's hike is still **In progress** with **End hike**, with
   no trace of A's hike, and has no `finished_at`.
6. No email is sent to the hiker or to the warden, because the hike was not
   overdue.

## Scenario 3: "I didn't leave" finishes the hike as completed

**Given**

1. A hiker is logged in with one hike in progress (seeded).

**When**

1. The hiker selects **End hike** and then **I didn’t leave**.

**Then**

1. The dialog closes, the page opens **Finished** and shows `Your hike to
   <destination> is ended.`
2. The hike is **Completed**, not **Cancelled**: its departure had passed (#53).
   The footer says `Completed on ...`.
3. The request and the stored data are the same as in Scenario 2: the button
   pressed makes no difference to the server.

## Scenario 4: A planned hike can be cancelled

Run desktop and a phone variant (390 × 844 CSS pixels) independently.

**Given**

1. A hiker is logged in with two planned hikes (seeded or registered) with
   distinct destinations, and the mailbox is recorded.

**When**

1. The hiker opens **Planned** and selects **Cancel hike** on the first hike.
   **Cancel this hike?** is shown with the destination and its departure.
2. The hiker selects **Cancel hike** in the dialog.

**Then**

1. The request answers `200` with `status` `CANCELLED`.
2. The dialog closes, the page opens **Finished** and shows `Your hike to
   <destination> is cancelled.`
3. The hike is in **Finished** as **Cancelled**, with its destination crossed out,
   `Cancelled on <day · HH:MM>` and no button. **Planned** counts one hike and
   still has the other, untouched.
4. After a reload the note is gone and the hike is still **Cancelled** with its
   time. No email is sent.

## Scenario 5: Closing a dialog changes nothing

Run **End hike** and **Cancel hike** variants independently.

**Given**

1. A hiker is logged in with a hike in progress and a planned hike (seeded).

**When**

1. The hiker opens the dialog and closes it with **Not now** (for **End hike**) or
   **Keep the hike** (for **Cancel hike**). In a second pass the hiker closes it
   with Esc.
2. The hiker reloads the page.

**Then**

1. No finish request is sent. The hikes keep their status, their buttons and the
   tab counts, and no note is shown.
2. The database has no `finished_at` on either hike.

## Scenario 6: A cancellation confirmed after the departure is recorded as completed

**Given**

1. A hiker is logged in whose only hike is this planned hike, so that moving its
   departure cannot overlap another hike of the same hiker. The hiker opens
   **Cancel this hike?** while the hike is still planned.
2. Before the hiker confirms, the test moves the hike's departure to the past in
   the E2E database (the departure passes meanwhile). The browser keeps showing
   **Planned**.

**When**

1. The hiker selects **Cancel hike** in the dialog.

**Then**

1. The request answers `200` with `status` `COMPLETED`: the server decides from
   its clock, not from the button.
2. The page opens **Finished** and shows `Your hike to <destination> had already
   started, so it is completed, not cancelled.`
3. The hike is **Completed**, with `Completed on ...`, not **Cancelled**.

## Scenario 7: A late hike can still be ended

**Given**

1. A hiker is logged in with a hike in progress whose expected return passed an
   hour ago (seeded; less than 2 hours, so it is not overdue). It has not been
   finished.

**When**

1. The hiker opens **My hikes**.
2. The hiker ends the hike with **I’m back safely**.

**Then**

1. Before the action the hike is **In progress**, has **End hike** and is not
   treated as finished or cancelled.
2. After the action it is **Completed** at the time of the click, not at the
   expected return, and it is in **Finished**.

## Scenario 8: While a request is pending the buttons are disabled and one request is sent

Run **End hike** and **Cancel hike** variants independently.

**Given**

1. A hiker is logged in with a hike in progress or a planned hike.
2. Only the finish request is held (delayed) by interception; the real backend
   answers it afterwards.

**When**

1. The hiker presses a choice (or **Cancel hike** in the dialog) and, while the
   request is pending, tries to press again and to close the dialog.

**Then**

1. The pressed choice reads **Saving…** (or the confirm button **Cancelling…**);
   the other controls are disabled and the dialog does not close.
2. Exactly one finish request is sent.
3. When the real answer arrives the scenario continues as Scenario 2 or 4.

## Scenario 9: A failed request leaves the hike unchanged and can be retried

Run **End hike**, **Cancel hike** and network-error variants independently.

**Given**

1. A hiker is logged in with a hike in progress or a planned hike.
2. Only the first finish request is made to fail (`500`, or a network error);
   the real backend is available for everything else.

**When**

1. The hiker presses a choice (or **Cancel hike** in the dialog) and the request
   fails.
2. The hiker presses the choice again (or **Try again**) with the real backend.

**Then**

1. After the failure the dialog stays open with the red note `Your hike is not
   ended yet: something went wrong on our side, try again.` (or `... not
   cancelled yet ...`, with the confirm button reading **Try again**). The choices
   are active again.
2. The hike is still **In progress** (or **Planned**) and the database has no
   `finished_at`.
3. The retry succeeds as in Scenario 2 (or 4), with one hike finished and no
   duplicate. Closing the dialog after a failure with **Not now** or **Keep the
   hike** leaves the hike as it was.

## Scenario 10: A hike already finished elsewhere is not finished again

Run completed and cancelled variants independently.

**Given**

1. A hiker is logged in in two browser contexts on **My hikes**, both showing the
   same hike in progress (or planned in the cancelled variant).

**When**

1. In the first context the hiker finishes the hike.
2. In the second context, which still shows the hike as before, the hiker opens
   the dialog and presses a choice (or **Cancel hike**).
3. The hiker selects **Close**.

**Then**

1. The request of the second context answers `409` with the code
   `HIKE_ALREADY_FINISHED` and `details.hike` with `status` and `finishedAt`.
2. The dialog is titled **Hike already finished**, with the blue note `This hike
   is already completed (<day · HH:MM>).` (`cancelled` in the cancelled variant)
   and only **Close**.
3. **Close** closes the dialog, reloads the list and opens **Finished**, where the
   hike has the status of the first action.
4. `finished_at` is the one of the first request: it was not written again.

## Scenario 11: A hike that has disappeared cannot be finished

**Given**

1. A hiker is logged in with a hike in progress. The page shows it.
2. The test removes the hike from the database after the page loaded.

**When**

1. The hiker presses **End hike** on the card and then a choice (or, in a second
   variant, **Cancel hike** on a planned hike removed in the same way).
2. The hiker selects **Close**.

**Then**

1. The request answers `404`. The dialog is titled **Hike not found** with the red
   note `This hike cannot be found. Reload the page.` and only **Close**.
2. **Close** closes the dialog and reloads the list, where the hike is gone.

## Scenario 12: An expired session returns to the login

**Given**

1. A hiker with a hike in progress is on **My hikes**. The test removes that
   account's session in the E2E database (the MH-08 pattern) but keeps the cookie
   and the page.

**When**

1. The hiker presses **End hike** and a choice.

**Then**

1. The request answers `401` without private data and the hiker is taken to the
   login (`Log in to see your hikes.`).
2. After logging in the hiker returns to **My hikes**.
3. The hike was not finished.

## Scenario 13: A finished hike leaves the active hikes of the staff

Run completed and cancelled variants independently.

**Given**

1. An employee is logged in and has **Active hikes** open in one context. A hiker
   with a hike in progress (and, in the cancelled variant, a planned hike) is
   logged in in another. Another hiker's hike in progress is the comparison.

**When**

1. The employee records the list.
2. The hiker ends the hike (or cancels the planned one).
3. The employee selects **Refresh** and waits for the list.

**Then**

1. Before the action the hike in progress is listed; a planned hike is not.
2. In the completed variant the finished hike is gone after the refresh, the
   comparison hike is still listed, and the count drops by one.
3. In the cancelled variant the list and the count are the same before and after:
   the planned hike was never listed.
4. The hike is still in the hiker's **Finished** tab.
5. The staff page **Active hikes** stays read-only: its cards have no button to
   finish, cancel or complete a hike, before and after the action.

## Scenario 14: A finished hike frees its time for a new registration

Run completed and cancelled variants independently.

**Given**

1. A hiker has a hike that covers the interval I (a hike in progress that returns
   in several hours, or a planned hike on a future day). Registering another hike
   that overlaps I is refused with `409` and the code `HIKE_OVERLAP`.

**When**

1. The hiker finishes the hike (ends it, or cancels the planned one).
2. The hiker registers a new hike through the real **Register a hike** form
   with an interval that overlaps the finished hike's expected time: for the hike
   in progress, a departure at the next time the form offers, after the moment
   it was finished; for the cancelled one, exactly interval I.

**Then**

1. The new registration succeeds and the new hike appears on **My hikes** (in
   **In progress** or **Planned**), while the finished hike stays in
   **Finished**.
2. Refusals for an interval that overlaps the time a hike really took are not
   repeated here: they are covered by the DAO integration tests.

## Scenario 15: The finish dialogs are centred on a phone

Run the **End your hike?**, **Cancel this hike?**, error and already-finished
variants independently.

**Given**

1. The browser viewport is fixed at 390 × 844 CSS pixels (a phone, below the
   992 px breakpoint). A hiker is logged in with a hike in progress and a planned
   hike.

**When**

1. The hiker opens **End your hike?**, then, in separate runs, **Cancel this
   hike?**, the failure state (the finish request fails) and the **Hike already
   finished** state.
2. The test reads the bounding box of the dialog and of the viewport.

**Then**

1. In each state the dialog is a small dialog in the middle of the screen, not a
   sheet attached to the bottom: its centre is within 8 CSS pixels of the centre
   of the viewport, horizontally and vertically, and it lies completely inside
   the viewport with space on both sides.
2. Its text, the choices or buttons and any note are fully visible without
   scrolling the page, and the buttons can be pressed.
3. Nothing behind the dialog can be reached while it is open, and closing it with
   **Not now**, **Keep the hike** or **Close** returns to the list.

## Test data and environment

1. Use the dedicated, migrated PostgreSQL database in `E2E_DATABASE_URL` and the
   login and fixture patterns of the existing suite (MH-07, MH-08, MH-20,
   MH-21). Create hikers, employees and the warden with unique accounts; clean up
   fixture-owned hikes before their users.
2. MH-20 rejects a departure before the current minute, so seed every hike that
   has already started, every finished hike and every late hike directly in the
   database (hut-local times converted to instants, as in the MH-20 and MH-21
   fixtures). Register through the real form only where a scenario says so
   (Scenario 14). Give each hike a unique destination and route so cards can be
   told apart.
   The MH-24 job runs every minute in the E2E server. Every seeded in-progress
   hike must therefore have its expected return in the future or less than 2
   hours in the past: an older one becomes overdue, and the job raises alerts and
   emails the warden during the test, which breaks the no-email checks and the
   staff pop-ups of parallel workers.
3. Use the configured `HUT_TIME_ZONE` (default `Europe/Rome`) and align the
   Playwright context time zone. The status and the finished time come from the
   **server** clock, which the standard launcher does not control. These
   scenarios therefore need no exact-instant control: use departures well before
   or after now, move a departure in the database for Scenario 6, and compare
   `finishedAt` with the current minute read from the server. An exact check of
   the boundary (finishing at the departure instant, or one millisecond before)
   belongs to the backend tests, or to an E2E that can set the server clock as in
   MH-21 Scenarios 3 and 4.
4. For Scenario 8 intercept only the finish request and hold it; for Scenario 9
   fail only the first one. Everything else uses the real backend. Server
   conflicts (Scenario 10) use the real backend. Backend rules that PRs #258 and
   #263 already test are not repeated through an APIRequestContext.
5. For email checks use Mailpit (`MAILPIT_URL`): record the messages for the fixture's
   hiker and for the warden address of the fixture before the action (the mailbox
   is shared: filter by recipient and by the unique destination), and compare after the request and the list
   have been read, with no fixed sleep. Use hikes that are not overdue: finishing
   one sends no email (an overdue hike belongs to MH-24).
6. Read `finished_at` and the status from the database or `GET /api/hikes` to
   complement the browser assertions. Check that a failed or refused request
   leaves `finished_at` empty. When a hike is finished, check that `finished_at`
   has seconds and milliseconds equal to zero, as the integration tests of #263 do.
7. Use accessible roles, the tab list **Your hikes**, the card names `Hike to
   <destination>` and stable user-facing text, not CSS classes. Match the status
   labels case-insensitively. Wait for the finish response, the reloaded list or
   a visible state; do not use `page.waitForTimeout()`.
8. Run the desktop layout and a fixed phone viewport of 390 × 844 CSS pixels for
   Scenarios 1, 2 and 4, and Scenario 15 on the phone viewport only. Set the
   viewport explicitly in the test (for example `page.setViewportSize`), not by
   device emulation.

## Points to confirm

1. **Wording of the "already finished" note.** The mockup says `This hike is
   already finished (...)` and `already cancelled`; the `dev` code says `already
   completed` or `already cancelled`. The scenarios follow the code; align the
   mockup or the code.
2. **Open questions of the mockup for the product owners:** can a finished hike be
   reopened, whether the time of the click is enough when a hiker finishes hours
   later, whether a hike finished after its departure is always *completed* even
   when the hiker never left, how long finished hikes stay on the page, and
   whether anyone should be emailed. Until they are answered the scenarios follow
   the team decisions.
3. **Which tab opens.** The page chooses *In progress* or *Planned* only at the
   first load; after finishing a hike it opens *Finished*, and a reload chooses
   again. The scenarios assume this.
4. **Exact boundary at the departure instant.** Not covered by these scenarios
   without control of the server clock (Test data and environment, 3).

## Sources

- Official story [MH-22](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-22.md).
- PO answers on [activation and completion (#53)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/53#issuecomment-7159297552),
  [hike start and end at the hut (#64)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/64)
  and [overlapping hikes (#62)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/62).
- [Confirm safe arrival mockup](../mockups/confirm-safe-arrival/README.md) with
  its desktop and phone screens, and the `dev` frontend (`MyHikesPage`,
  `HikeTabs`, `HikeCard`, `FinishHikeDialog`, `useMyHikes`, `lib/hikes.js`).
- [OpenAPI](../openapi.json) (`GET /api/hikes`, `POST /api/hikes/{hikeId}/finish`),
  [architecture](../architecture.md) (Hikes, Finishing a hike, Active hikes) and
  the backend `usecases/finishHike.js`, `domain/hike.js` and `dao/hikes.js`.
- Existing E2E definitions for [MH-20](MH-20-register-a-hike-e2e-scenarios.md),
  [MH-21](MH-21-view-active-hikes-e2e-scenarios.md),
  [MH-08](MH-8-cancel-booking-e2e-scenarios.md) (session removal and pending
  states) and [MH-07](MH-7-reserve-for-a-hiker-e2e-scenarios.md).
