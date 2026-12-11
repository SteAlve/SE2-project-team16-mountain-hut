# MH-21 - View active hikes

These Given/When/Then scenarios define end-to-end coverage for YouTrack story
MH-159. The official MH-21 story asks employees to see all hikers currently on
a hike so they can monitor expected return times. The staff-facing **Active
hikes** page displays information saved through MH-20.

PO reply #49 establishes the destination, route description and optional
intermediate points. Reply #51 confirms planned departure and expected return
dates and times, with return later than departure. Reply #53 establishes
that the hike starts at its planned departure time. PO clarification
[#64](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/64) fixes both
route endpoints to the hut for new hikes. The merged team mockup
defines how the staff list filters and sorts hikes, keeps later-than-expected
returns on the list, counts hikers, refreshes and gives the warden access.

Registration validation, predefined hikes, route editing, overlap checks,
email and **My hikes** account isolation are covered by MH-20. The registration
flow is used here only to verify activation. Completion and cancellation
belong to MH-22. Party details (MH-23), overdue and late-return notifications
(MH-24 and MH-26), emergency information (MH-25), edits (MH-27), staff
registration (MH-28), maps and GPX (MH-29), and staff management and
completion (MH-30) have separate scope. This page is a read-only view sorted
by expected return, with the identifying information shown in the mockup.

> **Implementation note.** The QA baseline includes the merged MH-21 backend
> (PR #189) and its unit and integration tests (PR #205). The staff endpoint
> `GET /api/staff/hikes/active` returns one entry per active hike without
> deduplicating hikers. It orders by `return_at, id`, both ascending, so
> equal expected returns are ordered deterministically by hike ID.
> The QA baseline also includes the MH-20 registration API (PRs #168 and
> #174), frontend for registration and **My hikes** (PR #183), backend tests
> (PR #180) and E2E definition (PR #186). All are merged.
> The MH-21 staff frontend (PR #219) has merged into `dev` and is pending
> promotion to `qa`. Review the integrated page and API before writing the
> Playwright tests.

## Frontend contract for E2E testability

These labels come from the merged mockup. Use the actual route, API contract
and accessible controls from the integrated application when writing tests.

### Staff navigation and access

1. The employee and warden open **Active hikes** from staff navigation.
   On a phone the link is available through the navigation menu.
2. The page shows the same authorized list for both roles. Hikers and
   visitors cannot access the page or read its data. Use direct navigation
   to the integrated route to test authorization as well as link visibility.

### Active hike cards and count

1. Each card identifies the hiker, destination, route description, planned
   departure and expected return. Both times include the day and time in the
   hut time zone, including a return on another day.
2. Sort by the full expected return date and time, earliest first. Keep
   distinct return instants in the existing E2E ordering fixtures. The API
   breaks ties by hike ID, as covered by the backend tests.
3. The mockup labels the populated list's count **N hikers on a hike**.
   Use distinct owners with one active hike each for count checks. The
   phone export omits the count. Whether it appears on mobile remains a
   mockup detail to confirm. The empty-state mockup also omits a number.

### Planned route and read-only behaviour

1. For a hike with `start: null`, the card shows the hut as **Starting point**
   and **Return point** and the saved value as **Hike destination**. A legacy
   hike with a recorded start displays that start and ends the route at
   **Hike destination**. Its return location is unknown. The route rows stay
   visible with intermediate points collapsed.
2. **Show N passage points** expands that card's intermediate points in
   saved order. **Hide N passage points** collapses them. Use the singular
   label for one point. A card with no intermediate points has no toggle.
   On a phone, the full long route and its toggle remain accessible.
3. Refreshing and expanding routes are read-only interactions. Cards have
   no controls to edit, cancel or complete a hike.

### Loading, refresh and errors

1. The list loads on entry. **No active hikes** represents a successful
   empty result and is distinguishable from both loading and failure.
2. **Refresh** requests the latest list without waiting for the next
   automatic update. The page also refreshes every five minutes.
   **Updated HH:MM** reflects the last successful load, including a
   successful empty response.
3. A transient network or server failure shows “Something went wrong on our
   side. Try again in a minute.” The error screenshot includes an example
   timestamp. An initial failure has no successful-update time to report.
   A transient failure after success retains the last successful cards,
   count and update time. A successful retry clears the error. A `401`
   follows the authentication contract in Scenario 8.

## Shared constraints

1. A persisted hike is eligible from the instant the server's current time
   reaches its planned departure. An eligible hike appears in the UI when
   a successful load or refresh returns it. A browser timer controls when
   to ask for the list. The server clock determines eligibility.
2. Active means started and unfinished. The expected return determines
   sort order and does not complete or remove a hike. Earlier-day departures
   are eligible. The QA schema has no completion marker, so the endpoint
   currently selects hikes with `departure_at <= now`. The mockup's
   `finished_at` is a proposal for later integration. Verify the read
   contract if a completion marker is introduced before test implementation.
   The act of completing a hike stays in MH-22.
3. Consecutive registrations for one hiker are valid in MH-20. If an earlier
   hike is still unfinished at the next departure, both registrations could
   match the active rule. Whether the count means distinct hikers or active
   registrations in that case is unresolved. Count fixtures use separate
   owners until the behavior is agreed.
4. Use saved fixture identities and route text to verify the correct
   records and compare them before and after read-only interactions.

## Scenario 1: An employee views active hikes ordered by expected return

Run desktop and representative phone variants independently.

**Given**

1. An employee is signed in. At hut-local reference time day D at 10:00,
   three different hikers each have one started, unfinished hike. Use
   distinct names, destinations and routes, with the hut as both endpoints.
2. Give the hikes expected returns at D 12:00, D 15:00 and D+1 08:00.
   For those same hikes, respectively use departures D 09:00, D 08:00
   and D−1 16:00. Create the records in an order different from expected
   return order.

**When**

1. Open **Active hikes** from staff navigation and wait for a successful
   load. On a phone, open the navigation menu to reach the link.
2. Inspect the cards and the count where shown, then reload the page and
   repeat the checks.

**Then**

1. All three eligible hikes appear, one per owner. Each card shows the
   correct hiker, hike destination, route, hut endpoints and both dates and times in the
   hut time zone.
2. The cards follow D 12:00, D 15:00 and D+1 08:00 in that order, including
   after reload. The count is three on desktop. On a phone, check that
   value if the integrated design includes a count.
3. Both layouts present the read-only list without edit, cancellation or
   completion controls.

## Scenario 2: Future hikes are excluded from the active list

Run no-registration, future-only and mixed variants independently.

**Given**

1. An authorized staff member is signed in. Relative to a controlled server
   instant, prepare no registrations, only future registrations, or one
   unfinished hike that started on an earlier day and one future hike for
   a different owner.

**When**

1. Open **Active hikes** and wait for the initial request to succeed.
   Compare the resulting cards and count with the recorded fixture state.

**Then**

1. No registrations and future-only registrations both lead to **No active
   hikes**. The successful empty state is distinguishable from the pending
   load and from error feedback.
2. The mixed variant shows only the started hike and counts one hiker.
   Future hikes contribute neither a card nor a count.
3. Viewing the list leaves the stored registrations unchanged.

## Scenario 3: A hike becomes active at its planned departure

**Given**

1. A hiker and an employee are signed in using separate browser contexts.
   The server clock is controllable. Use a picker-representable future
   departure T in the hut time zone, a later expected return, and an
   identifiable route with ordered passage points.
2. Seed a separate owner's already-active comparison hike directly in the
   dedicated E2E database with a later expected return. Keep browser polling
   from intervening between manual observations.

**When**

1. While the server is before T, align the hiker's browser clock with
   the authoritative server instant and use the configured hut time zone.
   Register the hike through the real MH-20 form. In **My hikes**, open
   the planned route if collapsed and record the saved passage points
   in order. In the employee context, open **Active hikes** and record
   the loaded list.
2. Set the server clock to T−1 ms, select **Refresh** and await success.
   Repeat at T. On the newly active card, select **Show N passage points**
   and compare the sequence with the original registration. Refresh again
   at a representative instant after T and wait for the updated list.
3. Reload **My hikes** in the hiker context.

**Then**

1. The registered hike is absent on initial load and after the refresh
   immediately before T. At T it becomes eligible and the first successful
   refresh at that instant shows it without any action by the hiker.
2. The card shows the correct owner, destination, route, endpoints and
   departure and return times. Its expanded passage points match the
   saved sequence from **My hikes**. The new entry precedes the comparison
   hike and the count increases by one.
3. The later refresh shows one copy of each card. The registration in
   **My hikes** is intact.

## Scenario 4: An unfinished hike remains listed after expected return

**Given**

1. An employee is signed in. One unfinished hike departed on D−1 and is
   expected to return at T on day D. Another active hike has a later
   expected return. Record both registrations.

**When**

1. Open **Active hikes** with the server clock after departure and before
   T. Select **Refresh** and await success.
2. Move the server clock to T and then to a point after T. Refresh at
   both instants and await the resulting list each time.

**Then**

1. The earlier-day hike appears at every observation. Its displayed
   expected return still equals T and it stays ahead of the later-return
   card. The active count is unchanged.
2. Passing T causes no implicit completion, cancellation or deletion.
   The registration remains intact.

## Scenario 5: Active hikes refresh automatically every five minutes

**Given**

1. An employee is signed in. Use three hikes with distinct owners.
   Hike A is already active at the initial load. Hike B starts between
   the initial load and first poll, and hike C starts between the first
   and second polls. Give them distinct expected returns, earliest to
   latest in the order B, C, A.
2. Control the authoritative server clock and browser timers independently.
   Anchor the two five-minute intervals to the integrated scheduler. For
   example, use departures at minutes two and seven from the start of
   polling, with refreshes at minutes five and ten.

**When**

1. Open **Active hikes**. After its successful initial load, record the
   list, count and displayed update time.
2. For the first cycle, set the server clock to the first scheduled poll
   instant, after B's departure and before C's. Advance the browser to
   just before that boundary, then across it. Wait for the real request
   and successful render.
3. Repeat at the second scheduled poll instant, after C's departure.
   Hold the server at the relevant instant through each request. Leave
   the page open in the foreground and let the browser timers trigger
   both requests.

**Then**

1. The initial list contains only A and the count is one. Before each
   five-minute boundary, no scheduled list request is sent and the last
   successful result remains visible. Each boundary triggers a request
   without manual refresh or page reload.
2. The first result lists B then A, each once, and the count is two.
   C is still excluded. The second result lists B, C and A, each once,
   and the count is three.
3. **Updated HH:MM** advances after each successful refresh and reflects
   the time of that successful load.

## Scenario 6: Staff can expand and collapse the planned route

Run a representative phone variant with the same long-route checks.

**Given**

1. An employee is signed in. Two hut-based fixtures have zero and one
   intermediate point, respectively. Seed a legacy hike directly into the
   test database with `start: 'Pian del Re'` and several uniquely
   identifiable points in a known saved order.

**When**

1. Open **Active hikes**. Inspect the planned routes in their initial state.
   Expand the longer route and inspect the other cards while it is open.
   Scroll to the final point and collapse the route.
2. Independently expand and collapse the one-point route. Re-read the
   stored fixture data after the interactions.

**Then**

1. The hut-based routes show the hut as **Starting point** and **Return
   point**, with **Hike destination** immediately before the return. The
   legacy route shows **Pian del Re** as **Starting point** and ends at the
   saved **Hike destination**. It has no **Return point** row. These rows
   stay in place with passage points open or closed.
2. The intermediate list starts collapsed. **Show N passage points**
   reports the correct count and reveals the full saved sequence.
   **Hide N passage points** collapses it. The one-point control uses
   singular wording, and the zero-point card has no expansion control.
3. Opening one card leaves the other card's points collapsed. On the
   phone, the full long route and both toggle states are reachable.
   The stored data is unchanged.

## Scenario 7: Initial loading and refresh failures are handled correctly

Run an initial-load failure, a manual refresh failure and an automatic
refresh failure independently.

**Given**

1. An employee is signed in. Use a fresh page with no successful result
   for the initial-load variant. For the refresh variants, prepare a
   real list with at least two active hikes for distinct owners. Prepare
   an additional active hike with a distinct expected return to seed
   after the failed request.
2. Intercept only the targeted active-list request to simulate a failure.
   Keep the real backend available for all other requests.
   Control browser polling for the automatic variant.

**When**

1. In the initial-load variant let the first request fail. Observe the
   error and update-time area. Restore normal requests and select
   **Refresh**.
2. In the refresh variants load the real list and record the cards, count,
   order and update time. Fail the next manual or automatic refresh in
   a later displayed minute and inspect the retained result.
3. In the refresh variants, seed the additional hike, restore the real
   response and select **Refresh** in a later displayed minute.

**Then**

1. Initial failure shows the mockup error, with no successful empty state
   or misleading update time. **Refresh** remains available for retry.
   Recovery shows the correct list or a genuine **No active hikes** state.
2. A failed refresh shows the error alongside the previously loaded cards.
   Their count, order and update time remain unchanged.
3. Successful recovery clears the error and records a successful update
   time. In the refresh variants the new hike appears, the count and
   ordering reflect the recovered list, and the update time advances.
   The simulated errors establish UI behavior only.

## Scenario 8: Only authorized staff can view active hikes

Run employee, warden, authenticated hiker and unauthenticated visitor variants
independently. Use a separate employee context for session expiration.

**Given**

1. Create separate browser contexts for the four roles. Authorized variants
   use the same active fixture data. The fixtures contain distinguishable
   private hiker names and route information for other accounts.
2. For session expiration, use an employee account dedicated to the test
   and a populated active list.

**When**

1. In the four role variants, check navigation and open the integrated
   **Active hikes** route directly. For staff, also open it through the
   navigation link.
2. In each variant, call `GET /api/staff/hikes/active` from the same browser
   context and record the status and response body.
3. For session expiration, load **Active hikes** successfully as the
   employee. Remove that test account's session in the test database
   using the MH-08 fixture pattern. Keep the browser session cookie
   and page in place, then select **Refresh** before the next poll and
   capture the real `GET /api/staff/hikes/active` response.

**Then**

1. The employee and warden can open the same read-only page and see the
   authorized list. Both API responses return HTTP 200 and expose the same
   authorized data.
2. The hiker and visitor have no staff navigation link. Direct access is
   denied or redirected according to the integrated role and login
   behavior. The page exposes no private hike or owner information.
3. The authenticated hiker's API request returns HTTP 403. The unauthenticated
   visitor's API request returns HTTP 401. Neither response discloses the
   active list, private route details or hiker names.
4. After session invalidation, **Refresh** receives a real HTTP 401 without
   private data. The UI follows the integrated authentication contract.
   The unauthenticated context loses access to the previously loaded
   list, including its count, names and routes. The retained-list
   behavior in Scenario 7 applies to transient failures.

## Test data and environment

1. Use a dedicated, migrated PostgreSQL database via `E2E_DATABASE_URL`.
   Follow the existing Playwright authentication and fixture patterns.
   Use identifiable test accounts and registrations, and isolate fixtures
   from demo data, other tests and execution order. The staff list spans
   all hikers and includes historical starts, so unrelated historical
   registrations would affect its counts. Clean up fixture-owned hikes
   before their users.
2. MH-20 rejects departures before the current server minute. Seed
   already-started hikes directly in the dedicated E2E database, including
   fixtures added during a scenario. Follow the MH-07/MH-08 patterns for
   isolation and cleanup and the MH-20 hike fixture for direct inserts.
   This applies to all already-started hikes, including the comparison
   hikes in Scenarios 3 and 4, Hike A in Scenario 5 and the recovery fixture
   in Scenario 7. Register the hike whose activation is under test in
   Scenario 3 through the real MH-20 form while its departure is still future.
3. Use the configured `HUT_TIME_ZONE` (default `Europe/Rome`). Use hut-local
   dates and times with `clock.at` and compare the resulting instants.
   Use a fixed reference instant or server-relative fixtures safely away
   from boundaries for non-boundary scenarios. Keep same-day,
   previous-day and next-day fixtures explicit.
4. The hike use cases receive the server clock from `server/src/clock.js`.
   The Playwright launcher starts a separate server process with the real
   clock. Scenarios 3 and 4 require an authoritative server clock that can
   be set and held at exact instants until each response completes. Set
   the initial test time before authenticating. Use the backend injection
   seam for precise server checks. Full browser coverage depends on control
   of the running test server.
5. For polling, install the browser clock before the integrated scheduler
   starts. Advance its timers deterministically and control the backend
   instant separately, or use a synchronized test mechanism controlling
   both. Browser time alone cannot move the backend clock. Use real
   persisted hikes and real list responses for eligibility and polling
   assertions.
6. Wait for real request completion or visible state changes. Do not wait
   five real minutes or use fixed sleeps. Use accessible roles and labels
   scoped to each card. Use API or database reads to complement browser
   assertions. Limit request interception to failure simulation and
   restore real responses for recovery.

## Sources

- Official stories for [MH-21](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-21.md),
  [MH-20](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-20.md)
  and [MH-22](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-22.md).
- PO replies on [route details (#49)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/49#issuecomment-7124880279),
  [required times (#51)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/51#issuecomment-7158697428)
  and [activation and completion (#53)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/53#issuecomment-7159297552).
- [Current Active hikes mockup with desktop and phone screens](../mockups/active-hikes/README.md),
  [merged mockup PR #170](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/170)
  and [PR #190 with custom starts and updated screens 01 and 03](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/190).
- [MH-21 backend PR #189](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/189),
  [backend tests PR #205](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/205)
  and [staff frontend PR #219](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/219).
- [QA registration mockup](../mockups/register-a-hike/README.md),
  [MH-20 frontend PR #183](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/183)
  and [reviewed registration mockup](https://github.com/SteAlve/SE2-project-team16-mountain-hut/blob/58b9d63819e1efed5ff798e9ee7c263d1f4ae303/docs/mockups/register-a-hike/README.md).
- [OpenAPI](../openapi.json), [architecture](../architecture.md),
  [registration backend PR #168](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/168),
  [departure correction PR #174](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/174)
  and [backend test PR #180](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/180).
- [MH-20 definition PR #186](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/186),
  [reviewed MH-20 E2E definition](https://github.com/SteAlve/SE2-project-team16-mountain-hut/blob/87f57bc4735c5b856f5033fc716a0887f63922e6/docs/e2e-definitions/MH-20-register-a-hike-e2e-scenarios.md),
  [MH-10 E2E definition](MH-10-define-menus-e2e-scenarios.md) and
  [MH-06 clock scenarios](MH-6-change-booking-e2e-scenarios.md).
- [Server clock](../../server/src/clock.js), [Playwright server launcher](../../e2e/start-server.js),
  [E2E environment setup](../../README.md),
  [MH-07 authentication and fixture patterns](../../e2e/tests/mh-7-reserve-for-a-hiker.spec.js),
  [MH-08 error handling](../../e2e/tests/mh-8-cancel-booking.spec.js)
  and [MH-20 hike fixtures](../../e2e/tests/mh-20-register-a-hike.spec.js).
