# MH-11 - View meal details

These Given/When/Then scenarios define the Playwright coverage for MH-210.
They verify that hikers and visitors can compare meal times, free seats and
menus before choosing a slot. The official story asks for meal times and menus
so users can find an option that suits their party. It lists no approved
clarifications. Per-card previews, the three-line limit and the full-menu
dialog are decisions in the merged team mockup.

MH-11 uses the saved free-text menus and formatting from MH-10. PO reply #39
covers free text and reuse. Reply #59 keeps menu changes local to their slot
and limits editing and deletion to future slots. MH-10 already covers staff
menu management, selected-slot menu rendering, **My bookings** and completed
bookings without a menu. MH-11 checks how the card previews and dialog
interact with the existing MH-01 booking and MH-04 availability flows. The
scope is text-based comparison of one day's slots.

> **Implementation note:** PR #165 merged the meal-details mockup into `dev`.
> The reviewed QA baseline includes the menu backend from PRs #163 and #173.
> PR #176, at `aeb764c`, was open and adds the MH-10 staff UI and formatted
> menu renderer. The inspected `qa`, `dev` and PR #176 revisions lack MH-11
> card previews, the reader dialog and selected-slot menu rendering in
> **Book a table** and **Check availability**. The browser scenarios require
> integration of the MH-10 menu data and rendering with those flows, plus
> responsive truncation and accessible card actions. Review the integrated
> behavior before implementing MH-211.

## Frontend contract for E2E testability

The MH-11 controls below describe the expected interface from the mockup.
Use the accessible roles and labels exposed by the integrated frontend.

### Meal time cards and menu previews

1. In **Book a table** and the **Check availability** results, each relevant
   time card shows its time range, seat availability and **Menu** content
   for the current day. Use the selected day and card time range to locate
   a card in the browser, and use the slot ID for fixture correlation.
2. Each saved menu is readable as a preview directly on its card, including
   cards the user has yet to select. Flatten the menu lines, list items and
   sub-items in their saved order with ` · ` between entries. The preview
   uses plain text without the bold, italic or list markup.
3. The card for a slot without a menu shows **No menu yet**.

### Preview truncation and Show menu

1. A preview that fits shows its complete text. When the content exceeds
   three rendered lines, the card clips it with an ellipsis and exposes
   **Show menu** for that card. A fully visible or missing menu has no
   card-level **Show menu**.
2. Truncation depends on rendered width. The same menu may fit on desktop
   and need **Show menu** on a phone.
3. Slot selection and **Show menu** are separate interactive controls.
   Each available action can be reached and activated by keyboard and
   pointer. Neither control is nested inside another interactive control.
   Activating **Show menu** leaves the slot selection untouched. The
   reader stays operable when booking selection is disabled.

### Complete menu dialog

1. **Show menu** opens a dialog named **Menu**, or the corresponding sheet
   on a phone. It identifies the slot by day, time range and free seats.
2. The full text renders bold, italic, bullets and nested list items from
   the saved menu. A long menu can be read by scrolling. The dialog offers
   **Close** and, for a bookable slot, **Choose this time**. Readers have
   no staff menu-management controls.

### Selection and dismissal

1. Opening the reader or pressing **Close** preserves the current slot
   selection, day, party size and availability search. This includes an
   empty selection when the existing flow supports it.
2. **Choose this time** for a bookable slot closes the dialog and selects
   that slot. The selected date, time, party size, menu and availability
   agree in the desktop summary or mobile presentation. The action uses
   the existing booking flow and creates no reservation.

### Availability and authentication

1. Visitors can compare menus and choose a bookable slot before login.
   The existing **Review booking** flow handles authentication when the
   visitor proceeds. Menus leave seat counts, capacity and the booking
   window unchanged.
2. The mobile availability mockup shows greyed-out times with readable
   previews. A truncated preview on an unavailable card still offers
   access to the full menu.
3. Ordinary **Book a table** blocks selection of unavailable times.
   **Check availability** can select them for inspection, with booking
   blocked. The mockup leaves the presentation of **Choose this time**
   unspecified for unavailable slots. Confirm that presentation after
   integration and preserve each flow's selection rules.

### Desktop and mobile behaviour

1. Desktop shows the meal details in a dialog. Phone layouts show a
   bottom sheet. Both provide access to the complete menu and its actions,
   including after scrolling through long content.
2. On mobile, scope the card's **Show menu** to the time card. The separate
   menu control in the availability summary applies to the selected slot.
   Use the visible desktop summary or mobile presentation for assertions.

