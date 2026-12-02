# Meal details mockup (MH-11)

Mockup for story **MH-11 View meal details**, used by the hiker frontend tasks, the backend tasks and their tests.

> "As a user I want to see meal times and menu so that I find options that suit my party."

**Figma (source of truth):** page *MH-11 Meal details* in [Mountain Hut – Mockups (Team 16)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=748-9172). Every element is an instance from the *Components* page. The screens start from the [menus mockup (MH-10)](../menus/README.md): the menus are the ones the staff write there, and the *Book a table* and *Check availability* screens are the same. The *Menu* dialog (a sheet on a phone) is the one of MH-10 (screen 6), with *Choose this time* instead of *Edit menu*. *Check your booking* and *Table booked* are the ones of the [dietary needs](../dietary/README.md) and [booking](../booking/README.md) mockups, with the *Menu card* of MH-10. This story adds:

- *Email / Menu*: the menu in the emails of a booking ([emails mockup](../emails/README.md), emails 1 and 3).
- *Time slot with menu*: a time of *Book a table* and *Check availability* with the first words of its menu. Variants: `State` (Default, Selected, Disabled, as *Time slot*) and `Menu` (Set, Empty). Properties: `Time`, `Seats`, `Menu` (the first words) and `Show menu` (the button shown when the first words are cut).

Same QUOTA brand, colours and fonts.

## Rules on these screens

| Source | Rule |
|---|---|
| Story | Users see the meal times of a day together with their menus, so they choose the time that suits their party. "User" means everyone who books: hikers on *Book a table*, and visitors before logging in on *Check availability*. |
| [MH-10](../menus/README.md) | The menus are the ones the staff write on *Slots & tables*. The whole menu of the chosen time in the summary and on *My bookings* ([menus mockup, screen 11](../menus/README.md)) stays as in MH-10. |
| Team choice | The whole menu of the time also follows the booking: in *Check your booking*, in *Table booked* and in the emails of the booking. |

## The flow

### Hiker and visitor: Book a table, Check availability

1. **Compare the menus of the times.** Under the free seats, each time shows **MENU** and the first words of its menu, so a party compares the times of a day without choosing them one by one (screen 1). The first words are the menu on one line: the formatting is removed, the lines (items and sub-items too) are joined with ` · `, and the text is cut after three lines with `…`. A time with no menu yet says "No menu yet" (screen 3). It can still be booked.
2. **Show the whole menu.** When the first words are cut, the card has **Show menu** under them. It opens the *Menu* dialog: under the title, the day, the time and the free seats; then the whole menu, formatted as the staff wrote it, in a box that keeps its height (a long menu scrolls inside it) (screen 2). *Choose this time* chooses that time and closes the dialog; *Close* goes back without choosing. When the first words fit, there is no *Show menu*: the card already shows the whole menu. A card is narrower on a phone, so a menu that fits on a desktop can be cut there and have *Show menu* (phone screen 1).
3. **Choose a time.** The *Your booking* summary shows the whole menu of the chosen time, as in MH-10 (screen 1). With no menu, the summary says "No menu yet for this time. You can still book it." (screen 3).
4. **Check your booking** (screen 5) shows the whole menu under the seats, so the hiker reads it once more before confirming. The box is the one of the summary: a long menu scrolls inside it. The rest of the dialog does not change.
5. **Table booked** (screen 6) shows it under what was booked, and under the dietary needs when there are any. With no menu it says "No menu yet for this time.": the table is already booked.
6. **The emails.** The confirmation and the email of a changed booking have the whole menu, formatted, when the hut has written it; the one of a cancelled booking does not ([emails mockup](../emails/README.md)).
7. **Check availability** (screen 4): a visitor who is not logged in sees the same cards, the same *Show menu* and the same menu. The answer (Available, the seats) does not depend on the menu.

The staff side (*Write / Edit the menu* on *Slots & tables*) and the menu on *My bookings* do not change: they are the ones of MH-10.

## Screens

| # | Screen | Image |
|---|---|---|
| 1 | Compare the menus of the times | ![Compare the menus of the times](01-compare-the-menus.png) |
| 2 | Show the whole menu | ![Show the whole menu](02-show-the-whole-menu.png) |
| 3 | A time with no menu yet | ![A time with no menu yet](03-no-menu-yet.png) |
| 4 | Check availability: the menus of the times | ![Check availability](04-check-availability.png) |
| 5 | Check your booking with the menu | ![Check your booking with the menu](05-check-your-booking.png) |
| 6 | Table booked with the menu | ![Table booked with the menu](06-table-booked.png) |

Screen 4 is taller than 800 px: the page scrolls.

### On a phone

The same website in a phone browser. Below 992 px (react-bootstrap `lg`) the time cards go two per row, and the whole menu of the chosen time is under the times (phone screen 1). *Show menu* opens the *Menu* sheet from the bottom, with *Choose this time* as the first button and *Close* under it (phone screen 2). On *Check availability* a time the party does not fit in stays greyed, with its menu still readable, and the bar at the bottom shows the menu of the chosen time, as in MH-10 (phone screen 3). *Check your booking* has the menu between the seats and the dietary needs, and its sheet scrolls (phone screen 4); *Table booked* has it under what was booked (phone screen 5). Phone screens 4 and 5 are taller than 844 px.

| # | Screen | Image |
|---|---|---|
| 1 | Compare the menus of the times | ![Compare the menus on a phone](phone/01-compare-the-menus.png) |
| 2 | Show the whole menu | ![Show the whole menu on a phone](phone/02-show-the-whole-menu.png) |
| 3 | Check availability: the menus of the times | ![Check availability on a phone](phone/03-check-availability.png) |
| 4 | Check your booking with the menu | ![Check your booking on a phone](phone/04-check-your-booking.png) |
| 5 | Table booked with the menu | ![Table booked on a phone](phone/05-table-booked.png) |

## Texts

| When | What the user sees |
|---|---|
| Time card, menu | **MENU** · the first words, on one line, cut after three lines with … |
| Time card, first words cut | the same, then the button *Show menu* |
| Time card, no menu | **MENU** · No menu yet |
| Menu dialog (sheet on a phone) | **Menu** · *day* · *start – end* · *N seats free*, then the whole menu, formatted. Buttons: Close, Choose this time. When the party cannot book the time there is only Close |
| Time card, menu being loaded | **MENU** · Loading the menu… |
| Time card, menu not loaded | **MENU** · The menu could not be loaded. |
| Check your booking | **Menu**, then the whole menu; with no menu: No menu yet for this time. You can still book it. |
| Table booked | **Menu**, then the whole menu; with no menu: No menu yet for this time. |
| Summary of a time that cannot be booked, no menu | No menu yet for this time. |
| Summary, *My bookings*, no menu, not logged in, server down | As in MH-10. |

## Left out on purpose

These are not in any story, so they are not here: photos of the menus or of the dishes (they can be proposed later as a separate improvement), filters by dish or by dietary need (the menus have no dietary labels, MH-10), the menus of several days side by side, prices.

## Assumptions to confirm

Not asked to the product owner; the mockup works either way:

- A time with no menu can still be booked (as in MH-10).
- The menus of the times are read one by one (`GET /api/slots/{slotId}/menu`, one request for each time of the chosen day); sending them together with the times can come later. *My bookings* gets the menu with each booking (`GET /api/bookings`).
- The email has the menu of the moment it is sent. The hut can still change it, so a note says that the latest one is in *My bookings*.

Sample data (hut, names, dates, tables, dishes) is invented for the mockup.
