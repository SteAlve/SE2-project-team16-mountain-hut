# MH-12 - Monitor occupancy frontend manual test report

## Scope and result

This report documents a **manual browser test session** of **MH-12 - Monitor occupancy** in the QUOTA Mountain Hut application. The tester verified the occupancy shown on the staff page **Slots & tables**: the numbers of each table chip and of each slot, the colours and the legend, how they change when hikers book, cancel and move a booking, the layout on a phone and on narrower windows, and who can open the page. A second group of checks repeats the fixes of earlier stories that the tester considered most at risk.

The checks follow the [MH-12 E2E scenarios](../e2e-definitions/MH-12-monitor-occupancy-e2e-scenarios.md), the [Occupancy mockup](../mockups/occupancy/README.md), the product owner's clarification (PO issue 68) and the actual observable frontend behaviour.

**Result: 30 manual checks performed, 29 Pass, 1 Fail.** All 7 checks of the earlier fixes passed. The failure comes from the layout checks: a table set with a very long name without spaces leaves its container in three places (MH12-M19, [issue 290](https://github.com/SteAlve/SE2-project-team16-mountain-hut/issues/290)).

| Run details | Value |
| --- | --- |
| Date | 15 December 2026 |
| Tester | Stefano Alverino |
| Branch / commit | `qa` / `3f242b9` |
| Environment | Local QUOTA deployment using Docker Compose, built from the source (`docker compose up --build`) |
| Application | `http://localhost:3001` (frontend and API) |
| Email capture | Mailpit, `http://localhost:8025` |
| Responsive viewports | **390 × 844**, 360 px, 320 px, 991 px and 992 px wide, and a 200% zoom |
| Database | PostgreSQL database of the Docker Compose application, seeded with `docker compose exec app node scripts/seed.js` on the test day |
| Test accounts | Seeded employee: James Taylor (`james.taylor@quota.example`); seeded hikers: Lucas Bennett (`lucas.bennett@quota.example`) and Marta Conti (`marta.conti@quota.example`) |

`qa` does not have the frontend of MH-23 yet (registration in two steps, party members), so the registration checks were run on the single-form registration of `qa`.

## Summary

### What worked

| Group | What was verified | Checks |
| --- | --- | --- |
| Numbers | An empty day, a partly booked slot, a full table, a full slot, a large party, a hiker's booking and two slots that share a table set | M01 - M07 |
| Changes | Cancel, rebook and move a booking; party size up and down; no automatic refresh; the menu; adding slots with and without tables; the legend | M08 - M15 |
| Times | A slot that starts in less than two hours, before and after its start | M16, M17 |
| Layout | Phone, two tables of 60 seats at 360 and 320 px, the breakpoint at 991 and 992 px, 200% zoom | M18, M20 - M22 |
| Access | `/slots` as a hiker and as a visitor | M23 |
| Earlier fixes | Past departure, the hut as start and end of a hike, typed party size, dietary guests, other requests, the "+N" chip and the limit of the menu | R01 - R07 |

### Findings

Confirmed by the tester in the browser:

| Finding | Check | GitHub issue |
| --- | --- | --- |
| A table set name without spaces never wraps: it spills out of the card in **Choose tables**, is cut by the edge of the card in the slot row and goes outside the panel **Table sets**, taking the count of tables and seats with it | MH12-M19 ❌ | Issue 290 |

## Checklist

Result: ✅ pass, ❌ fail. The table below uses the numbering of this report; the day used is one with three slots (S1, S2, S3) at least three days ahead.

### Occupancy of MH-12

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH12-M01 | As the employee, open **Slots & tables** on a day with three slots that nobody has booked. | Each slot shows `0/N` in a green box with the free seats; every table chip reads `T<n> · 0/<seats>` in green; the seats of the chips add up to N; the legend *All free*, *Partly booked*, *Full* is shown. | ✅ | |
| MH12-M02 | Reserve 3 seats on S1 for Marta Conti from **Reservations**. | S1 shows `3/N` in yellow, and exactly the tables that received the seats show them in their chips. | ✅ | |
| MH12-M03 | Fill one table of S1 completely. | That chip turns red; the slot stays yellow. | ✅ | |
| MH12-M04 | Fill the whole of S1. | The slot box reads `full` in red, and **Reservations** shows the slot as full. | ✅ | |
| MH12-M05 | Reserve a party of 13 or more people. | The number of the slot box is the sum of the chips; the seats are shared out over the tables as booked. | ✅ | |
| MH12-M06 | As Lucas Bennett, book 1 seat on S2; then look at S2 as the employee. | The seat is added to S2 on a table, and the slot box goes up by one. | ✅ | |
| MH12-M07 | Use the same table set for two slots and book one of them. | The other slot stays unchanged. | ✅ | |
| MH12-M08 | As Lucas, cancel the booking of M06. | The seats are free again on the same tables. | ✅ | |
| MH12-M09 | As Lucas, book the same slot again. | The seats are counted once, not twice. | ✅ | |
| MH12-M10 | As Lucas, move the booking to another slot. | The old slot goes down and the new one goes up by the same number of seats. | ✅ | |
| MH12-M11 | Increase the number of people of a booking, then reduce it. | No seat stays on a table that is no longer used. | ✅ | |
| MH12-M12 | Keep **Slots & tables** open, book from another browser, then change the day and come back. | The page does not refresh by itself, not even when the day is changed (intended: the page reloads on **F5**); after **F5** the numbers are right. | ✅ | |
| MH12-M13 | On a booked slot, write, edit and delete the menu. | The seats of the slot never turn into `0/N`, `NaN` or `undefined`. | ✅ | |
| MH12-M14 | Add a slot with tables and one without, then use **Choose tables**. | With tables the slot reads `0/N` at once; without tables it reads `0 seats` and has no fraction. | ✅ | |
| MH12-M15 | In a day where you add only a slot without tables, look at the legend; then give that slot tables. | The legend is not shown while no slot of the day has tables, and it appears when the slot is given tables. | ✅ | |
| MH12-M16 | Open a slot of today that starts in less than two hours. | A hiker can no longer book it; the employee sees the number of the slot box. | ✅ | The slot had no bookings, so the employee sees `0/N`, which is right. |
| MH12-M17 | After the start of that slot, reload the page. | The number of the slot box does not change and the slot cannot be booked. | ✅ | The slot box stays at `0/N`, as it should for an empty slot. |
| MH12-M18 | Look at the page on a **390 × 844** screen. | The occupancy box is beside the time, the table chips wrap and there is no horizontal scroll. | ✅ | |
| MH12-M19 | Create a table set with a name of about 100 letters without spaces and about 12 tables or more, give it to a slot and look at **Table sets**, the slot row and **Choose tables**. | The name wraps or is shortened, stays inside its card and does not cover the occupancy box. | ❌ | The name never wraps and leaves its container in three places: in **Choose tables** it spills out of the selected card, in the slot row it is cut by the edge of the card, and in **Table sets** it goes outside the panel with `15 tables · 117 seats`. The occupancy box is not covered at desktop width. See [issue 290](https://github.com/SteAlve/SE2-project-team16-mountain-hut/issues/290). |
| MH12-M20 | A table set with two tables of 60 seats, all of them booked, at 360 and 320 px. | `120/120 full` is shown whole and does not go over the time. | ✅ | |
| MH12-M21 | Make the window 991 and then 992 px wide. | Nothing overlaps at either width. | ✅ | |
| MH12-M22 | Zoom the page to 200%. | Everything stays readable. | ✅ | |
| MH12-M23 | Open `/slots` as a hiker and as a visitor who is not logged in. | The hiker sees **Staff only**; the visitor is sent to the login. | ✅ | |

### Fixes of earlier stories

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH12-R01 | As a hiker, register a hike with a departure in the past (fix of issue 172). | `The departure cannot be in the past.` and the hike is not registered. | ✅ | |
| MH12-R02 | Look at the start and the end of a registered hike in the form, on the card and in the email on Mailpit (fix of issue 242). | Both are Rifugio Alpe Lunga; the goal is called **Hike destination**. | ✅ | |
| MH12-R03 | Type the party size by hand in a stepper: empty, `0` and a very large number (fix of issue 150). | A valid number counts at once; the others are marked in red and change nothing. | ✅ | |
| MH12-R04 | Give dietary needs to 4 guests of 4, then reduce the party to 3, in the booking and in **Change your booking** (fix of issue 152). | A red alert tells that the dietary needs are for more guests than the party has. | ✅ | |
| MH12-R05 | Write something in **Other requests** (fix of issue 151). | It is shown in the summary without pressing **Edit**. | ✅ | |
| MH12-R06 | Book with more than 5 dietary needs and open **My bookings** (fix of issue 154). | The chip **+N** shows all the needs and **Show less** folds them again (on a phone, after the first 2). | ✅ | |
| MH12-R07 | Paste more than 2000 characters in the menu of a slot (fix of issue 229). | The text stops at 2000 characters and the line being written stays visible. | ✅ | |

## Observations

| ID | Observation |
| --- | --- |
| O-01 | The three rules that style the name of a table set (`.setName` in `client/src/components/SlotRow/SlotRow.module.css`, `.name` in `TableSetsCard.module.css` and `.name` in `TableSetOption.module.css`) only set the size and the weight of the font, with no `overflow-wrap` and no `min-width: 0`, so a name without spaces cannot wrap. This comes from reading the code, not from a further test. |
| O-02 | The name of a table set has no maximum length: the form only checks that it is not empty (`client/src/lib/tableSets.js`). |

## Sources

- [MH-12 - Monitor occupancy](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-12.md)
- [MH-12 E2E scenarios](../e2e-definitions/MH-12-monitor-occupancy-e2e-scenarios.md)
- [Occupancy mockup](../mockups/occupancy/README.md)
- Product owner's clarification, PO issue 68
- Issues of the earlier fixes: 85, 86, 87, 90, 109, 150, 151, 152, 154, 155, 156, 172, 177, 185, 229 and 242