## Shared constraints

1. Menus belong to slot IDs. Changing the day, party size or selected time
   preserves the association between each visible card and its own menu.
2. Opening, closing or choosing from a menu never creates a reservation
   or holds seats. An absent menu does not prevent an otherwise valid
   booking. The existing seat and booking-window rules remain authoritative.
3. The reviewed API exposes public `GET /api/slots` for slot dates, times,
   free seats and booking-window information. It carries no menu or preview
   field. Public `GET /api/slots/{slotId}/menu` returns the saved menu for
   one slot, with `menu: null` when absent.
4. The mockup suggests returning previews alongside slots. PR #165 did not
   establish a batch preview contract. Use the integrated data flow to
   verify real saved menus by slot ID. The test assertions concern the
   visible result, regardless of request count.

## Scenario 1: A user compares meal times and menu previews

Run the signed-in hiker and unauthenticated visitor variants independently.

**Given**

1. A future day has at least three non-overlapping slots with distinct
   menu tokens and known free-seat counts. Each slot fits the test party.
   The visitor's search interval overlaps all three slots.

**When**

1. As a hiker, open **Book a table** and choose the fixture day and party
   size. As a visitor, enter **Day**, **People**, **From** and **To** on
   the landing page and select **Check availability**.
2. Wait for the times and previews to load. Inspect all three relevant
   cards without selecting each time.

**Then**

1. The results show the correct day context. Each card displays its own
   time range, free seats and distinguishable menu, including on unselected
   cards. Menu tokens from the other slots are absent from that card.
2. The public variant remains available without authentication. Comparing
   menus leaves booking records and free-seat counts unchanged.

## Scenario 2: Short and long menu previews are displayed correctly

Run a desktop comparison and a responsive check of the same multiline menu.

**Given**

1. A day has three slots with a short menu, a long menu and a formatted
   multiline menu with a bold title, an italic bullet, a nested bullet
   and another top-level bullet. Give each preview distinct beginning and
   ending text.
2. Choose the multiline fixture so it fits at the desktop width and
   overflows at the phone width. For example, use a title and the ordered
   entries “Starters”, “Barley soup with garden herbs” and
   “Pear tart with vanilla cream”. Confirm the fixture at the integrated
   widths before fixing it in the tests.

**When**

1. Open the fixture day at the desktop viewport. Read each card's preview.
2. Inspect the same multiline menu at the phone viewport after the layout
   and previews settle.

**Then**

1. The short menu is fully readable on its own card and has no
   **Show menu**. The long menu shows three rendered lines with continuation
   clipped, an ellipsis and **Show menu**.
2. The multiline preview uses the expected order and separators, for example
   “Ridge lunch · Starters · Barley soup with garden herbs · Pear tart with
   vanilla cream”. Bold, italic and list markers are absent.
3. The multiline menu is complete on desktop without **Show menu** and
   truncated on the phone with that action. Verify actual rendered overflow
   or visible clipping together with the action, since the underlying text
   may still contain the clipped ending.

## Scenario 3: A user opens the complete formatted menu

Run a signed-in desktop reader and a public mobile reader independently.

**Given**

1. One bookable slot has a long saved menu with distinguishable first and
   last lines, bold and italic phrases and nested list items. It is long
   enough to require scrolling in the reader. A different slot has a
   distinct saved menu.

**When**

1. From **Book a table** or the **Check availability** result, open
   **Show menu** on the target card. In the desktop variant, reach and
   activate the reader action by keyboard.
2. Read the opening lines, scroll the menu to its ending and use **Close**.

**Then**

1. The **Menu** dialog or phone sheet identifies the target day, time
   range and free seats. It contains the full saved content in order,
   including the ending clipped on the card. The other slot's text is
   absent.
2. The displayed emphasis and nested lists preserve the saved formatting.
   Scope semantic formatting and list hierarchy checks to the reader.
3. On the phone, scrolling reaches the final line and the sheet makes
   **Close** and **Choose this time** reachable. The visitor reads the
   complete menu without signing in. Neither reader sees staff edit or
   delete controls.

## Scenario 4: Closing the menu preserves the previous selection

Run an unselected variant and a variant with another slot selected.

**Given**

1. Two bookable slots A and B have distinct long menus. Use the ordinary
   **Book a table** flow and choose the day without choosing a time. Use
   the empty selection supported by this entry flow. If integration makes
   the entry select a time automatically, treat that slot as A and open
   the other card. For the other variant, select A in **Check availability**
   with a search range covering both slots.

**When**

