# MH-12 — Monitor occupancy

MH-12 requires employees to see the booked and remaining capacity of every
time slot. The Product Owner confirmed that obtaining supplies for the number
of guests falls outside the current system.
[Official MH-12 story](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-12.md) ·
[Clarification #68](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/68#issuecomment-7553387728)

The team's choices for **Slots & tables** (`/slots`) include per-table counts,
visual states, the legend, warden access, visibility after booking closes,
the phone layout and refresh behaviour.
[Occupancy mockup](../mockups/occupancy/README.md) ·
[Figma designs](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=908-4833)

> Before implementing the Playwright tests, verify that the integrated `qa`
> baseline includes both the occupancy UI and the staff slots API described here.

## Occupancy contract

- `GET /api/staff/slots?from=YYYY-MM-DD&to=YYYY-MM-DD` lists staff slots in the
  inclusive date range. Use the `StaffSlot` and `StaffSlotTable` schemas in
  OpenAPI as the contract. The GET example predates the required occupancy
  fields. [OpenAPI specification](../openapi.json)
- Count allocated seats for each slot and table by summing
  `booking_table.seat_count` for bookings with `cancelled_at IS NULL`.
  Hiker bookings and staff reservations both contribute. Allocations have
  strictly positive seat counts.
  [Booking schema migration](../../server/migrations/001_booking_schema.sql)
- Each table's `capacity` comes from `hut_table.seat_capacity`. Slot
  `totalSeats` sums those capacities, `bookedSeats` sums the table booked
  seats, and `freeSeats` is the difference. Generic `TableSet` and `Table`
  data describe reusable capacity. Slot-specific booked counts appear only
  on the staff slot representation.
- With `tableSet: null`, all three slot counts are zero and the card uses
  the existing unconfigured presentation. Started and closed-for-booking
  slots remain visible to authorized staff. MH-12 adds no visible
  booking-closed badge.
- Monitoring is read-only. The staff page can reuse loaded date data and
  has no automatic occupancy polling or refresh. A successful reload reads
  current persisted occupancy.

## S1 — Staff views slot occupancy states

**Given** an employee and an isolated date with four non-overlapping slots.
Three slots have capacity 20 each, with 0, 8 and 20 active allocated seats,
respectively. The fourth has no table set.

**When** the employee opens **Slots & tables** and selects the date after
the relevant staff slots read succeeds.

**Then** the three configured cards show `0/20` and `20 free`, `8/20` and
`12 free`, and `20/20` and `full`, in the free, partial and full visual
states. The full card has zero free seats in the API. The cards expose
equivalent screen-reader text, such as `8 of 20 seats booked, 12 free` and
`20 of 20 seats booked, full`. The legend lists **All free**, **Partly
booked** and **Full**, and the day summary reads `4 slots · 60 seats`.
The unconfigured card shows **No tables yet**, `0 seats` and **Choose
tables**, without a ratio, table chips or full styling. Its API response has
`tableSet: null` and zero total, booked and free seats.

**Started-slot variant.** Seed a configured slot that has already started,
with active allocated seats, and check its actual staff API values, slot
labels and table counts. Use a start comfortably before the current hut
time. Near midnight, use an isolated previous-day fixture and set only the
staff browser's date to that service day before loading the page. The
variant verifies occupancy after booking closes, with no booking-closed
badge.

## S2 — Staff views individual table occupancy

**Given** a configured slot with the following tables, created out of
table-number order.

| Table | Capacity | Booked seats |
| --- | ---: | ---: |
| T1 | 4 | 0 |
| T2 | 4 | 2 |
| T3 | 6 | 6 |
| T4 | 1 | 1 |

Seed four valid active bookings for distinct hikers. Allocate a party of six
across T2 (1) and T3 (5), and place one further single-seat booking at each
of T2, T3 and T4. T1 has no allocation rows. Every seeded allocation has
a positive seat count.

**When** the employee selects the fixture date and inspects the target
card's **Tables** list.

**Then** the chips appear in T1–T4 order with `0/4`, `2/4`, `6/6` and `1/1`
and the free, partial, full and full visual states. API capacities match the
persisted `hut_table.seat_capacity` values. Each chip exposes its table
number and booked-seat description, including `0 of 4 seats booked` and
`1 of 1 seat booked`. The table counts sum to the partial slot's `9/15`,
with `6 free`.

## S3 — Slots sharing a table set retain independent occupancy

**Given** one table set with capacities 4 and 6. Slots A and B on date D and
slot C on D+1 all use that set. Seed active table-seat counts of `(2, 3)`,
`(0, 6)` and `(1, 0)`, respectively, and omit allocation rows for the zero
entries. Snapshot the fixture's slots, table set, tables, bookings and
allocations, and record its authorized `GET /api/staff/table-sets` entry.

**When** the employee reads D, selects D+1 and returns to D. A warden in a
separate authenticated context opens D+1.

**Then** A shows `5/10` and `5 free`, B shows `6/10` and `4 free`, and C
shows `1/10` and `9 free`. Each card's table counts match its own
allocations, including C in the warden view. Read the generic table-set
entry again and verify it is unchanged, with the original table numbers
and capacities and no `bookedSeats` fields. The fixture's persisted records
match the initial snapshot.

## S4 — Booking increases occupancy after reload without polling

**Given** a future slot with two six-seat tables, two initially booked seats
and ten free, plus another slot on the same date with known occupancy.
The target is eligible for hiker booking under the real server clock. In the
employee context, call `page.clock.install({ time: new Date() })` before
loading **Slots & tables**. Select the fixture date and let the initial staff
slots reads settle. Confirm `2/12` and `10 free`, then use `page.clock.pauseAt`
with a nearby instant ahead of the running browser clock.

**When** a separate authenticated hiker context uses
`GET /api/slots/{slotId}/seating` and `POST /api/bookings` to book three seats.
Start collecting requests before this booking and keep the staff page idle.
Count only requests from the observed staff page with method `GET` and
pathname `/api/staff/slots`, regardless of query range. After `201`, verify
the active booking and its three persisted seats. Confirm the staff display
still shows its initial counts and advance the paused clock with
`page.clock.runFor(10 * 60_000)` to exercise scheduled callbacks.

**Then** the staff card still shows `2/12` and `10 free` before manual
reload, and the observation records zero matching requests. Initial loads,
intentional reloads and user-triggered reads sit outside the observation
window. End the capture, resume the clock, reload the page and reselect the
fixture date after the fresh staff read. The card now shows `5/12` and
`7 free`. Each table shows its initial active seats plus the new persisted
allocations. Capacity and the unrelated slot's occupancy stay the same.
This verifies the team's current refresh behaviour. The browser clock
leaves backend time and booking eligibility intact.

**Staff reservation variant.** Start from the same fixture in an independent
run. For a different existing hiker, use an authorized staff context and
`GET /api/staff/slots/{slotId}/seating` followed by `POST /api/staff/bookings`
to reserve three seats. After `201`, verify the persisted booking and the
same `5/12`, `7 free` and per-table delta after reload.

## S5 — Booking modification updates occupancy

**Given** two configured slots on the same fixture date, both starting more
than 48 hours from the real server time. Slot A has capacity 12 across two
six-seat tables, with a four-person booking at T1 and two other booked seats
at T2. Slot B has capacity 10 across two five-seat tables and three seats
booked at T1. The moving hiker owns no booking in B. The employee sees A at
`6/12` and B at `3/10`. Record an unrelated slot's counts on that date.

**When** the owner moves the four-person booking to B using
`PATCH /api/bookings/{bookingId}` with B's `slotId`. Wait for `200` and
reload the employee view, reselecting the fixture date.

**Then** A shows `2/12` and `10 free`, with T1 at `0/6` and T2 at `2/6`.
B shows `7/10` and `3 free`. Its chips sum the original three seats and the
move's actual persisted replacement allocations. The moved booking still
has four seats, all allocated in B. The old allocations are gone, and
capacities and the unrelated slot's occupancy stay the same.

## S6 — Cancellation releases only the relevant seats

**Given** a configured slot with two five-seat tables. One hiker has three
active seats at T1 and another has two at T2. A historical cancelled booking
retains positive allocations of two seats at T1 and one at T2. The staff
view shows `5/10` and `5 free`, with `3/5` and `2/5` on the chips. Record an
unrelated slot's counts.

**When** the first booking's owner cancels it through
`DELETE /api/bookings/{bookingId}`. After `204`, reload the staff page and
reselect the fixture date.

**Then** the card shows `2/10` and `8 free`, with T1 at `0/5` and T2 at `2/5`.
The newly cancelled booking has `cancelled_at` set and retains its
allocations as history. Only the other active booking contributes. The
updated counts appear again after a second reload, and the capacity and
unrelated slot's occupancy stay the same.

## S7 — Staff monitors occupancy on a phone

**Given** an employee browser at a fixed **390 × 844 CSS-pixel** viewport.
Use four non-overlapping slots on one date. The three configured slots
share a set of eight two-seat tables. The free slot has no bookings, the
partial slot has two seats booked at T1 and one at T2, and the full slot
has two on each table. The fourth slot has no table set.

**When** the employee opens **Slots & tables**, selects the fixture date
and scrolls normally through the cards.

**Then** the configured cards show `0/16` and `16 free`, `3/16` and `13 free`,
and `16/16` and `full`, with correct per-table counts, visual states and
accessible descriptions. The unconfigured card keeps its zero-seat
presentation. The ratio and free label share one readable line beside the
slot time. The chips wrap across multiple rows below the table-set name,
the legend is visible and reachable, and the lower cards come into view
through vertical scrolling. The document has no horizontal overflow and the
wrapped chips stay within their cards.

## Playwright implementation

- Use the existing Playwright setup, real frontend and backend, and a
  dedicated migrated PostgreSQL database via `E2E_DATABASE_URL`. Use the
  existing Mailpit configuration when operations send email.
  [Playwright config](../../e2e/playwright.config.js) · [Repository E2E setup](../../README.md)
- Use isolated authenticated contexts and test-owned users, table sets, slots
  and bookings. Choose relative fixture dates using the real server time in
  `HUT_TIME_ZONE` (default `Europe/Rome`) and set the browser context to that
  zone. Use calendar-day arithmetic and leave ample time before eligibility
  cutoffs for booking and modification operations.
- Seed valid prerequisites with existing fixtures and helpers where available.
  Calculate expected counts independently from known capacities and active
  allocations, including persisted allocations from real booking operations.
  Clean up by test-owned IDs in foreign-key-safe order. Delete bookings with
  their dependent rows before slots and tables. Use only the dedicated E2E
  database for setup and cleanup.
- Scope stable role, label and text locators to the selected date and slot
  time range. Check visible ratios and screen-reader text separately because
  the ratios are `aria-hidden`. Verify state colours with representative
  computed styles from the mockup. Synchronize on real responses and rendered
  state. Within a loaded range a date selection can use cached data. Use real
  successful occupancy responses and avoid arbitrary sleeps.

## Related coverage

- Booking creation, availability and allocation rules stay with their
  existing suites. S4 checks the persisted occupancy delta.
  [MH-01](MH-1-book-a-table-e2e-scenarios.md) · [MH-04](MH-4-check-availability-e2e-scenarios.md)
- Table assignment, slot configuration, staff access, and generic loading,
  empty and error states stay with the existing staff tests.
  [MH-02](MH-2-define-tables-and-slots-e2e-scenarios.md)
- Booking lifecycle workflows, validation, account setup and emails stay with
  their existing suites. S4–S6 check the occupancy effects.
  [MH-06](MH-6-change-booking-e2e-scenarios.md) · [MH-07](MH-7-reserve-for-a-hiker-e2e-scenarios.md) ·
  [MH-08](MH-8-cancel-booking-e2e-scenarios.md)
- Schedule copying and its navigation stay with MH-09. Copied slots start
  without bookings or allocations, so all configured seats are free, and
  source occupancy stays unchanged. [MH-09](MH-9-repeat-weekly-schedule-e2e-scenarios.md)
