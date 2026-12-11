# MH-20 - Register a hike

These Given/When/Then scenarios define the Playwright coverage for MH-203,
under YouTrack story MH-158. A hiker registers a planned hike before leaving
so the hut has their route and expected return. **My hikes** shows the hiker's
saved registrations.

PO clarification #49 establishes a destination, a free-text route and optional
intermediate passage points, and permits predefined hikes. #51 requires the
departure and expected return date and time, with return strictly after
departure. #57 approves starting with a fixed list of predefined hikes.
PO clarification [#64](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/64)
fixes the starting and return locations to the hut. Draft template behavior, ordered passage-point
controls, no meal reservation prerequisite, same-hiker overlap rule, past-hike
listing and confirmation email are team or implementation decisions. The
current-minute rule is the precision chosen for the fix to #172.

PO clarification #53 assigns automatic activation at planned departure to
MH-21 and early completion when the hiker decides against leaving to MH-22.
This definition covers registration drafts, registration and the owner's
list. MH-21 covers staff views of active hikes, and MH-22 covers completion or
cancellation of saved hikes. Party members (MH-23), overdue and late-return
notifications (MH-24 and MH-26), emergency details (MH-25), editing saved hikes
(MH-27), staff registration on behalf of hikers (MH-28), maps and GPX (MH-29)
and staff management (MH-30) have their own scope.

> **Implementation note:** The updated QA baseline includes backend PRs #168
> and #174. Frontend PR #183 targeting `dev` and backend test PR #180
> targeting `qa` were still open at final review. The frontend contract and
> updated mockups below come from `feature/frontend-story-20` at `58b9d63`.
> Review the definition on the integrated frontend and backend before
> implementing MH-204. Scenario 7 records the server-clock dependency.

## Frontend contract for E2E testability

### My hikes navigation and list

1. Hikers have a **My hikes** navigation link to `/hikes`. The page shows
   **No registered hikes** or a **Your hikes** list, with **Register a hike**
   available in either state.
2. Identify each card using its accessible name **Hike to [destination]**.
   Check the route description, **Departure**, **Return** and **Planned
   route**, including the hut as **Starting point** and **Return point**,
   with the entered **Hike destination** before the return.
   The list is in ascending departure order and includes past hikes.
   **Good to know** opens with “All hikes must start and end at the hut.”
3. A visitor opening `/hikes` goes to **Log in**. An employee or warden
   opening it goes to their start page, **Slots & tables** (`/slots`).

### Registration dialog and accessible controls

1. **Register a hike** opens the named dialog on desktop and a scrollable
   sheet on phones. **Starting point** and **Return to** display the hut as
   static text. The form exposes **Hike destination**, **Route**, **Departure**
   and **Expected return**.
2. **Register hike** submits. While pending, the action reads
   **Registering…** and the controls are disabled. **Close** or Escape
   discards the draft when the dialog is idle.

### Predefined hikes

1. Select a named radio option in **Start from a popular hike**. The chosen
   option fills or replaces **Hike destination**, **Route** and the ordered
   intermediate points. The hut stays fixed at both ends and the selected
   **Departure** and **Expected return** stay in place.
2. PR #183 and the updated mockup show direct selection. Use the immediate
   replacement implemented in the branch. Each selection changes the draft
   only, and subsequent edits leave the fixed template intact.

### Route editor and passage point controls

1. **Your route** starts with **Starting point** and the hut name and
   elevation. The editable **Hike destination** comes immediately before
   **Return to** and the hut name. Both hut rows are static. The response
   represents the hut with `start: null` and the return location is implicit.
2. **Add a passage point** creates an editable **Passage point N** field.
   Scope **Move [point]** and **Remove [point]** to the identified row. Move
   a point by dragging its handle with the pointer or by pressing Arrow Up
   or Arrow Down on the focused handle. The endpoints stay in place.
3. A saved card with intermediate points uses **Show N passage points** and
   **Hide N passage points** (singular for one). Existing cards start
   collapsed on load in PR #183. A just-registered card starts expanded when
   it has points.
4. The UI and DTO cap the list at 100, superseding the mockup's unlimited
   wording. The UI disables the add control at the limit. **Hike destination**
   and each point use a 100-character field limit. **Route**
   stops at 500 and shows its count. These are technical limits.

### Date and time selection

1. Use the native date fields labelled **Departure, day** and **Expected
   return, day** with `YYYY-MM-DD` input. Open **Departure, time** or
   **Expected return, time**, choose the hour and minute using the labelled
   selects (for example, **Departure hour** and **Departure minute**),
   then select **Done**. Escape closes the picker and leaves the form open.
2. PR #183 offers five-minute choices. The API uses hut-local
   `YYYY-MM-DDTHH:MM` with one-minute precision. Use a picker-representable
   minute for browser boundary tests. Exercise finer comparisons at the
   server or integration layer.

### Validation and error feedback

1. Missing or blank required text shows the error at its field. An incomplete
   departure or return shows feedback under that date/time pair. A past
   departure shows “The departure cannot be in the past.” A return at or
   before departure shows “The return must be after the departure.”
2. The backend is authoritative. Past departure is a `400`, including when
   a stale browser allows the attempt. PR #183 shows this server response
   under **Departure**. A real overlap yields `409 HIKE_OVERLAP`. The dialog
   names the existing hike and its interval from `details.hike` and preserves
   the attempted draft for correction.
3. A refusal leaves the form open, with the field message or overlap alert
   visible and the saved list intact. Verify the relevant field or alert and
   the preserved draft. The exact wording for missing fields is in PR #183.

### Registration confirmation and email

1. A successful `201` closes the dialog and shows the saved hike in its
   departure order, with a visible confirmation naming the destination.
2. The server attempts the confirmation email after saving and waits for
   that attempt before responding. The UI message says the confirmation was
   emailed, including when the send fails. Such a failure is logged and the
   hike remains registered, as covered by the injected-mailer test in
   PR #180. Mail capture supplies the delivery evidence.
3. Capture the email with subject `Your hike is registered: [destination]`
   for the hiker's address. The message includes **Starting point**,
   **Hike destination** and **Return to**, followed by **Route**,
   **Departure**, **Expected return** and **Registered on**. Both hut rows
   name Rifugio Alpe Lunga. Include the passage-point section in saved
   order when points were supplied.

## Shared constraints

1. A logged-in hiker may register without a meal reservation and may list
   their own hikes. Only hiker accounts can access these operations.
2. In the form, **Hike destination**, **Route** and both date/time pairs
   are required. The API treats an omitted or null start as the hut and
   rejects any non-null start with `400`. Text is
   trimmed. The form drops blank intermediate rows and keeps the remaining
   points in order.
3. Compare times in the configured hut time zone. Departure must be at or
   after the start of the current minute, and expected return must be later
   than departure. The backend compares the resulting instants.
4. Hike intervals for one hiker are half-open `[departure, return)`.
   Consecutive hikes may share an endpoint, and different hikers may register
   the same interval.
5. A refusal or discarded draft leaves existing hikes unchanged and produces
   no registration email. Use the mail observation points in **Test data and
   environment** for negative checks.

## Scenario 1: A hiker manually registers a hike from the hut

**Given**

1. A logged-in hiker has no hikes or meal reservations and an unused future
   interval.

**When**

1. From **My hikes**, open **Register a hike**. Enter a distinct destination,
   route, departure and expected return. Leave the passage-point list empty
   and the popular options unselected.
2. Select **Register hike**, inspect the saved card and reload **My hikes**.

**Then**

1. The dialog closes, a registration notice identifies the destination,
   and the new card displays the entered route and times.
2. The hut appears as **Starting point** and **Return point**. The entered
   value appears as **Hike destination**. There is no passage-point control.
3. The same hike appears after reload. The hiker can complete the flow using
   only their account.

## Scenario 2: A hiker registers a round trip from the hut

Run the same-day desktop and next-day phone variants independently.
Send a direct API request with a custom start in a separate variant.

**Given**

1. A logged-in hiker has a valid, unused interval for the variant and distinct
   text for two intermediate points and the hike destination.

**When**

1. Open the form and enter the hike destination, route and both
   date/time pairs. Add and fill the intermediate points in order. On the
   phone, add extra passage points and scroll to **Return to**.
2. Register, inspect the saved planned route, then reload and reopen the
   passage points on the same card.
3. In the API variant, send an otherwise valid request with a non-null
   `start`, such as `"Pian del Re"`.

**Then**

1. The card preserves the text and both dates and times, including a return
   on the next day in that variant.
2. The hut appears first and last. The intermediate points keep
   their entered order and precede the hike destination after reload.
3. The API variant receives `400` with “start must be null (the hut)”.
   The saved hikes and mailbox stay unchanged.

## Scenario 3: A hiker registers a predefined hike

**Given**

1. A logged-in hiker has no registrations. A fixed option with ordered
   points is available, such as **Passo Alpe Lunga** in PR #183.

**When**

1. Open the form and select the option while both date/time pairs are empty.
   Inspect the draft and observe registration requests through this action.
2. Enter a valid departure and return using the date and time fields, then
   select **Register hike**. Open the saved card and reload the page.

**Then**

1. Selection fills the fixed destination, route and passage points in order.
   Both date/time pairs remain empty. No registration request is sent on
   selection.
2. Exactly one hike is saved after submission. Its card and expanded route
   match the selected information and manually entered times after reload.

## Scenario 4: A hiker customizes or switches a predefined hike

Run the customization and switch variants independently.

**Given**

1. A logged-in hiker has a fresh draft, two different fixed options and
   identifiable custom values for route, destination and a point.
   Use a valid interval independent of other tests.

**When**

1. Select the first option and set both date/time pairs.
   Edit its destination, route and at least one point.
2. In the customization variant, keep the edits. In the switch variant,
   select the second option after editing the draft. Inspect the resulting
   fields and watch for a registration request during the switch.
3. In both variants, select **Register hike**, wait for success, then
   reload **My hikes** and inspect the saved card and expanded route.
4. Open a new draft and select the first option again.

**Then**

1. Switching immediately replaces the draft destination, route and passage
   points with the second option's values. It preserves the fixed hut rows
   and all four manually entered date and time values and sends no
   registration request.
2. After reload, the customization variant shows its edited destination,
   route and points. The switch variant shows the second option's destination,
   route and ordered points. Both saved hikes show the hut locations and the
   manually entered departure and return dates and times.
3. Selecting the first option in a new draft still loads its original template.

## Scenario 5: A hiker maintains the order of intermediate passage points

Run the reorder step once by pointer drag and once by keyboard, with fresh
drafts. Use a longer route in the pointer variant.

**Given**

1. A logged-in hiker has a valid manual draft and distinct point names A
   through G for the longer variant, or A through D for the shorter variant.

**When**

1. Add and fill the points in alphabetical order. Rename B to B revised
   with surrounding spaces, remove C and add one blank row. Move D before
   A by dragging **Move D** above A, or by focusing **Move D** and pressing
   Arrow Up twice.
2. In the longer variant, scroll the route editor to reach the lower points
   and reach **Register hike**. In both variants, submit, reload and
   expand the saved points.

**Then**

1. The starting point, hike destination and return point keep their positions. The saved list is D, A,
   B revised, followed by E, F and G in the longer variant. The removed
   and blank rows are absent.
2. All remaining point fields and registration controls are usable for the
   longer route. **Return to** stays outside the desktop passage-point
   scroller. The saved order survives reload.

## Scenario 6: Missing required information is rejected and can be corrected

Run a fresh variant for each missing value. Use an empty hike destination
and a whitespace-only route.

**Given**

1. A logged-in hiker has an otherwise valid manual draft. The invalid field
   is **Hike destination**, **Route**, one
   component of **Departure**, or one component of **Expected return**.
   Run separate missing day and missing time variants for each date/time pair.

**When**

1. Select **Register hike** and inspect the field error and the remaining
   draft. Check the saved list in a separate page if needed and check mail
   before correcting the draft. The destination error is “Enter a hike destination.”
2. Enter the missing value, resubmit and reload **My hikes**.

**Then**

1. The affected field or date/time group displays its required-field message.
   The form remains open and valid values are preserved. The attempt
   produces neither a saved hike nor a registration email.
2. The corrected form succeeds, and exactly the corrected hike appears
   after reload.

## Scenario 7: Past departures are rejected and the current minute is accepted

Use independent variants for a past day, an earlier time on the same day,
a past departure sent by a stale browser, and current-minute acceptance.

**Given**

1. A logged-in hiker has a valid route and an expected return later than
   every departure used in the variant. Choose a hut-local reference day
   D. For browser validation, fix the browser at D 12:30:45 and use D−1
   at 12:30 or D at 12:25. Choose a recovery departure after D and safely
   ahead of the real server clock.
2. For stale-browser rejection, take D from the running server's hut-local
   day and hold the browser at D−2. Choose D−1 as the departure day so
   only the server considers it past.
3. For an exact browser/server boundary, set and hold both clocks at
   D 12:30:45 before signing in and use D 12:30 as departure. The current
   Playwright launcher lacks server clock control. This variant depends
   on a controllable backend clock for a full browser round trip.

**When**

1. Set the departure and submit. In the stale-browser variant observe the
   actual response to `POST /api/hikes`.
2. For each rejection check persistence and mail before entering the
   recovery departure and resubmitting. For the current-minute variant
   submit once with the controlled clocks.

**Then**

1. The past-day and earlier-time variants show the departure error and
   preserve the draft. The stale-browser attempt receives real `400` and
   displays the same field error. No rejected attempt saves or sends email.
2. The corrected draft succeeds. In the controlled current-minute variant,
   the server accepts the departure and **My hikes** displays the saved
   minute after reload.
3. Until the server clock dependency is met, cover the precise server
   boundary with the injected clock at D 12:30:45. D 12:30 is accepted and
   D 12:29 is rejected before persistence. PR #180 exercises the injected
   clock at an exact minute and its preceding minute. A browser-only test
   can verify that the form accepts the current minute for submission.

## Scenario 8: An expected return at or before departure is rejected

Run a same-day earlier time, an earlier return date, and an identical
departure and return independently. Keep the departure in the future.

**Given**

1. A logged-in hiker has an otherwise complete draft and the variant's
   invalid expected return. At least one recovery return is on the next day.

**When**

1. Select **Register hike**. Inspect the return error and draft and check
   the list and mail before any successful retry.
2. Choose the recovery return and submit.

**Then**

1. The field displays “The return must be after the departure.” The draft
   remains editable and unchanged, with no hike saved or email sent.
2. A strictly later return succeeds, including the next-day variant. The
   saved card shows the corrected return.

## Scenario 9: A hiker cannot register overlapping intervals

Use a fresh fixture for each attempted interval.

**Given**

1. A logged-in hiker has an identifiable hike from 09:00 to 13:00 on an
   isolated future day. Record its saved details.
2. Give each attempt a distinct destination and route. Use one of these
   intervals on the same day.

   - 12:00–15:00 overlaps the end of the existing hike.
   - 10:00–11:00 lies entirely within the existing hike.
   - 09:00–13:00 is identical to the existing interval.
   - 07:00–10:00 overlaps the beginning of the existing hike.
   - 07:00–15:00 entirely contains the existing interval.

**When**

1. Submit the attempt and observe the actual `POST /api/hikes` response.
2. Inspect the dialog, saved list and captured mail before retrying.
   Change the attempted interval to 14:00–16:00 and resubmit.

**Then**

1. The server returns `409 HIKE_OVERLAP`. The alert identifies the existing
   destination and its 09:00–13:00 interval, and the attempted values
   remain in the form.
2. Each refusal leaves the original hike unchanged, creates no registration
   and sends no confirmation email.
3. The corrected hike saves as a separate registration. After reload both
   cards show their respective intervals.

## Scenario 10: A hiker registers separated and consecutive hikes

Run with a fresh fixture for each interval relationship.

**Given**

1. A logged-in hiker already has a hike from 09:00 to 11:00 on a fixed
   future day chosen for the run. Use one of these intervals for the new hike.

   - 12:00–14:00 on the same day leaves a gap.
   - 11:00–13:00 on the same day starts at the existing return.
   - 07:00–09:00 on the same day returns at the existing departure.
   - 09:00–11:00 on the following day tests a different date.

**When**

1. Register a second hike for the assigned interval, then reload the list.

**Then**

1. Each variant succeeds. After reload, both hikes have their own card,
   destination and times. The two adjacent variants preserve the shared
   endpoint whether the new hike comes before or after the existing one.

## Scenario 11: Closing the form discards an unsaved draft

Run independent manual and predefined draft variants.

**Given**

1. A logged-in hiker has an existing hike. Record the list and use a distinct
   draft identifier for a new registration attempt.

**When**

1. Open **Register a hike**. Enter a partial or complete manual draft, or
   select a predefined hike and make an identifiable edit.
2. Select **Close** without submitting. Reload the list and open a new form.

**Then**

1. The existing list is unchanged and no registration email for the draft
   appears.
2. The new form has the fixed hut rows and empty departure and return
   controls, with no template selected or previous draft values present.

## Scenario 12: The form enforces hike input limits

Run the text-length and point-count variants separately.

**Given**

1. A logged-in hiker has a valid future interval. Prepare ASCII inputs of
   101 characters for **Hike destination** and one point, and 501
   for **Route**. Use identifiable final in-limit characters. In the
   point-count variant, use a fresh draft.

**When**

1. In the text-length variant, enter the values using normal browser input
   and inspect the field values and **Route** counter. Submit the resulting
   valid draft. Read the full saved fields after reload.
2. In the point-count variant, add blank rows up to 100 and check
   **Add a passage point** at that count.

**Then**

1. The input controls stop at 100, 100, 100 and 500 respectively. The route
   counter reaches `500 / 500`. The saved hike contains the complete valid
   boundary values. The form trims text on submission, and the server's
   text limits count the trimmed strings using JavaScript string length.
2. The addition control is disabled at 100 rows and cannot add a 101st.
   Use unit and integration tests for the remaining raw DTO boundary cases.

## Scenario 13: My hikes displays registrations in departure order

**Given**

1. A logged-in hiker starts with no hikes. Prepare two distinct future hikes
   with different departure times and one historical hike for that account.

**When**

1. Open **My hikes** and inspect the empty state.
2. Prepare the fixtures with the later departure created before the earlier
   one, and the historical hike created last. Use the historical-hike
   fixture pattern in PR #180. Open the list and reload it again.

**Then**

1. The empty state shows **No registered hikes** and offers **Register a
   hike**.
2. The list shows the past, earlier future and later future hike in ascending
   departure order. Each card shows the right destination, route, departure,
   return time and hut locations. The order is stable after reload.

## Scenario 14: A hiker expands and collapses a saved route

**Given**

1. A logged-in hiker has hikes with zero, one and several intermediate
   points. Record the ordered points and endpoints. Prepare a fresh draft
   with points and a separate valid interval.

**When**

1. Load **My hikes** and use **Show N passage points** then
   **Hide N passage points** on the saved cards with points. Reload and
   open their points again.
2. Register the fresh draft and inspect its card immediately after success.

**Then**

1. The starting point, hike destination and return point stay visible. The toggle reports the correct count,
   opens the saved order and hides the intermediate list again. The
   zero-point card has no toggle.
2. The saved data is unchanged after toggling and reload. In PR #183 the
   newly registered hike opens with its passage points expanded.

## Scenario 15: A successful registration is confirmed on screen and by email

Use independent hut-based fixtures with ordered points and with no points.

**Given**

1. A logged-in test hiker has a unique address and a valid unused interval.
   The dedicated Mailpit instance is available and the app's SMTP points to
   it. Record the mailbox baseline for the unique destination.

**When**

1. Register the hike and inspect the confirmation and card in **My hikes**.
2. After the successful response, find the message by recipient and exact
   subject in Mailpit and open it.

**Then**

1. The visible notice identifies the registered destination, and the list
   shows the persisted hike.
2. Exactly one captured message matches the subject and recipient. It shows
   the hut as **Starting point** and **Return to**, the saved **Hike destination**
   and route, and the hut-local departure and return. The first mail includes
   points in their saved order. The second omits the passage-point section.

## Scenario 16: Hikers see only their own hikes

**Given**

1. Two hiker accounts use separate authenticated browser contexts. Give each
   an identifiable destination, route and points and use the same unused
   future interval for both.

**When**

1. In each context, register that hiker's hike and open **My hikes**.
2. Reload both pages and inspect both lists. If checking ownership of the
   confirmation mail, match each destination to its own recipient in Mailpit.

**Then**

1. Both registrations succeed despite the shared interval. Each list shows
   only the signed-in hiker's hike and own route details, including after
   reload. Neither route, destination nor points from the other account
   appear.
2. Any confirmation messages inspected for this scenario match their
   respective owners.

## Scenario 17: Only authenticated hikers can register hikes

Run independent authenticated hiker, employee, warden and visitor variants.

**Given**

1. Each variant uses its own browser context and fixture. The visitor has
   no session. For each unauthorized variant, prepare a well-formed
   future hike request with a unique destination and seed an existing
   hike for a separate hiker with identifiable private route details.
   Use isolated mail capture.

**When**

1. Inspect the navigation and open `/hikes` directly.
2. In the hiker variant, open the registration form and save a valid hike.
3. In every unauthorized variant, send both `GET /api/hikes` and
   `POST /api/hikes` using the same browser context as the navigation
   check. Submit the valid fixture body with the POST. Inspect both
   responses, the saved records and the mailbox.

**Then**

1. The hiker sees **My hikes** in navigation, can open the page and register.
   The employee and warden have no such link and are redirected to
   `/slots`. The unauthenticated visitor is redirected to `/login`.
2. Both requests return `403` for the employee and warden and `401` for
   the visitor. The page and API responses reveal no private hike data.
3. Neither request creates a hike or triggers a confirmation email. The
   existing hiker's registration remains unchanged.

## Test data and environment

1. Use an isolated, migrated PostgreSQL database through `E2E_DATABASE_URL`.
   Reuse existing Playwright login and fixture patterns. Seed historical
   hikes in the dedicated database using hut-local times converted to
   instants, as in PR #180. Clean up fixture-owned hikes before their users.
   Prepare unique accounts, route markers and stable future intervals once
   per run. Use separate contexts for account and role checks.
2. Align `HUT_TIME_ZONE`, `VITE_HUT_TIME_ZONE` and the test context time zone
   (default `Europe/Rome`). Derive calendar days and instants explicitly, and
   use times away from daylight-saving transitions for these scenarios.
   `page.clock.setFixedTime` controls the browser only. The standard E2E
   launcher starts a child server with its real clock. Use the injected
   backend clock described in Scenario 7 for precise server checks until
   the full browser/server setup is available.
3. Route SMTP to an exclusive local Mailpit instance with `SMTP_HOST` and
   `SMTP_PORT` and read it through `MAILPIT_URL`. Use test-only addresses.
   Follow the existing Mailpit API pattern to search by recipient and filter
   by subject, then fetch the individual message. Confirm SMTP capture on a
   successful case. The app logs mail when SMTP is unconfigured, so require
   a working capture service for mail assertions.
4. For a backend refusal, check for a matching message after the real
   response and before any retry. Registration awaits its mail attempt on
   success, and refusal exits before the notifier sends anything. For client
   validation or closing an unsaved draft, verify no registration request
   during the action, then check the saved list and mailbox. Use the unique
   recipient and destination to avoid matching mail from other actions.
   For denied roles, check the unique subject across the capture inbox so
   a message sent to the wrong recipient also fails the check.
5. Use accessible roles and labels, the actual time picker and pointer or
   keyboard handles. Wait on the relevant response or visible state, without
   fixed sleeps. Use API or database observations only to complement the
   browser. Mocked errors can exercise display, while server rejection
   assertions use the real backend.

## Sources

- [Official MH-20 story](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-20.md).
- PO answers on [route details and predefined hikes (#49)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/49#issuecomment-7124880279),
  [required times (#51)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/51#issuecomment-7158697428),
  [a fixed list (#57)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/57#issuecomment-7192720619)
  and [activation and completion (#53)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/53#issuecomment-7159297552).
- [QA hike mockup and desktop/phone screens](../mockups/register-a-hike/README.md),
  [QA email mockups](../mockups/emails/README.md#6-hike-registered-mh-20),
  [updated hike mockups at the reviewed revision](https://github.com/SteAlve/SE2-project-team16-mountain-hut/blob/58b9d63819e1efed5ff798e9ee7c263d1f4ae303/docs/mockups/register-a-hike/README.md)
  and [updated confirmation email](https://github.com/SteAlve/SE2-project-team16-mountain-hut/blob/58b9d63819e1efed5ff798e9ee7c263d1f4ae303/docs/mockups/emails/README.md#6-hike-registered-mh-20).
- [OpenAPI](../openapi.json), [architecture](../architecture.md),
  [backend PR #168](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/168),
  [past departure bug #172](https://github.com/SteAlve/SE2-project-team16-mountain-hut/issues/172)
  and [backend correction PR #174](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/174).
- [Frontend PR #183](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/183),
  [reviewed frontend revision](https://github.com/SteAlve/SE2-project-team16-mountain-hut/tree/58b9d63819e1efed5ff798e9ee7c263d1f4ae303)
  and [unit and integration test PR #180](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/180).
- Approved [MH-10 E2E definition](MH-10-define-menus-e2e-scenarios.md),
  [MH-03 email scenarios](MH-3-receive-confirmation-e2e-scenarios.md),
  [MH-06 clock and email scenarios](MH-6-change-booking-e2e-scenarios.md)
  and [MH-07 E2E definition](MH-7-reserve-for-a-hiker-e2e-scenarios.md).
- [E2E environment setup](../../README.md), [Playwright server launcher](../../e2e/start-server.js),
  [MH-06 Playwright fixtures and Mailpit checks](../../e2e/tests/mh-6-change-booking.spec.js)
  and [MH-07 Playwright login and role checks](../../e2e/tests/mh-7-reserve-for-a-hiker.spec.js).