1. Record the date, party size, current selection and public search range
   when present. Open **Show menu** on B and inspect its menu.
2. Select **Close** without choosing B.

**Then**

1. Opening and closing B's menu leaves A selected or leaves the selection
   empty, according to the initial state. The dialog closes.
2. The day, party size and search range are unchanged. A previously
   selected A still owns the booking summary and its menu. With an empty
   selection the summary has no selected meal. No reservation is created.

## Scenario 5: A user chooses a meal directly from the menu dialog

Run a signed-in desktop variant and an unauthenticated phone variant.

**Given**

1. Slots A and B fit the selected party and have distinct menus. B's
   preview is truncated. In both contexts A is initially selected. Use an
   availability search covering both slots in the public variant.
2. Give the slots distinguishable seating results, for example by
   using different table numbers for the party.

**When**

1. Open **Show menu** on B, read it and select **Choose this time**.
2. Wait for the summary and availability result. Expand the selected
   menu in the phone summary if it starts collapsed. In the signed-in
   variant, open **Review booking** once to check the chosen time, then
   go back without confirming.

**Then**

1. The dialog or sheet closes and B replaces A as the selected slot. The
   summary displays B's time, the same party size and B's menu. A's menu
   is absent from the selected-slot summary.
2. The availability answer corresponds to B. **Review booking** is
   available because the party fits and the booking window is open. The
   signed-in review uses B's time and the same party size.
3. The visitor can compare and choose B before login. Choosing B and
   reading its availability leave the booking records and seats unchanged.

## Scenario 6: A slot without a menu remains bookable

**Given**

1. Slots A and B have enough free seats for the same party and both can
   be booked. A has a saved menu and B has none.

**When**

1. Compare the two cards in **Book a table**. Select A, switch to B and
   then return to A.

**Then**

1. B's card says **No menu yet**, with neither menu text from another
   slot nor a card-level **Show menu**.
2. B can be selected. Its summary says “No menu yet for this time. You
   can still book it.” Its free seats are correct and **Review booking**
   is available under the existing rules.
3. The summary follows both switches and never retains the other slot's
   menu or empty state. The check ends at selection and booking eligibility.

## Scenario 7: Menus of unavailable slots remain readable

Run a signed-in hiker variant in ordinary **Book a table** and two public
mobile **Check availability** variants independently.

**Given**

1. A future day has a bookable comparison slot A and an unavailable slot
   B with a truncated menu preview. B has too few free seats for the party
   in the hiker variant and one public variant. In the other public variant,
   B is full and visible in the results. Keep both slots inside the booking
   window to isolate capacity.

**When**

1. As a signed-in hiker, open **Book a table**, choose the day and party
   size, and leave the time unselected. As a visitor, use **Check
   availability** with a range covering A and B and note the initial
   selection. Inspect B's card in each variant.
2. Use B's card-level **Show menu**, read the complete menu and close it.
   Use the keyboard in the hiker variant and a pointer in the public
   variants. Check the selection while opening and after dismissing the
   reader.
3. In the hiker variant, check whether B's time selection is available.
   Reopen B's menu in each variant and try **Choose this time** if
   operable. Dismiss the menu if it stays open. In the public variants,
   if B is still unselected, select its time to inspect availability.

**Then**

1. B remains visible and shows its actual availability, such as **Only
   5 seats free** for a party of six or **Full**. The preview is readable
   and **Show menu** opens B's complete menu despite its unavailable state.
2. Opening and closing the reader preserve the initial selection.
   In ordinary **Book a table**, neither the card nor the dialog can
   select B. With no time selected, **Review booking** remains unavailable.
3. If the public dialog leaves B unselected, the initial selection is
   preserved until the visitor selects B for inspection. Inspecting B
   shows **Not available** and **Review booking** remains unavailable for
   B. Seat counts and reservations are unchanged in every variant.

## Scenario 8: Menu previews follow the current meal options

Run day, party size and persisted menu changes independently.

**Given**

1. For the day variant, prepare two future days with multiple slots and
   distinct menus. Give two different slot IDs an identical time range,
   one per day, with a different long menu on each.
2. For the party-size variant, prepare a slot that fits the initial party
   but has too few seats after the increase. Give it a distinct menu.
3. For saved menu changes, prepare a target and a comparison slot.
   Run independent subvariants for assigning a long menu to an empty
   slot, replacing a long menu with a short one, replacing a short
   menu with a long one, and deleting a long menu. Keep the viewport
   fixed for length changes.

**When**

