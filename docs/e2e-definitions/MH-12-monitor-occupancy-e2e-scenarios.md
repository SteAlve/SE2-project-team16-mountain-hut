# MH-12 - Monitor occupancy

**Business value:** 930

> As an employee, I want to see the booked and remaining capacity of every
> time slot so that I can monitor demand and prepare accordingly.

These Given/When/Then scenarios define end-to-end coverage for the employee's
occupancy view. They are written so that they can be translated directly into
Playwright tests.

The official story has no approved clarifications yet. The scenarios therefore
cover only what the story says (booked and remaining capacity of every time
slot, for an employee) and what the existing stories already fix: how seats are
counted and assigned (MH-01, MH-02), who can enter a booking (MH-07), and how a
booking is changed or cancelled (MH-06, MH-08). The team's mockup adds no new
page: occupancy is shown on **Slots & tables**, for each slot and for each of
its tables, with a soft colour for the state of the seats. The warden does
everything an employee does, so the warden is covered as well.

Table-set and slot creation (MH-02), the weekly copy (MH-09), menus (MH-10,
MH-11), the booking flows themselves and the hiker's own pages are covered by
their own suites. They are used here only to create the bookings that change
the occupancy. The page is read-only: nobody changes a booking from it.

> **Implementation note:** the MH-12 backend (`bookedSeats` and `freeSeats` on
> each slot, `bookedSeats` on each table of `GET /api/staff/slots`) is on the
> QA baseline. The staff frontend was inspected on the `dev` branch: `SlotRow`,
> `OccupancyChips`, `OccupancyLegend` and `lib/occupancy.js` implement it, with
> unit tests for the helpers only. It is pending promotion to `qa`. Review the
> integrated page and API before writing the Playwright tests; the labels below
> are the ones of the `dev` code.

## Frontend contract for E2E testability

The implementation may use any component structure, but it must expose the
following observable behaviour to users and Playwright tests.

### Where and who

1. The occupancy is on the staff page **Slots & tables** (route `/slots`). No
   new page or navigation item is added.
2. The employee and the warden see the same figures. A hiker opening the route
   directly sees **Staff only**; a visitor is redirected to the login (as in
   MH-10).

### Figures and labels

1. Every slot with a table set shows its occupancy on the right of its row:
   `booked/total` (for example `16/20`) and, under it, `N free` or `full` when
   no seat is free. Both are visual only; the accessible text is
   `16 of 20 seats booked, 4 free` (`..., full` when full). The booked number is
   the first one.
2. Every table is a chip in the list named **Tables**, in order of number:
   visually `T5 · 3/4`, with the accessible text `3 of 4 seats booked` (`1 seat`
   for a one-seat table). Tests read these texts, not the `aria-hidden` visual
   figures.
3. The state of a slot and of each table is its colour: green when no seat is
   booked, yellow when some are, red when none is free. Colour is never the
   only sign: the figures and the `full` label say the same. The state of a slot
   comes from its totals, so one full table does not make the slot full. In the
   scenarios, **Free**, **Partly booked** and **Full** are these states, checked
   through the figures and the `full` label; the colours are not asserted. A
   list named **Colours of the occupancy** (**All free**, **Partly booked**,
   **Full**) is shown under the day title when at least one slot of the day has
   a table set.
4. A slot without a table set is unchanged from MH-02: it says **No tables yet**
   and `0 seats: hikers cannot book this time.`, offers **Choose tables** and
   shows no occupancy figure and no table chips. It is neither **Free** nor
   **Full**.
5. The day title still summarises the slots of the day and their total seats
   (for example `2 slots · 34 seats`): the day summary does not show occupancy.
6. Tests identify a slot by its time range and table-set name, scope to its list
   item, and read a table by its chip, as in MH-10. They use accessible roles,
   labels and text, not CSS classes or colours.

### Loading and errors

1. While the slots are loading the page shows a pending state (**Loading…**),
   not zero occupancy.
2. A failed load shows a visible error and a way to try again. It does not show
   `0/N` for any slot, so a failure cannot be mistaken for an empty hut.
3. A successful empty result (no slot in the period) is distinguishable from
   loading and from an error.

### Formatting

