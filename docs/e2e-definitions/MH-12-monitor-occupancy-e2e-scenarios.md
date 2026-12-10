




# MH-12 - Monitor occupancy

These Given/When/Then scenarios define the end-to-end coverage of MH-12.
An employee sees the booked and remaining capacity of each meal slot so that
the hut can monitor demand and prepare accordingly. The existing **Slots &
tables** page is extended with slot-level and table-level occupancy; there
is no separate occupancy page.

The [official story](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-12.md)
requires booked and remaining capacity for every time slot. The PO's reply
in [#68](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/68) explains
that preparation means obtaining supplies for the number of guests, and
that obtaining those supplies is currently outside the system's scope.
The story file does not yet include that reply in its Clarifications section.
Per-table occupancy, the three visual states, placement on the staff page,
warden access, visibility of started slots and refresh behaviour are the
team's design or implementation choices, not additional PO requirements.

The [occupancy mockup](../mockups/occupancy/README.md) defines the desktop
and phone presentation. Its [Figma page](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=908-4833)
is the visual source of truth. MH-01, MH-02, MH-06, MH-07, MH-08, MH-09 and
MH-10 define the booking, slot, reservation, change, cancellation, copying
and menu operations used as prerequisites here. Their complete acceptance
suites are not repeated. MH-12 verifies their observable effect on occupancy.

> **Implementation note (10 December 2026).** The mockup PR
> [#238](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/238)
> and backend PR [#243](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/243)
> have merged; the backend and mockup are present on `qa` following the
> promotion in [#246](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/246).
> Frontend PR [#250](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/250)
> is open. The frontend contract below was inspected in
> `feature/frontend-story-12` at `f61e6f19c59d1e0c6b0eb1f705b9f1e69ac13b55`.
> The combined implementation has not been exercised in a browser for this
> definition. Recheck the integrated QA baseline and any newer PO replies
> or review changes before implementing the Playwright tests.

## Frontend contract for E2E testability

### Staff navigation and selected period

1. Employees and wardens reach **Slots & tables** at `/slots` from the staff
   navigation. Use the existing mobile navigation on a phone. A visitor
   without a session is directed to login; hikers are not authorized to
   read the staff slots page. Verify the integrated route guard and its
   actual access-denied presentation rather than assuming a redirect.
2. The current implementation starts its day strip at the browser's today
   and loads an initial 14-day strip plus six additional days for the copy
   operation. More dates can be loaded. **Selected period** is the selected
   date and the next six days, not necessarily a Monday-to-Sunday week.
   Use the actual day-strip controls to select dates. The older MH-02
   mockup's calendar-week navigation is not the current contract.
3. The selected day's heading gives the day and, when there are slots,
   the number of slots and the sum of their total capacities. The slot
   list is labelled by that heading and ordered by start time. Identify
   a slot by its date and full time range, scoped to the outer list item;
   do not confuse it with nested table-chip list items.

### Occupancy of a configured slot

1. The slot shows its time, duration, table-set name and booked seats out
   of capacity, followed by remaining seats: `0/20` and `20 free`, `8/20`
   and `12 free`, or `20/20` and `full`. The ratio is booked/total, not
   free/total. The slot's state is derived from its aggregate counts.
2. The slot box exposes the equivalent screen-reader text, for example
   `8 of 20 seats booked, 12 free` or `20 of 20 seats booked, full`.
   A one-seat slot uses `seat` instead of `seats`. The visual ratio and
   free label are `aria-hidden`; inspect the visible text separately from
   the screen-reader text. The box is not a named interactive control.
3. A list named **Tables** contains the table chips, ordered by table
   number. Each chip shows `T<number> · <booked>/<capacity>`, such as
   `T5 · 3/4`. It exposes the table number and the text
   `3 of 4 seats booked`; a capacity of one uses `1 seat booked` with
   the appropriate booked numerator (for example `0 of 1 seat booked`).
   The visible fraction is `aria-hidden`. Scope assertions to the table
   list within the identified slot.
4. Free (green) means zero booked seats; partial (yellow) means some booked
   and some free; full (red) means no seats free. The same semantics apply
   independently to a slot and each table. A full table does not make a
   partly booked slot full. Verify the numeric and accessible text first.
   A representative computed-style check may verify the state colours:
   free `#e4f2e7`/`#1f6b3b`, partial `#fcf1d3`/`#855800`, full
   `#fbe6e4`/`#a3271e` (background/text). Do not use generated CSS-module
   class names or pixel comparisons as the primary acceptance oracle.
5. The list **Colours of the occupancy** contains **All free**, **Partly
   booked** and **Full**. It is rendered only if the selected day has at
   least one slot with a table set. The legend and the numerical text make
   the presentation understandable without colour alone.

### Slots without tables and existing controls

1. An unconfigured slot shows **No tables yet**, `0 seats`, the existing
   note that hikers cannot book it, and **Choose tables**. It retains its
   dashed treatment and has no ordinary occupancy box or table chips.
   Zero capacity must not be presented as a fully booked slot.
2. **Choose tables** assigns a table set through the existing MH-02 flow.
   Once assigned, the slot immediately has the configured capacity and
   zero booked seats, unless another legitimate booking has intervened.
3. Existing menus, **Add a slot**, **Copy this week**, **Table sets** and
   their authorization and validation rules remain in place. The day
   summary continues to count capacity, not occupied seats. A started
   slot still displays occupancy even when its menu is locked or booking
   is closed. No booking editor or customer-identification feature is
   added to this page by MH-12.

### Loading, refresh and errors

1. Occupancy comes from the existing staff slots request. There is no
   separate occupancy endpoint, refresh button or polling requirement.
   After a successful reload or a supported operation that refetches
   slots, the page must display the newly returned counts.
2. The current hook caches slots for the loaded date range. Selecting a
   populated day already in that range can use cached data without a
   network request. Selecting a date whose seven-day period has no slots,
   or whose data is unknown, triggers a new read. Extending the strip
   also refetches the range. Staff writes such as assigning tables and
   copying a schedule trigger a reload. Do not equate every day selection
   with a fetch, or require another user's booking to appear automatically.
3. The initial loading state is **Loading…**. A successfully empty day has
   **No slots on [day].** and the existing explanatory text. An initial
   failed read shows the existing error instead of successful zero data:
   `Something went wrong on our side. Try again in a minute.` for a generic
   failure. A `401` follows the existing login flow and a `403` the staff
   restriction. The current hook can retain previously loaded slots when a
   subsequent read fails; do not require them to be cleared or treat them
   as freshly verified. A successful page reload recovers from the error.
4. Use role, label and stable user-facing text locators; synchronize with
   actual responses and visible state. Do not invent test IDs, require
   positional selectors or add arbitrary sleeps.

### Phone layout

Below 992 px the occupancy box is beside the time, the free label shares
its line with the ratio, and the table chips wrap below the table-set name.
The same data, accessible text and states apply. The phone view is the
same application, not a separate feature or API. Test readability and
reachability rather than exact pixel coordinates.

## Shared business and API constraints

1. The existing `GET /api/staff/slots?from=YYYY-MM-DD&to=YYYY-MM-DD` lists
   all slots within the inclusive range, in date/time order, including
   configured, full, unconfigured and closed-for-booking slots. A valid
   empty range returns `200` with an empty array. Employee and warden
   sessions are authorized; missing authentication returns `401` and a
   hiker returns `403`. Invalid or reversed dates return `400`; exhaustive
   date validation remains part of the existing staff API coverage.
2. Each `StaffSlot` contains `slotId`, `date`, `startsAt`, `endsAt`,
   `tableSet`, `totalSeats`, `bookedSeats`, `freeSeats` and `menu`.
   When configured, its `StaffSlotTableSet` includes `tableSetId`, `name`,
   `totalSeats` and `tables`; each `StaffSlotTable` has `tableNumber`,
   `capacity` and `bookedSeats`. Use the required fields in the current
   [OpenAPI schemas](../openapi.json), not the older illustrative GET
   response example which omits the newly required occupancy fields.
3. For each table, booked seats are the sum of `booking_table.seat_count`
   for that slot and table, where the associated booking has
   `cancelled_at IS NULL`. Count seats, not bookings, table allocations
   or occupied tables. Bookings from the hiker flow and staff reservations
   both count, including bookings for temporary hikers. Requirements such
   as dietary needs do not increase the seat count.
4. For a configured slot, `totalSeats` equals the sum of table capacities;
   `bookedSeats` equals the sum of its table booked seats; `freeSeats`
   equals `totalSeats - bookedSeats`. Counts are non-negative integers.
   No table or slot can exceed its valid capacity. A table with no active
   allocations has zero booked seats even when other tables are occupied.
5. Occupancy belongs to the slot, not the reusable table set. Two slots
   using the same set and the same underlying table identifiers can have
   different counts. Generic `GET /api/staff/table-sets` still returns the
   reusable `TableSet`/`Table` capacity representation without booked-seat
   fields. Monitoring a slot does not change the generic table-set data.
6. An unconfigured slot has `tableSet: null` and zero total, booked and free
   seats. `PUT /api/staff/slots/{slotId}/table-set` returns the configured
   staff slot after assignment. Assigning the same set again is idempotent
   in the current backend and must return the actual existing occupancy,
   not reset it to zero. Assigning a different set is not part of MH-12.
7. Booking changes must replace the old allocation correctly; moving a
   booking releases the old slot's allocation and adds the new one.
   A cancelled booking can keep its historical allocations in the
   database without contributing to any occupancy calculation.
8. Copying a schedule does not copy bookings. A copied configured slot
   starts with its full capacity free; a copied unconfigured slot remains
   unconfigured. The source slot's occupancy stays unchanged.
9. Monitoring is read-only. Staff list reads and date navigation do not
   modify slots, table sets, menus, booking records or allocations.

## Scenario 1: An employee views empty, partially booked and full slots

**Given**

1. An employee is signed in. On an isolated future date D, three
   non-overlapping slots have assigned table sets of capacity 20 each.
2. Slot A has no active bookings, B has eight allocated seats, and C has
   twenty allocated seats. Record the expected allocations before reading
   the staff response.

**When**

1. Open **Slots & tables**, select D and wait for the successful staff
   slots load that contains D. Inspect the three slot boxes and the legend.
2. Reload the page, select D again and wait for the new successful read.

**Then**

1. The slot list is in time order. A displays `0/20` and `20 free`, B
   `8/20` and `12 free`, C `20/20` and `full`. The respective states are
   free, partial and full; the accessible text conveys the same values.
2. The legend presents the three labels in the agreed order. The daily
   summary is `3 slots · 60 seats`, not 28 seats or the remaining seats.
3. API values agree with the known allocations and capacities. Reloading
   produces the same result and leaves persisted records unchanged.

## Scenario 2: An employee views the occupancy of individual tables

**Given**

1. A configured slot has tables T1, T2, T3 and T4 of capacities 4, 4, 6
   and 1, respectively. Create valid prerequisite bookings with allocations
   of 0, 2, 6 and 1 seats on the four tables. For a deterministic fixture,
   allocate one party of six across T2 (1) and T3 (5), one further guest
   on T2, one further guest on T3 and one guest on T4.
2. The fixture therefore contains both shared and split allocations. Record
   the active allocation rows, not just their booking IDs or party count.

**When**

1. Open the selected day as an employee and inspect the **Tables** list
   in the target slot. Compare the rendered counts with the known fixture.

**Then**

1. The chips appear in table-number order as T1 `0/4`, T2 `2/4`, T3
   `6/6` and T4 `1/1`. T1 is free, T2 partial and T3/T4 full.
2. The slot is `9/15` with `6 free` and remains partial. Its two full
   tables do not make the entire slot full.
3. The accessible text uses the correct booked counts and the singular
   `1 of 1 seat booked` for T4. All API table counts agree with the
   individual allocations, including both guests sharing T2.
4. Reading the data does not alter any allocation.

## Scenario 3: An employee views and configures a slot without tables

Run a day containing both an unconfigured and a configured slot, and a
separate day containing only an unconfigured slot.

**Given**

1. The employee is signed in and the target future slot has no table set.
   A reusable set of capacity 10 is available; no booking can have been
   made for the unconfigured slot.

**When**

1. Select the target day and inspect the slot and API response.
2. Use **Choose tables** to assign the existing set. Wait for the successful
   assignment and the subsequent staff slots read; reload the page.

**Then**

1. Before assignment, the target row shows the existing zero-seat note and
   action, with no occupancy ratio or table chips. Its response is null
   for `tableSet`, with all three counts zero. The legend is absent on
   the unconfigured-only day and present on the mixed day.
2. After assignment, the row shows `0/10`, `10 free` and the free state.
   Each table has zero booked seats; the legend is present. The no-tables
   note and **Choose tables** are no longer shown for that row.
3. The day capacity increases by 10, the number of slots is unchanged, and
   the assignment and occupancy remain correct after reload.

## Scenario 4: Slots sharing a table set retain independent occupancy

**Given**

1. One reusable set contains two tables with capacities 4 and 6. Slots
   A and B on D and slot C on D+1 all use that same set. A has allocations
   (2, 3), B (0, 6), and C (0, 0), giving totals 5, 6 and 0 out of 10.
2. Record the generic table-set data and each slot's persisted allocations.

**When**

1. Open D as staff, inspect A and B, navigate to D+1, inspect C, and return
   to D. Reload and verify the counts again.
2. Make a valid booking for C in a separate hiker session. After it is
   persisted, refetch the staff range and inspect A, B and C.
3. Read the generic table set through the authorized table-sets endpoint.

**Then**

1. Initially the ratios are `5/10`, `6/10` and `0/10`. The chips for the
   same table number show each slot's own count. None of the counts are
   copied into the other slots or dates.
2. Only C's occupancy changes by the new party size; A and B still show
   their original values. Total capacities remain 10 in all three slots.
3. The generic table set retains its original identity, capacities and
   table list. Its generic table DTO does not contain `bookedSeats`.
4. As a focused API companion, assign A its existing table set again
   through the real endpoint and verify its `5/10` occupancy is returned
   unchanged. The UI does not offer reassigning an already configured row.

## Scenario 5: Occupancy increases after a hiker makes a booking

**Given**

1. A future configured slot of capacity 12 has two active booked seats
   and ten free. It is open for hiker bookings, with enough available seats
   for a new party of three. An unrelated slot has recorded occupancy.
2. An employee has loaded that day and a different authenticated hiker
   has no conflicting booking for the target slot.

**When**

1. From the hiker session, complete the existing **Book a table** flow for
   three people. Wait for the successful booking and record its actual
   persisted table allocations.
2. Reload **Slots & tables** in the employee session, reselect the date
   and wait for the new staff slots response.

**Then**

1. The target now shows `5/12` and `7 free`. Its per-table counts agree
   with the old allocations plus the newly allocated three seats.
2. The total capacity and other slot's occupancy have not changed. The
   persisted active booking contributes exactly once.
3. A further successful reload retains the updated values. No automatic
   update of an already cached staff view is required.

## Scenario 6: Occupancy increases after a staff reservation

Run independent variants for an existing hiker and a temporary hiker.

**Given**

1. A staff account and a future configured slot with known capacity and
   enough free seats exist. Record its initial occupancy and allocations.
2. The account or temporary hiker prerequisite is available according
   to MH-07. Use isolated hiker identities in each variant.

**When**

1. Through the real **Reservations** flow, reserve a known party size for
   the selected hiker. Wait for successful reservation and record the
   allocated seats. Return to **Slots & tables** and refetch the day.

**Then**

1. Booked seats increase and free seats decrease by the reserved party
   size. The affected table chips agree with the actual allocation rows.
2. The staff-created reservation counts in exactly the same way as a
   self-service booking, whether or not its hiker has a login account.
3. No other slot's counts or the target's total capacity change. The
   result survives reload. Account creation and confirmation-email content
   are not re-tested here.

## Scenario 7: Occupancy reflects booking modifications

Run independent variants for increasing and decreasing party size, moving
within the same date, and moving to another date. Include one refused
modification as a negative variant.

**Given**

1. A hiker has an active, modifiable booking of four seats on a future
   slot A of capacity 12, alongside two other occupied seats. A therefore
   shows `6/12`, `6 free`. Both the original and any target slot are far
   enough in the future for the existing MH-06 change deadline.
2. A separate target B of capacity 10 already has three booked seats and
   seven free. Prepare a valid move target on the same or another date
   for the corresponding variant. Use an insufficient-capacity target for
   the refused variant and record both slots' original allocations.

**When**

1. Use **My bookings** and its **Change your booking** flow to change the
   party to six, to two, or to move the unchanged four-person booking to B.
   Wait for success in the applicable variant. For a refusal, use a real
   server refusal (for example, capacity consumed by another valid booking
   after the editor loaded) or the supported client validation; identify
   which layer refuses it and record the state immediately before the
   rejected submission.
2. Refetch the relevant staff dates and compare the values and actual
   allocation rows with the expected change.

**Then**

1. An increase produces A `8/12`, `4 free`; a decrease produces A `4/12`,
   `8 free`. Old and new allocations are not counted together.
2. A successful move produces A `2/12`, `10 free` and B `7/10`, `3 free`.
   The result holds on both dates for the cross-date variant.
3. After any accepted change, each affected table reflects the actual new
   allocations. Other bookings and capacities are preserved; reload shows
   the same updated counts.
4. A rejected change does not change the original booking or add any
   allocation attributable to that attempted change. A competing booking
   used to cause a refusal is counted normally; compare against the
   post-competition state, not the earlier snapshot.

## Scenario 8: Cancellation releases only the cancelled booking's seats

**Given**

1. A future slot of capacity 10 has two active bookings for parties of
   three and two. It displays `5/10`, `5 free`. Include an already
   cancelled historical booking whose allocation rows remain, but whose
   seats are not counted. Record all booking and allocation identities.
2. The active bookings belong to two authenticated hikers, so each can
   cancel their own booking using MH-08.

**When**

1. The first owner cancels the three-person booking in **My bookings**.
   Wait for the successful cancellation and refetch the staff day.
2. The second owner cancels the remaining two-person booking. Refetch
   the day again and reload to verify the final result.

**Then**

1. After the first cancellation, the slot is `2/10`, `8 free`. Only the
   first booking's occupied seats are released; the second booking's
   allocations still contribute to the relevant table chips.
2. After the second cancellation, it is `0/10`, `10 free` and every
   table is free. The total capacity and the configured table set persist.
3. The cancelled booking records and their historical allocation rows
   are preserved according to MH-08, with `cancelled_at` set. Neither the
   historical cancelled booking nor the newly cancelled ones count.
4. No unrelated booking, slot or allocation is changed.

## Scenario 9: An employee navigates between dates without mixing occupancy

**Given**

1. Prepare distinct slots on D, D+1 and a later date beyond the initial
   loaded range, with known different occupancy values. Prepare another
   date with no slots. Use distinct time ranges or table-set names where
   necessary to identify the fixtures.

**When**

1. Select D, navigate to D+1 and back, and select the empty day.
2. Extend the day strip through the supported navigation to the later
   date, wait for the range fetch and inspect that day. Return to D.
3. Reload the page and inspect D again.

**Then**

1. Each selected day shows only its slots, with the corresponding
   counts, table chips and total capacity. No values from another day
   appear in the selected list.
2. The empty day shows the existing empty-state message, not `0/0` or
   a fabricated free slot. It has no occupancy legend.
3. The later date is correctly loaded and displayed. After the range
   refetch and reload, D still displays its correct occupancy.
4. Cached navigation is permitted when data is already loaded. No
   assertion requires a GET on every click or automatic freshness after
   an external booking. Navigation itself does not mutate data.

## Scenario 10: Started and closed-for-booking slots remain visible

**Given**

1. On the current hut-local day prepare a configured slot that has
   started, with known active allocations, and another slot not yet
   started. Where the current time allows, include a slot whose booking
   deadline has passed but whose start has not been reached.
2. The prerequisites are seeded with valid booking and allocation rows;
   do not attempt to create a new hiker booking after its deadline.

**When**

1. Open **Slots & tables** as staff and inspect the selected day and the
   real staff slots response. Reload and inspect again.

**Then**

1. The started slot is still listed with the expected booked/total and
   free seats and its per-table occupancy. The other slots are also
   displayed with their actual values, including the closed-for-booking
   slot when that variant is feasible.
2. The staff list does not apply the hiker booking eligibility filter to
   occupancy. Existing menu-lock and other management rules are preserved.
3. Counts remain consistent after reload. The exact booking-deadline
   boundary is not re-tested here; see MH-01/MH-06 for time validation.

Use the clock strategy below if there is not enough elapsed or remaining
civil-day time to seed all variants safely.

## Scenario 11: Existing slot information and copied schedules are preserved

Run the read-only and copy variants independently.

**Given**

1. A source period contains a booked configured slot with a known menu,
   another configured slot without bookings and an unconfigured slot.
   Record their times, capacities, table sets, menus and allocations.
2. For the copy variant, an isolated aligned future continuation period
   has no slots or active bookings and is eligible for MH-09 copying.

**When**

1. Open the source day as staff. Inspect the existing controls, selected
   period, menu and table-set information, then reload the page.
2. For the copy variant, use **Copy this week** and the existing copy flow
   to copy into the empty continuation period. Wait for success and inspect
   the corresponding destination slots and original source slots.

**Then**

1. The original slot times, durations, table-set names, capacity, menus,
   day summary and existing management controls remain available as before.
   Monitoring operations do not change any recorded persistent data.
2. In the copy variant, copied configured slots have the source capacities
   and table-set assignments but zero booked seats and all seats free.
   The copied unconfigured slot still has zero capacity and no occupancy
   box. There are no copied bookings or allocations.
3. Source occupancy and allocations are unchanged. Recheck the source
   and destination after reload. This scenario does not assert that menu
   text is copied, nor duplicate the copy validation or locking suite.

## Scenario 12: Only authorized staff can read the occupancy view

Run employee, warden, hiker and unauthenticated variants with separate
sessions. Use the same known populated fixture day for each variant.

**Given**

1. A populated slot and its expected occupancy are recorded. The three
   authenticated role accounts are independent; the visitor has no session.

**When**

1. The employee and warden separately navigate to **Slots & tables**,
   select the fixture date and read the authorized staff slots endpoint.
2. A hiker and a visitor attempt direct navigation to `/slots` and issue
   direct requests to the same staff endpoint using their own contexts.

**Then**

1. Both staff roles see the same slot and table occupancy for the fixture.
   Their real GET responses succeed with `200` and the correct counts.
2. The visitor is directed to login and the hiker cannot access the staff
   view. Neither receives staff slot data. The direct API checks return
   `401` and `403` respectively, independently of UI restrictions.
3. Denied responses expose no occupancy list. No attempt modifies the
   persisted fixture. Public availability may expose free seats according
   to MH-04; that is not the staff occupancy endpoint and is not prohibited.

## Scenario 13: Loading, empty and failed reads are distinct

**Given**

1. An employee is signed in. One selectable date has a configured slot
   with zero booked seats, another is empty and a further populated day
   has known nonzero occupancy.

**When**

1. Open the staff page, observe the initial load if it is visible, and
   wait for the successful response. Select the empty and all-free days.
2. In a separate controlled failure variant, cause an initial staff slots
   read to fail without changing persisted data. Restore connectivity or
   service and reload the page; select the populated fixture day.

**Then**

1. A pending initial read does not represent zero occupancy. A successful
   empty result is distinct from a configured slot with `0/N` and
   `N free`. Only the latter has an ordinary free-state occupancy box.
2. An initial failed slots read exposes the existing generic error and
   does not invent an empty or free result. If testing a failed subsequent
   read, cached data may remain visible with the error; it is not evidence
   of a successful new read.
3. After recovery and successful reload, the actual counts appear and
   the initial error is no longer shown. The stored data is unchanged.

The fast initial loading state need not be visible on every real run.
Use a controlled delay or browser offline mode only for explicitly labelled
UI/network-contract variants if a genuine failure cannot be induced safely.
Do not claim a mocked response proves real backend failure handling. Keep
successful occupancy checks on the real API and database.

## Scenario 14: An employee monitors occupancy on a phone

**Given**

1. An employee is signed in on a representative phone viewport (for
   example 390 px wide). The fixture day includes free, partial, full and
   unconfigured slots, with a configured slot containing enough tables
   for its chips to wrap.

**When**

1. Reach **Slots & tables** through the mobile navigation and select the
   fixture day. Inspect the slot ratios, free labels and table lists;
   scroll to the lower rows, navigate to another day and back, then reload.

**Then**

1. The correct numeric and accessible occupancy data is present in all
   four cases. The legend and day navigation remain reachable. The
   unconfigured slot retains its no-tables note and **Choose tables**.
2. The ratio and remaining-seat label are readable beside the time, and
   table chips wrap without obscuring essential information or forcing
   horizontal page scrolling for the representative fixture.
3. The lower slots can be reached by scrolling. Navigation and reload
   preserve the same slot-specific values. The phone uses the same API
   and business rules as desktop; no separate occupancy logic is assumed.

## Test data and environment

1. Use the existing Playwright setup (`e2e/playwright.config.js` and
   `e2e/start-server.js`) with a real browser, frontend, backend and a
   dedicated migrated PostgreSQL database selected by `E2E_DATABASE_URL`.
   Follow the existing README and MH-06/MH-08/MH-09 fixture conventions.
   Verify the connection points to the intended test database; never run
   destructive cleanup against a development or production database.
2. Use isolated accounts, table-set names, slot IDs, dates and booking IDs.
   Choose dates with no interfering slots in the relevant ranges and use
   non-overlapping meal times. For daily totals and empty-day assertions,
   reserve a genuinely empty fixture date instead of deleting existing
   records. For weekly copying, reserve the entire source and destination
   intervals needed by the test. Do not replace someone else's schedule.
3. Seed prerequisite records with the existing schema and fixture helpers
   or real authorized API operations. For deterministic table scenarios,
   known valid `booking_table` rows are acceptable setup. For booking,
   change, cancellation and copying scenarios, perform the action under
   test through the actual supported UI or authenticated API. Do not write
   the expected post-operation occupancy into the database or mock a
   successful staff slots response.
4. Establish expected totals independently from known fixtures or the
   actual persisted allocations associated with a successful booking.
   A database read of active allocations may join `booking_table`,
   `booking`, `slot` and `hut_table`, grouped by slot ID and table ID.
   Check the party-size delta and capacity arithmetic independently;
   comparing the rendered UI only against the same GET response can
   miss a server aggregation defect. Where the allocator can choose
   several valid tables, verify the returned allocation instead of
   prescribing an unsupported distribution.
5. Use separate browser contexts or authenticated request contexts for
   hikers, employees, wardens and unauthenticated users. Observe the real
   requests and responses, await visible data, and verify persisted state
   where relevant. Close contexts and connections after each test or suite
   according to existing conventions.
6. Use Mailpit when real booking operations send email, with SMTP pointed
   to the test mail sink. Verify prerequisites according to the existing
   E2E setup. Track messages by fixture recipient/reference and clean only
   test-owned messages. Email content and notification delivery are not
   acceptance requirements of MH-12; they remain covered by their own
   stories. Do not send test messages to real recipients or globally
   clear Mailpit.
7. Clean only fixture-owned bookings (including their allocations and
   requirements), slots, table sets and accounts in an FK-safe order,
   even after failures. Track actual IDs created by UI operations and
   copied slots. Do not truncate tables, delete unrelated reservations,
   globally reset the database or delete an externally shared table set.
8. Use the existing Playwright projects and stable accessible locators.
   Keep successful full-stack checks separate from controlled UI-only
   loading/error checks. No new framework, production clock endpoint,
   test-only application behaviour or screenshot-based pixel matching
   is required for this definition.

## Clock and refresh strategy

1. Derive dates from the real server/database clock in the configured hut
   time zone (normally `Europe/Rome`) and set the browser context to the
   same zone. The staff day strip uses browser-local civil dates, while
   booking eligibility is decided by the server. Avoid fixed historical
   fixture dates and use calendar-day arithmetic across DST changes.
2. Use a comfortably future date for booking creation, staff reservation
   and cancellation; choose dates well beyond the existing two-hour
   booking closure and 48-hour change deadline wherever relevant.
   Check the actual integrated rules; do not use browser-clock changes to
   bypass server validation.
3. For Scenario 10, select times relative to the real hut-local time, with
   enough margin on both sides of any boundary. Near midnight, a current
   day may not permit both a started and a future non-overlapping slot.
   Run the started and future variants independently. If a valid started
   interval cannot safely be created that day, use a previous-date
   started fixture for the real authorized GET check and a browser
   fixed-date display variant for that same date if needed. Label this
   variant explicitly: it does not demonstrate past-day navigation or
   control the server clock. Do not wait until a boundary in a normal run.
4. `page.clock` affects the browser, not the separate backend process.
   MH-12's occupancy calculation is independent of booking eligibility
   and has no additional exact time boundary. Exact server-time booking
   restrictions belong to the relevant backend/integration tests.
5. A reload resets the selected date to the current day. Reselect the
   fixture date and synchronize with the new successful read before
   checking changed occupancy. For cached date selection, wait for the
   relevant visible list rather than waiting for a request that may not
   occur. Do not use arbitrary sleeps or impose automatic refresh.

## Regression implications

- MH-02: slot cards now show booked/total and free labels instead of the
  configured-slot capacity alone. Scope old capacity assertions to the
  total value and adapt table-chip locators; table-set editor and generic
  table-set responses are unchanged. Keep unconfigured-slot assertions.
- MH-09: the selected period is the selected day plus six days, not
  necessarily a calendar week. Copied slots must have zero occupancy and
  source occupancy must be preserved. Existing copy-lock/atomicity and
  validation tests remain responsible for their own rules.
- MH-10/MH-11: the existing menu content and menu controls are preserved;
  scope menu assertions independently of the new occupancy text.
- MH-01/MH-06/MH-07/MH-08: successful and refused booking operations retain
  their existing contracts. MH-12 checks only their effect on staff
  occupancy; avoid repeating email, dietary editor and allocation
  algorithm acceptance suites.
- Staff API snapshots and fixtures containing `StaffSlot` or
  `StaffSlotTable` must account for the required occupancy fields. Do not
  add `bookedSeats` to generic `Table`/`TableSet` responses. Inspect the
  integrated backend and frontend test suites before changing assertions.
- The current `occupancy.js` frontend unit tests are responsible for pure
  state and label helper edge cases. Keep representative E2E state and
  accessibility checks rather than duplicating the full helper matrix.

Any regression adjustments belong to the implementation task; this
definition does not change existing definitions, tests or application code.

## Out of scope and open questions

1. The PO's reply #68 puts supply preparation outside the current system.
   Inventory management, procurement, meal planning and supply quantities
   are therefore not part of MH-12.
2. Customer identities, individual party or dietary details on the
   occupancy page, staff booking modification/cancellation, slot closure
   and reconfiguration belong to other stories. Do not create additional
   management actions for them here.
3. Historical occupancy browsing, daily/weekly booked-seat aggregates,
   charts, exports and automatic refresh are not required by the current
   implementation or mockup. The mockup's questions about past days,
   aggregate totals and refresh have not been resolved by #68. The day
   heading's existing capacity summary is not a new occupancy aggregate.
4. The frontend has been reviewed statically from an open PR, not exercised
   together with the backend. Reconfirm exact accessible controls, route
   guards, regression needs and integration status once PR #250 (or its
   successor) reaches QA. Do not declare the E2E suite passing on the
   basis of this document.
5. Update the definition if the PO introduces a new requirement or the
   reviewed implementation changes the agreed contract. Record such
   changes explicitly rather than silently promoting team decisions to
   PO requirements.