1. Day variant. Open the first day, change to the second and return to the
   first. Inspect the cards on each visit and open the full menu from the
   shared time range after each day change.
2. Party-size variant. Select the target for the smaller party using
   **Book a table**, then increase the party size with **One more** until
   the slot cannot fit it.
3. Saved menu variants. Record the target and comparison previews and
   their card-level **Show menu** state. Use the supported staff menu
   endpoints or staff flow to make the fixture change, then reload the
   comparison page for the short-to-long update. For the other variants,
   reload or revisit the page. Inspect the target card and open its full
   menu when the updated preview is truncated.

**Then**

1. Day changes replace the visible previews with menus for the current
   slot IDs. Equal times on different days show their own menu and
   dialog content, with no text left over from the other day.
2. Increasing the party size updates the availability label and excludes
   the affected slot from booking review while its card keeps the same
   menu. The change in party size does not consume seats.
3. Assignment shows the new long preview and full menu. The long-to-short
   update shows the full short preview without **Show menu**. Deletion
   shows **No menu yet** without stale text or a reader action.
4. In the short-to-long update, the previously complete preview is clipped
   to three rendered lines after reload. **Show menu** becomes available
   on the target card and opens the entire updated menu, including its
   clipped ending. The comparison slot retains its own preview in every
   saved-menu variant.

## Test data and environment

1. Use a dedicated, migrated PostgreSQL database via `E2E_DATABASE_URL`.
   Follow the existing MH-04 fixture patterns for future days, table sets,
   slots, test users and existing bookings independently of demo data and
   execution order. Seed valid MH-10 menus using supported fixtures or
   `PUT /api/staff/slots/{slotId}/menu`. Use the matching staff `DELETE`
   for the removal variant. Clean up only fixture data. Use real backend
   menus for the executable browser suite.
2. Use separate signed-in hiker, unauthenticated visitor and staff setup
   contexts as needed. Use dates in the configured hut time zone and keep
   the fixtures comfortably inside the booking window. Record slot IDs,
   date, time, menu tokens and free-seat counts. Use distinct tokens in
   visible opening lines and clipped endings.
3. Use deterministic desktop and mobile widths, for example `1280 × 800`
   and `390 × 844`, and confirm the intended wrap with the integrated fonts
   and layout. Check the three-line result and the action together. Raw
   text length alone cannot establish visual truncation.
4. Use accessible roles, labels and visible text scoped to a date and
   time card, then to the named dialog or visible summary as appropriate.
   Wait for the relevant requests or visible results, including after
   revisiting the page. Use no fixed sleeps.
5. Complement browser assertions with the test fixtures or API to compare
   booking records and free seats before and after reader actions. Preserve
   existing availability and booking rules. Verify saved menu changes
   after navigation or reload.

## Sources

- [Official MH-11 story](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-11.md)
  and [MH-10 story](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-10.md).
- PO answers on [free text and reuse (#39)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/39#issuecomment-6797804356)
  and [slot-specific edits and future deletion (#59)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/59#issuecomment-7215713082).
- [Merged meal-details mockup PR #165](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/165)
  and [reviewed dev mockup with four desktop and three phone screens](https://github.com/SteAlve/SE2-project-team16-mountain-hut/blob/2a6ddbc0aaa24ce429d1cbeb8eeaad82ba41927f/docs/mockups/meal-details/README.md).
- [MH-10 menus mockup](../mockups/menus/README.md),
  [booking mockup](../mockups/booking/README.md) and
  [availability mockup](../mockups/availability/README.md).
- [OpenAPI](../openapi.json), [architecture](../architecture.md),
  [backend PR #163](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/163),
  [backend PR #173](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/173)
  and [staff frontend PR #176](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/176).
- [MH-10 E2E definition](MH-10-define-menus-e2e-scenarios.md),
  [MH-01 E2E definition](MH-1-book-a-table-e2e-scenarios.md) and
  [MH-04 E2E definition](MH-4-check-availability-e2e-scenarios.md).
- [Booking and availability page](../../client/src/pages/BookTablePage/BookTablePage.jsx),
  [time-slot control](../../client/src/components/TimeSlot/TimeSlot.jsx),
  [booking selection hook](../../client/src/hooks/useBookTable.js),
  [public availability hook](../../client/src/hooks/usePublicAvailability.js) and
  [slot API client](../../client/src/api/slots.js).
- [E2E setup](../../README.md),
  [Playwright configuration](../../e2e/playwright.config.js) and
  [MH-04 Playwright fixtures](../../e2e/tests/mh-4-check-availability.spec.js).
