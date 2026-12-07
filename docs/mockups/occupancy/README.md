# Occupancy mockup (MH-12)

Mockup for story **MH-12 Monitor occupancy**, used by the staff frontend and backend tasks and their tests.

> "As an employee I want to see the booked and remaining capacity of every time slot so that I can monitor demand and prepare accordingly."

No new page: [Slots & tables](../slots/README.md) now also shows, for every slot, how many seats are booked on each table and in the whole slot.

**Figma (source of truth):** page *MH-12 Monitor occupancy* in [Mountain Hut – Mockups (Team 16)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=908-4833). The screens start from the [slots](../slots/README.md) and [menus](../menus/README.md) mockups and follow the page as it is in the app today (day strip and *Selected period* box). This story adds to the *Components* page:

- *Table chip with occupancy*: a table of a slot, as `T5 · 3/4`. Variants: `State` (Free, Partial, Full).
- *Slot row with occupancy*: the slot row with the coloured chips and the occupancy box instead of the total seats. Variants: `State` (Free, Partial, Full) and `Size` (Desktop, Phone). When the chips do not fit on one line, they wrap.

It also adds six colours (see *Colours*). The existing *Table chip* and *Slot row* are not changed. Same QUOTA brand and fonts.

## Rules on these screens

| Source | Rule |
|---|---|
| Story MH-12 | The employee sees the booked and the remaining capacity of every time slot. |
| Team decision (not yet confirmed by the product owner) | No new page: the occupancy is shown on *Slots & tables*. |
| Team decision (not yet confirmed by the product owner) | The occupancy is shown for the whole slot and for each of its tables. |
| Team decision (not yet confirmed by the product owner) | The numbers are **booked / seats**: `16/20` means 16 seats booked out of 20. The slot also says how many seats are free. |
| Team decision (not yet confirmed by the product owner) | Green when no seat is booked, yellow when some are booked and some are free, red when no seat is free. |
| Team decision (not yet confirmed by the product owner) | A slot of today that has already started still shows its occupancy. |
| Team decision (not yet confirmed by the product owner) | The occupancy is as current as the slots of the page: it does not refresh by itself. |
| As on the other staff screens | The warden sees the same page as the employee. |

## The flow

1. The employee opens **Slots & tables** and picks a day, as before.
2. Each slot with tables shows on the right a coloured box: `booked/seats`, and under it the free seats (*4 free*) or *full* (screen 1).
3. Each table chip shows `booked/seats` for that table, with the same three colours. Tables are shared between parties, so the free seats of a partly booked table can still be booked.
4. A legend under the day title explains the colours: *All free*, *Partly booked*, *Full*.
5. A slot without tables has nothing to count: it looks as before (dashed, 0 seats, *Choose tables*) and has no occupancy colour (screen 2).

Everything else on the page works as before: day strip, *Copy this week*, *Add a slot*, menus and *Table sets*. The line beside the day (*3 slots · 82 seats*) still counts all the seats, not the booked ones.

## Screens

| # | Screen | Image |
|---|---|---|
| 1 | Occupancy of the slots of a day | ![Occupancy of the slots of a day](01-occupancy-of-a-day.png) |
| 2 | A day with a slot without tables | ![A day with a slot without tables](02-slot-without-tables.png) |

Both screens are taller than 800 px: the page scrolls.

### On a phone

The same website in a phone browser. Below 992 px (react-bootstrap `lg`) the occupancy box sits beside the time, with the free seats on the same line, and the table chips wrap under the name of the table set. The rules and the colours are the same as on a computer.

| # | Screen | Image |
|---|---|---|
| 1 | Occupancy of the slots of a day | ![Occupancy of the slots of a day on a phone](phone/01-occupancy-of-a-day.png) |
| 2 | A day with a slot without tables | ![A day with a slot without tables on a phone](phone/02-slot-without-tables.png) |

## Fields and rules

| Part | Rule |
|---|---|
| Booked seats of a table | The sum of the seats given to that table by the bookings of this slot that are not cancelled, whether made by a hiker or by the staff. |
| Booked seats of a slot | The sum of the booked seats of its tables. |
| Free seats | Seats minus booked seats. |
| State of a table or of a slot | **Free**: booked = 0. **Full**: booked = seats. **Partial**: anything in between. The state of the slot comes from its totals: for example, one full table and the others empty make the slot *Partial*. |
| Table chip | `T<number> · <booked>/<seats>`, tables in order of number. For screen readers: "<booked> of <seats> seats booked". |
| Slot box | `<booked>/<seats>`, under it "<free> free", or "full" when no seat is free. |
| Slot without tables | As before: 0 seats, no booked/free numbers. |
| Colour | Never the only sign: the numbers and the word *full* say the same. |

## Colours

Same names as the Figma variables, to be added to `client/src/index.css`.

| State | Background | Text |
|---|---|---|
| Free (green) | `--free-soft: #e4f2e7` | `--free: #1f6b3b` |
| Partial (yellow) | `--partial-soft: #fcf1d3` | `--partial: #855800` |
| Full (red) | `--full-soft: #fbe6e4` | `--full: #a3271e` |

## Data needed from the server

Today `GET /api/staff/slots` gives the tables and the total seats of each slot, but not the booked ones. The page needs the **booked seats of each table of each slot**; the totals follow from them. The booked seats belong to the slot and not to the table set, because the same set can be given to many slots. `docs/openapi.json` has to be updated with the new fields.

Errors and loading are the same as in the [slots mockup](../slots/README.md): this story adds no new message.

## Left out on purpose

These belong to other stories or were not asked for:

- Who booked each table, the party members and their dietary needs.
- Changing or cancelling a booking from this page (MH-13, MH-15).
- A total of booked seats per day or per week.
- Charts, history and exports.

## Open questions

These are for the product owner. Until they are answered, the mockup follows the team decisions above.

- **Past days.** Does the employee also need the occupancy of past days? The page starts from today.
- **Total per day.** Is the occupancy of each time slot enough, or is a total per day also needed?
- **What "prepare accordingly" needs.** Are booked and free seats enough, or should the employee also see other information, such as the dietary needs of each slot?
- **Refresh.** Must the occupancy update by itself while the page is open, or is it enough that it is current when the page is loaded?

The days, times, table sets, menus and bookings of the screens are examples.
