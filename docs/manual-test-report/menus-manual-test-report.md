# MH-192 — Menus frontend manual test report

## Scope and result

This report documents a **manual browser test session** of **MH-10 — Define menus** in the QUOTA Mountain Hut application. The tester verified how an employee and the warden write, format, reuse, edit and delete the menu of a slot on **Slots & tables**, the validation of the menu, on desktop and on a phone viewport.

The checks were based on the [MH-10 E2E scenarios](../e2e-definitions/MH-10-define-menus-e2e-scenarios.md), the [Menus mockup](../mockups/menus/README.md), the [OpenAPI contract](../openapi.json), the product owner's clarifications ([#39](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/39), [#55](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/55), [#59](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/59)) and the actual observable frontend behavior.

**Result: 48 manual checks performed , 48 Pass, 0 Fail, 1 suggestion on MH-10-31.** 

| Run details         | Value                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date                | 1 December 2026                                                                                                                                                                            |
| Tester              | Audenino Paolo                                                                                                                                                         |
| Task                | [https://polito-se2-26-16.youtrack.cloud/issue/MH-192](https://polito-se2-26-16.youtrack.cloud/issue/MH-192)       |
| Branch / commit     | `qa` / `e2de246`                                                                                                                                                                  |
| Environment         | Local QUOTA deployment using Docker Compose, built from the source (`docker compose up --build`)                                                                                          |
| Application         | `http://localhost:3001` (frontend and API)                                                                                                                                                |
| Browser             | Google Chrome with DevTools                                                                                                                                                                 |
| Responsive viewport | **390 × 844**                                                                                                                                                                        |
| Database            | Local PostgreSQL database used by the Docker Compose application, seeded with `node scripts/seed.js` on the test day                                                                      |
| Test accounts       | Seeded employee: James Taylor (`james.taylor@quota.example`); seeded warden: Emily Parker (`emily.parker@quota.example`); seeded hiker: Lucas Bennett (`lucas.bennett@quota.example`) |

## Method and test data

The tester used the real running frontend and backend. Chrome DevTools **Network → Fetch/XHR** was used to observe `PUT /api/staff/slots/{slotId}/menu`, `DELETE /api/staff/slots/{slotId}/menu`, `GET /api/staff/menus` and `GET /api/slots/{slotId}/menu`, and to verify that cancelling, going back or failing validation sends no write request. The **Elements** panel was used to check that bold and italic text and the nested lists are real `strong`, `em`, `ul` and `li` elements. Persistence was checked by refreshing **Slots & tables** and opening the slot again.

| Source day | Slots (times · table set · seats) |
| --- | --- |
| Wed 2 Dec (D+1) | S1: 12:00–13:00 · Demo Compact · 20 seats<br>S2: 13:00–14:00 · Demo Balanced · 27 seats<br>S3: 19:00–21:00 · Demo Mixed · 35 seats|
| Thu 3 Dec (D+2) | S4: 12:00–13:00 · Demo Compact · 20 seats<br>S5: 13:00–14:00 · Demo Balanced · 27 seats<br>S6: 19:00–21:00 · Demo Mixed · 35 seats |

| Meal | Menu |
| :--- | :--- |
| M-A (S1) | **cena demo**<br>- **antipasti**<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ vitello tonnato<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ prosciutto e melone<br>- **primi**<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ pasta al pesto<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ agnolotti<br>- **secondi**<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ grigliata mista<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ fritto misto alla piemontese |
| M-B (S2) | **cena demo**<br>- **antipasti**<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ vitello tonnato<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ prosciutto e melone<br>- **primi**<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ pasta al pesto<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ agnolotti<br>- **secondi**<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ grigliata mista<br>&nbsp;&nbsp;&nbsp;&nbsp;◦ fritto misto alla piemontese |

## Test day and slots

The seed creates demo slots on the days 1, 2, 4, 5, 7, 9, 10, 12, 13, 15, 16, 18, 20 and 21 after the day it runs, each with three slots (12:00–13:00, 13:00–14:00, 19:00–21:00) that have a demo table set.

## Manual checklist — access and the menu line of a slot

| ID       | Manual check                                                                 | Expected                                                                                                                                                                                   | Result | Observed behavior |
| -------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ----------------- |
| MH10-M01 | As a visitor (logged out), open `http://localhost:3001/slots`.             | Redirect to the login; after logging in as staff, back to **Slots & tables**.                                                                                                        | ✅     |                   |
| MH10-M02 | As the hiker, open `/slots` and look at the navbar.                        | The **Staff only** page is shown; the navbar has no **Slots & tables**; no menu action is available.                                                                           | ✅     |                   |
| MH10-M03 | As the employee, open **Slots & tables** and select the day of S1–S3. | Each slot has a **MENU** line: with a menu, its first words on one line and **Show menu**; without one, "No menu yet. Hikers see only the time." and **Write the menu**. | ✅     |                   |
| MH10-M04 | Repeat M03 as the warden.                                                    | Same page and same actions as the employee.                                                                                                                                                | ✅     |                   |

## Manual checklist — write a menu

| ID       | Manual check                                                                    | Expected                                                                                                                                                                                                                                                                                                                                                      | Result | Observed behavior |
| -------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH10-M05 | On S1 select **Write the menu**.                                          | Dialog **Write the menu**; under the title the slot (day, time, table set); a multiline **Menu** field; toolbar **Format of the menu** with **Bold (Ctrl+B)**, **Italic (Ctrl+I)**, **List**, **Sub-item (Tab)**, **Up a level (Shift+Tab)**; counter `0 / 2000`; **Cancel** and **Save menu**. | ✅     |                   |
| MH10-M06 | Type a plain multiline menu with distinct first and last lines.                 | The counter follows the number of characters; nothing is sent yet.                                                                                                                                                                                                                                                                                            | ✅     |                   |
| MH10-M07 | Select **Save menu** while watching Network.                              | One `PUT` returns **200**; the dialog closes; an alert names the day and the time of S1; the S1 row shows the first words and **Show menu**.                                                                                                                                                                                                    | ✅     |                   |
| MH10-M08 | Select **Show menu** on S1.                                               | Dialog **Menu** with the slot under the title and the complete text, with **Close** and **Edit menu**.                                                                                                                                                                                                                                      | ✅     |                   |
| MH10-M09 | Close it, refresh page, select the same day and open **Show menu** again. | The complete text is still there.                                                                                                                                                                                                                                                                                                                             | ✅     |                   |

## Manual checklist — formatting

| ID       | Manual check                                                                                                                                               | Expected                                                                                                                                                                                                | Result | Observed behavior |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH10-M10 | In a new editor on S1 write a title and make it bold with the toolbar; then with Ctrl+B on another word.                                                   | Both words are bold; the **Bold** button looks pressed while the cursor is in bold text.                                                                                                          | ✅     |                   |
| MH10-M11 | Italicize a phrase with the toolbar and with Ctrl+I.                                                                                                       | The phrase is italic; the **Italic** button looks pressed where the cursor is.                                                                                                                    | ✅     |                   |
| MH10-M12 | Select **List**, write an item, press Enter, write a second item.                                                                                    | Two bullets; Enter adds the next one.                                                                                                                                                                   | ✅     |                   |
| MH10-M13 | Put the cursor in the first bullet's text, add a new line and use **Sub-item (Tab)**; then **Up a level (Shift+Tab)**; then try a third level. | The item is nested under the first bullet; Shift+Tab brings it back to the top level; only two levels are possible.                                                                                     | ✅     |                   |
| MH10-M14 | Save as M-A, open **Show menu**, then F5 and open it again. In **Elements** check the DOM of the reader.                                       | Title bold and phrase italic (`strong`, `em`); the two bullets are peers (`li` in the same `ul`) and the sub-item is an `li` in a nested `ul` of the first one; the same after the refresh. | ✅     |                   |
| MH10-M15 | Look at the body of the `PUT` of M-A (Network → Payload).                                                                                               | A text with the Markdown subset: `**…**`, `*…*`, `- ` and ` -` (two spaces) for the sub-item.                                                                                                 | ✅     |                   |

## Manual checklist — edit a menu

| ID       | Manual check                                                                                             | Expected                                                                                                                                                                     | Result | Observed behavior |
| -------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH10-M16 | On S2 (menu M-B) open **Show menu**, then **Edit menu**.                                     | Dialog **Edit the menu** with the slot under the title; the editor has the current text with its bold title and list; **Start from a previous menu** is offered. | ✅     |                   |
| MH10-M17 | Replace one dish and select **Save menu**.                                                         | One `PUT` **200**; alert naming the slot; the dialog closes.                                                                                                         | ✅     |                   |
| MH10-M18 | Reopen **Show menu** on S2, then refresh the page and reopen.                                      | The new dish is there, the old one is not, the formatting outside the edit is intact, also after the refresh.                                                                | ✅     |                   |
| MH10-M19 | Open **Edit menu** on S2, change the text and select **Cancel**; reopen **Show menu**. | No `PUT` is sent; the saved menu is the same as before the edit.                                                                                                           | ✅     |                   |

## Manual checklist — start from a previous menu

| ID       | Manual check                                                                                                    | Expected                                                                                                                                                                                                                           | Result | Observed behavior |
| -------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH10-M20 | Open **Write the menu** on an empty slot (S3) and type a temporary draft; select **Choose a menu**. | The selector opens (one `GET /api/staff/menus` **200**): menus newest first, each with its slot and first two lines; the same text appears once; the slot being edited is not listed.                                      | ✅     |                   |
| MH10-M21 | Type a unique dish of S1 menu in **Search the menus**.                                                    | Only the matching menu is listed.                                                                                                                                                                                                  | ✅     |                   |
| MH10-M22 | Search with the ISO date (`YYYY-MM-DD`) of the slot with M-A.                                                 | The menu of that day is listed.                                                                                                                                                                                                    | ✅     |                   |
| MH10-M23 | Select the result and look at the **Preview**.                                                            | The whole menu with bold, italic, bullets and sub-item, formatted as hikers see it; the date and time of its slot.                                                                                                                 | ✅     |                   |
| MH10-M24 | Select **Back**.                                                                                          | The editor returns with the temporary draft and its formatting unchanged.                                                                                                                                                          | ✅     |                   |
| MH10-M25 | Search for a term that matches nothing.                                                                         | The message `No menu has "…". Try a dish or a day.`; **Use this menu** is disabled.                                                                                                                                       | ✅     |                   |
| MH10-M26 | Choose a menu again and select **Use this menu**.                                                         | The draft is replaced by the copied menu with its formatting; an info alert says "Copied from *day*, *start – end*. Changing it here does not change that menu."; **Start from a previous menu** is at the bottom left. | ✅     |                   |
| MH10-M27 | Change one line and **Save menu**; reload; open the new slot and then the source slot.                    | The target has the changed text; the source slot still shows its original menu.                                                                                                                                                    | ✅     |                   |

## Manual checklist — validation and limits

| ID       | Manual check                                                                            | Expected                                                                                                                            | Result | Observed behavior                                                                                                                       |
| -------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| MH10-M28 | On an empty slot, select **Save menu** with the editor empty.                     | The field turns red with "Write the menu, or start from a previous one."; no `PUT` is sent; the slot still has no menu after F5.  | ✅     |                                                                                                                                         |
| MH10-M29 | Same with only spaces and empty lines.                                                  | Same message; no `PUT`.                                                                                                           | ✅     |                                                                                                                                         |
| MH10-M30 | Same with a **List** with an empty item, and with bold turned on but no text.     | Same message; no `PUT`.                                                                                                           | ✅     |                                                                                                                                         |
| MH10-M31 | Paste a text of **2001** characters (snippet) and select **Save menu**.     | The counter shows `2001 / 2000` in red; "The menu can be at most 2000 characters."; no `PUT`; the slot is still empty after F5. | ✅   |  |
| MH10-M32 | Paste a text of exactly **2000** characters (snippet) and save.                   | The counter shows `2000 / 2000`; the `PUT` returns **200**; the menu reopens complete, ending with the `Z`.             | ✅     |                                                                                                                                         |
| MH10-M33 | On a slot with a menu, open **Edit menu**, clear the whole text and save.         | The "Write the menu, or start from a previous one." message; no `PUT`; after refresh the original menu is intact.                 | ✅     |                                                                                                                                         |
| MH10-M34 | On a slot with a menu, replace the text with 2001 characters and save.                  | The length message; no `PUT`; after F5 the original menu is intact.                                                               | ✅     |                                                                                                                                         |
| MH10-M35 | Write a menu with blank lines before and after it and trailing spaces; save and reopen. | The blank lines at the start and at the end and the trailing spaces are gone; the text in the middle is the same.                   | ✅     |                                                                                                                                         |

## Manual checklist — delete a menu

| ID       | Manual check                                                                        | Expected                                                                                                                                | Result | Observed behavior |
| -------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH10-M36 | Open **Show menu** on a future slot with a menu.                              | The reader offers **Close**, **Edit menu** and **Delete menu**.                                                       | ✅     |                   |
| MH10-M37 | Select **Delete menu**, then **Keep the menu**.                         | The confirmation names the slot; **Keep the menu** returns to the full reader with the menu intact; no `DELETE` is sent.        | ✅     |                   |
| MH10-M38 | Select **Delete menu**, then **Delete menu**.                           | Returns **204**; the dialog closes; an alert names the day and time; the slot shows "No menu yet…" and **Write the menu**. | ✅     |                   |
| MH10-M39 | From the editor of another slot search the deleted dish in **Choose a menu**. | The message `No menu has "…". Try a dish or a day.`; **Use this menu** is disabled.                                            | ✅     |                   |
| MH10-M40 | Write a new menu on the deleted menu and reload.                                    | It is accepted and shown after the refresh.                                                                                             | ✅     |                   |

## Manual checklist — right after Add a slot

| ID       | Manual check                                                                                  | Expected                                                                                                                                                                                                                                                          | Result | Observed behavior |
| -------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH10-M41 | Add a future slot (valid day, unused time range, existing table set) with **Add slot**. | The slot is created and **Write the menu** opens at once for it, with the same day, time and table set; the info alert "Slot added. Write its menu now, or skip and write it later from the slot."; buttons **Skip for now** and **Save menu**. | ✅     |                   |
| MH10-M42 | Select **Skip for now**; reload and find the slot.                                      | Exactly one new slot, with its time and table set, no menu, and **Write the menu** for later.                                                                                                                                                               | ✅     |                   |
| MH10-M43 | Add another future slot and save a menu in the prompt.                                        | The slot shows the first words of the menu; **Show menu** shows it complete after refresh.                                                                                                                                                                  | ✅     |                   |

## Manual checklist — phone layout (390 × 844)

| ID       | Manual check                                                                                 | Expected                                                                                                                                                                  | Result | Observed behavior |
| -------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH10-M44 | As the employee open **Slots & tables** in device mode and look at a slot with a menu. | The **MENU** line and **Show menu** on top, the first words under them; **Write the menu** on a slot without a menu; everything usable without overlap. | ✅     |                   |
| MH10-M45 | Select **Show menu**.                                                                  | A sheet from the bottom with the slot, the whole menu, **Edit menu** first and **Close**.                                                                     | ✅     |                   |
| MH10-M46 | Select **Edit menu** and **Write the menu** (other slot).                        | A sheet with the five toolbar buttons (no keyboard hint), the counter, **Save menu** as the first button, **Start from a previous menu** under the editor.    | ✅     |                   |
| MH10-M47 | Open the selector and tap a menu.                                                            | One column; the tapped menu opens inside its card, formatted; the sheet scrolls; **Use this menu** copies it.                                                       | ✅     |                   |
| MH10-M48 | Add a slot on the phone.                                                                     | The **Write the menu** sheet opens at once, with the info alert on top and **Skip for now** under **Save menu**.                                        | ✅     |                   |

## Not covered

- **Exact start boundary and a running server clock:** whether the UI locks at the exact millisecond of the start cannot be reproduced by hand;
- **Empty previous-menu history:** the editor without **Start from a previous menu** needs a database with no menu at all;
- **Menus and *Copy this week* (MH-09):** whether a weekly copy carries the menus (product owner [#55](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/55)) belongs to the MH-09 report.
- **Comparison of menus on the time cards (MH-11)** is a different story.

## Observations

| ID   | Observation                                                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O-01 | on MH-10-M31: the counter should be changed to truncate to 2000 character and not use the error message anymore like done in previous fixes with other text boxes (dietary needs) |

## Sources

- [MH-10 — Define menus](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-10.md)
- [MH-10 E2E scenarios](../e2e-definitions/MH-10-define-menus-e2e-scenarios.md)
- [Menus mockup](../mockups/menus/README.md)
- [OpenAPI contract](../openapi.json)
- [MH-09 Copy a week manual test report](copy-week-manual-test-report.md)