1. Dates are ISO in the API and readable in the UI, as in MH-02. A time range is
   `HH:MM–HH:MM` with an en dash.
2. The same number is never shown in two conflicting ways on the same screen
   (for example, the slot's booked seats equal the sum of its tables).

## Shared constraints

1. Only an employee or the warden can read the occupancy. The data comes from
   `GET /api/staff/slots?from=&to=`: no new endpoint is introduced.
2. **Booked seats** of a table are the seats assigned to it by bookings that are
   not cancelled, made by a hiker or by the staff, including bookings for a
   temporary hiker. A table can hold several bookings; its booked seats never
   exceed its capacity.
3. **Booked seats** of a slot are the sum of the booked seats of its tables.
   **Free seats** are the total seats minus the booked seats. The total seats
   are the sum of the capacities of the table set.
4. A slot without a table set has `0` total, booked and free seats.
5. Occupancy belongs to the slot, not to the table set. Two slots that use the
   same table set have independent occupancy.
6. A cancelled booking releases exactly its own seats and no one else's. The
   booking is kept in the database but no longer counts.
7. Seats are assigned by the system (MH-01): the whole party goes to one table
   when one has enough free seats (the one with the fewest free seats that is
   enough, a tie going to the lowest table number); otherwise it is split over
   as few tables as possible. Fixtures that need a known table use a party that
   fits one table.
8. The view is read-only and shows the state at the time it was loaded. The
   story does not ask for live updates and the page does not refresh by itself:
   after another user's booking, a reload or a change of day shows the new
   figures, and the page's own actions (adding a slot, choosing tables) reload
   the day.
9. The occupancy of a slot that has already started or is closed for booking
   is still shown (the staff list includes it).

## Scenario 1: An empty slot is shown as completely free

**Given**

1. An employee is logged in.
2. The table set **Lunch, main room** exists with tables `1` (4 seats), `2`
   (4 seats) and `3` (6 seats), `14` seats in all.
3. A future slot `12:00–13:00` uses it and has no booking.

**When**

1. The employee opens **Slots & tables** and goes to the day of the slot.

**Then**

1. The slot shows `0/14` booked and `14` free seats, with the state **Free**.
2. Table `1` shows `0/4`, table `2` shows `0/4` and table `3` shows `0/6`, each
   **Free**, in that order.
3. Nothing is saved or changed by viewing.

## Scenario 2: A hiker's booking appears in the occupancy

Run desktop and a representative phone variant independently.

**Given**

1. The slot of Scenario 1 exists with no booking.
2. An employee is logged in and has the page open in one browser context.
   A hiker is logged in in a separate context.

**When**

1. The hiker books `3` people for the slot through **Book a table** and
   confirms (**Table booked**).
2. The employee reloads **Slots & tables** (or goes to another day and back) and
   waits for the slots to load.
3. The employee opens the slot.

**Then**

1. The slot shows `3/14` booked and `11` free seats, **Partly booked**.
2. Exactly one table shows the party: `3/4` on table `1` (the lowest table of
   the smallest tables that fit), **Partly booked**. The other tables show `0`
   booked, **Free**.
3. The figures match the booking's table allocation read through the API or the
   database.

## Scenario 3: Several bookings share a table

**Given**

1. The slot of Scenario 1 exists with no booking. An employee is logged in.
2. Hiker A has an active booking of `3` people and hiker B an active booking
   of `1` person for the slot, both on table `1`.

**When**

1. The employee opens **Slots & tables** at the day of the slot.

**Then**

1. Table `1` shows `4/4` and **Full**. Tables `2` and `3` show `0` booked.
2. The slot shows `4/14` booked and `10` free seats, **Partly booked**: one full
   table does not make the slot full.
3. The two bookings together never exceed the capacity of the table.

## Scenario 4: Partly booked and full states at table and slot level

Run the variants independently.

**Given**

1. An employee is logged in. Three future slots on the same day use the
   **Lunch, main room** table set, each with its own fixture:
   - slot X has no booking;
   - slot Y has bookings that fill table `3` (`6/6`) only;
   - slot Z has bookings that fill every table (`14/14`).

**When**

1. The employee opens **Slots & tables** at that day.

**Then**

1. Slot X is **Free** and shows `0/14`, `14` free.
2. Slot Y is **Partly booked** at slot level and shows `6/14`, `8` free.
   Table `3` is **Full**; tables `1` and `2` are **Free**.
3. Slot Z is **Full** at slot level and shows `14/14`, `0` free. Every table is
   **Full**.
4. The three slots are told apart by their figures and the `full` label, not only by colour.

## Scenario 5: A party split over several tables is counted exactly

**Given**

1. An employee is logged in.
2. The slot of Scenario 1 exists with no booking. A hiker has an active booking
   of `7` people, which no single table can hold, so the system splits it over
   several tables.

**When**

1. The employee opens **Slots & tables** at the day of the slot.

**Then**

1. The slot shows `7/14` booked and `7` free seats.
2. The tables used by the booking show exactly the seats the booking allocated
   to each of them (read from the booking's table allocation through the API or
   the database); the other tables show `0`.
3. The booked seats of the tables add up to `7`, and no table shows more booked
   seats than its capacity.

## Scenario 6: Cancelling a booking releases its seats

**Given**

1. The slot of Scenario 1 exists. Hiker A has an active booking of `3` people on
   table `1` and hiker B has an active booking of `2` people on table `2`.
2. An employee has **Slots & tables** open and shows `5/14` booked, with `3/4`
   on table `1` and `2/4` on table `2`.
3. Hiker A is logged in in a separate context.

**When**

1. Hiker A cancels the booking through **My bookings** (MH-08) and confirms.
2. The employee reloads **Slots & tables** and waits for the slots to load.

**Then**

1. The slot shows `2/14` booked and `12` free seats, **Partly booked**.
2. Table `1` shows `0/4`, **Free**. Table `2` still shows `2/4`: the other
   booking is untouched.
3. The cancelled booking is still stored with its original details and a
   cancellation time; it does not count.
4. A booking that was already cancelled before the page was opened never
   contributes to the figures.

## Scenario 7: Released seats count again when the hiker books again

**Given**

1. Hiker A cancelled a booking of `3` people for the slot of Scenario 1. The
   employee sees `0/14`.

**When**

1. Hiker A books the same slot again for `2` people.
2. The employee reloads **Slots & tables**.

**Then**

1. The slot shows `2/14` booked, **Partly booked**. The cancelled booking adds
   nothing to the new one.
2. Only the active booking is reflected in the tables' figures.

## Scenario 8: A reservation entered by the staff is counted

Run the regular-hiker and temporary-hiker variants independently.

**Given**

1. An employee is logged in. The slot of Scenario 1 exists with no booking.
2. The employee enters a reservation for `4` people through **Reservations**
   (MH-07), once for a regular hiker and once, in the other variant, for a
   temporary hiker.

**When**

1. The employee opens **Slots & tables** at the day of the slot.

**Then**

1. The slot shows `4/14` booked and `10` free seats in both variants.
2. One table shows the party's seats and the others `0`, as in Scenario 2.
3. A temporary hiker's reservation counts like any other: the occupancy does
   not depend on the hiker having an account or an email.

## Scenario 9: Changing a booking moves the occupancy

**Given**

1. Two future slots on different days (or on the same day, not overlapping) use
   the same **Lunch, main room** table set and are at least 48 hours away, so
   that the booking can still be changed (MH-06). The first slot has an active
   booking of `2` people by a hiker; the second has none.
2. An employee has **Slots & tables** open and shows `2/14` on the first slot
   and `0/14` on the second.

**When**

1. The hiker changes the booking to the second slot and `3` people through
   **My bookings** (MH-06), and saves the change.
2. The employee reloads **Slots & tables** and waits for the slots to load.

**Then**

1. The first slot shows `0/14`, **Free**: the old seats are released.
2. The second slot shows `3/14`, **Partly booked**, with the party on one table.
3. A change that is refused (for example `409 NO_SEATS`) leaves both slots as
   they were.

## Scenario 10: Slots on the same day and the same table set are independent

**Given**

1. An employee is logged in. Two consecutive slots, `12:00–13:00` and
   `13:00–14:00`, on a future day use the same table set **Lunch, main room**.
2. The first slot has an active booking of `4` people on table `1`.

**When**

1. The employee opens **Slots & tables** at that day.

**Then**

1. The first slot shows `4/14` and table `1` shows `4/4`, **Full**.
2. The second slot shows `0/14` and table `1` shows `0/4`, **Free**: a booking in
   one slot does not occupy the same table in the other.
3. The two slots are listed in chronological order, each with its own figures.

## Scenario 11: Different table sets show their own capacity

**Given**

1. An employee is logged in. On a future day a lunch slot uses **Lunch, main
   room** (`14` seats) and a dinner slot uses **Dinner, terrace** (`20` seats).
2. The lunch slot has `6` booked seats and the dinner slot `10`.

**When**

1. The employee opens **Slots & tables** at that day.

**Then**

1. The lunch slot shows `6/14` and `8` free; the dinner slot shows `10/20` and
   `10` free.
2. Each slot lists only the tables of its own set, with its own capacities.
3. The remaining capacity is worked out per slot, not for the day.

## Scenario 12: A slot without tables has no occupancy state

**Given**

1. An employee is logged in. A future slot has no table set. Another slot on the
   same day has a table set and no booking.

**When**

1. The employee opens **Slots & tables** at that day.
2. The employee assigns an existing table set to the first slot (MH-02).

**Then**

1. Before the assignment the slot shows that it has no tables and `0` seats. It
   is not shown as **Full** and not as **Free**, and it lists no table.
2. The slot with a table set is **Free**, `0/N`.
3. After the assignment the slot shows the table set, its capacity and `0`
   booked: it becomes **Free**.

## Scenario 13: The occupancy of a started slot is still shown

**Given**

1. An employee is logged in. A slot that has already started (or is closed for
   booking; the backend lists it like any other slot) has an active booking of `5` people. Seed it directly in the E2E
   database, because the booking flows refuse it.

**When**

1. The employee opens **Slots & tables** at the day of the slot.

**Then**

1. The slot shows `5/N` booked and its free seats, with the tables as booked.
2. The figures are the same as the API's. The page offers no control that changes
   the booking.

## Scenario 14: The page and the API agree

**Given**

1. An employee is logged in. A slot has bookings that fill a table fully, a
   table partly and a table not at all (for example `4/4`, `2/4` and `0/6`).
   A second slot on the same day has no booking.

**When**

1. The employee opens **Slots & tables** and records the figures shown.
2. The test reads `GET /api/staff/slots?from=&to=` for that day from the same
   browser context, and, for a slot that can still be booked, the public
   `GET /api/slots`.

**Then**

1. For every slot the page shows the API's `bookedSeats`, `freeSeats` and
   `totalSeats`, and for every table its `bookedSeats` and `capacity`.
2. For every slot, `bookedSeats + freeSeats = totalSeats` and `bookedSeats` is
   the sum of its tables' `bookedSeats`.
3. For a slot open for booking, the free seats of the staff view equal the
   public `freeSeats`.

## Scenario 15: Several days and weeks each show their own figures

**Given**

1. An employee is logged in. Slots with different bookings exist on three days,
   at least two of them in different weeks.

**When**

1. The employee moves between the days or weeks of **Slots & tables**, forwards
   and back.

**Then**

1. Each slot always shows the figures of its own bookings, also after moving
   away and returning, and after reloading the page.
2. A slot never shows the figures of another slot or of another period.

## Scenario 16: Only employees and the warden can read the occupancy

Run employee, warden, hiker and visitor variants independently.

**Given**

1. Separate browser contexts for an employee, the warden, an authenticated hiker
   and a visitor. Slots with bookings of other hikers exist.

**When**

1. Each opens **Slots & tables** (`/slots`) directly. The staff also reach it
   from the navigation.
2. Each calls `GET /api/staff/slots?from=&to=` from the same context and the
   test records the status and the body.

**Then**

1. The employee and the warden see the same figures; both API calls return
   `200` with the same occupancy.
2. The hiker sees **Staff only** and the visitor is taken to the login. Neither
   sees a figure.
3. The hiker's API call is `403` and the visitor's is `401`. Neither body
   contains slots, bookings or occupancy.

## Scenario 17: A failed load is not shown as an empty hut

Run the initial-load and the reload variants independently.

**Given**

1. An employee is logged in. A slot has `5` booked seats.
2. Only the staff slots request is intercepted to fail (a network error or
   `500`); the rest of the backend is real.

**When**

1. The employee opens **Slots & tables** with the request failing.
2. The request is restored and the employee retries.

**Then**

1. The error is visible and no slot shows `0/N` or **Free**. A retry is
   available.
2. After the retry the slot shows `5/N` and its tables' figures.
3. A successful load of a period with no slot shows the empty state, not an
   error.

## Test data and environment

1. Use the dedicated, migrated PostgreSQL database in `E2E_DATABASE_URL` and the
   fixture and cleanup patterns of the existing Playwright suite (MH-07, MH-08,
   MH-10). Never fall back to the shared development or demo data.
2. Create accounts, table sets, slots and bookings with unique names and
   future dates through the existing DAO fixtures. Create the bookings that
   drive Scenarios 2, 6, 7 and 9 through the real hiker UI; seed the rest
   directly. Seed already-started slots (Scenario 13) directly, because the
   booking flows refuse them.
3. Give each scenario its own table set and slots, so that other tests'
   bookings cannot change the figures. The staff list covers a whole period:
   keep the fixtures on dates no other test uses.
4. For known tables, use parties that fit a single table (Constraint 7). For a
   split party (Scenario 5) read the allocation from the booking and compare it
   with what the page shows.
5. Use the configured `HUT_TIME_ZONE` (default `Europe/Rome`) and generate
   dates in it. Keep the slots used for bookings comfortably before the hiker
   cutoff, and the slots used for changing a booking (Scenario 9) at least
   48 hours away. The scenarios need no controlled server clock.
6. Record the occupancy before each action and compare it afterwards through the
   page, `GET /api/staff/slots` and SQL. A page that has not reloaded shows the
   old figures: always reload or change period, then wait for the request and the
   rendered result. Do not use fixed sleeps.
7. Use accessible roles, labels and text scoped to a slot's list item and to a
   table. Test the states through the accessible figures (`N of M seats booked`)
   and the `full` label; check the colours, if at all, in a separate visual test.
8. Run the desktop layout and a representative phone viewport for Scenarios 1, 2
   and 4.
9. Cleanup runs even after a failed assertion and removes only this scenario's
   records: bookings (children cascade), slots, hut tables, table sets, then
   users and their sessions.

## Points to confirm

1. The `dev` page matches the mockup as far as the code says; re-check the
   texts after promotion to `qa`. States are not exposed as text, only through
   figures and colour (Frontend contract 3): ask the team for an accessible state
   text, or a visual test, if colour must be asserted.
2. Settled by the backend on QA, so no question is needed unless the product
   owners disagree: the occupancy counts **seats** (not bookings); the warden
   and the employee read it (`requireStaff`); slots from any date are listed,
   past ones too (there is no date filter beyond `from` and `to`); every active
   booking counts, including the staff's and those for temporary hikers.
   Still worth confirming with the product owners, since the story has no
   clarification: that seats (not parties) are what "booked and remaining
   capacity" means, and whether past slots should stay visible.

## Sources

- Official story [MH-12](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-12.md).
- [MH-12 occupancy mockup](../mockups/occupancy/README.md) on the Slots & tables
  page, and the `dev` frontend (`SlotRow`, `OccupancyChips`, `OccupancyLegend`,
  `lib/occupancy.js`).
- [OpenAPI](../openapi.json) (`GET /api/staff/slots`, `StaffSlot`,
  `StaffSlotTable`) and [architecture](../architecture.md) (booking
  persistence, seating, staff routes).
- Existing E2E definitions for [MH-01](MH-1-book-a-table-e2e-scenarios.md),
  [MH-02](MH-2-define-tables-and-slots-e2e-scenarios.md),
  [MH-06](MH-6-change-booking-e2e-scenarios.md),
  [MH-07](MH-7-reserve-for-a-hiker-e2e-scenarios.md),
  [MH-08](MH-8-cancel-booking-e2e-scenarios.md),
  [MH-09](MH-9-repeat-weekly-schedule-e2e-scenarios.md) and
  [MH-10](MH-10-define-menus-e2e-scenarios.md).
