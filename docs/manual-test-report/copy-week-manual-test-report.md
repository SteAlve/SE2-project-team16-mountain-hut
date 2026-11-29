# MH-180 — Copy a week frontend manual test report

## Scope and result

This report documents a **manual browser test session** of **MH-09 — Repeat a weekly schedule** in the QUOTA Mountain Hut application. The tester verified the *Copy this week* flow on **Slots & tables**: opening the dialog, the source and continuation periods, copying into empty periods, replacing periods that have slots and no bookings, locked periods with active bookings, periods with only cancelled bookings, several periods at once, a booking that arrives while the dialog is open (`409`), access control, persistence and the phone layout.

The checks were based on the [MH-09 E2E scenarios](../e2e-definitions/MH-9-repeat-weekly-schedule-e2e-scenarios.md), the [Copy a week mockup](../mockups/copy-week/README.md), the product owner's clarifications ([#9](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/9), [#45](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/45), [#55](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/55), [#61](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/61)) and the actual observable frontend behavior.

**Result: 48 manual checks performed, 42 Pass, 6 Fail.** Every functional check passed; the 6 failures (MH9-M38 – MH9-M43) are texts and one control that differ from the mockup (see O-01 – O-03).

| Run details | Value |
| --- | --- |
| Date | 29 November 2026 |
| Tester | Ferrone Luca |
| Task | [MH-180 — MH-09 frontend manual testing](https://polito-se2-26-16.youtrack.cloud/issue/MH-180) |
| Branch / commit | `qa` / `9c50ccb` |
| Environment | Local QUOTA deployment using Docker Compose, built from the source (`docker compose up --build`) |
| Application | `http://localhost:3001` (frontend and API) |
| Browser | Google Chrome with DevTools |
| Responsive viewport | **390 × 844** |
| Database | Local PostgreSQL database used by the Docker Compose application, seeded with `node scripts/seed.js` on the test day |
| Test accounts | Seeded employee: James Taylor (`james.taylor@quota.example`); seeded hiker: Lucas Bennett (`lucas.bennett@quota.example`) |

## Method and test data

The tester used the real running frontend and backend. Chrome DevTools **Network → Fetch/XHR** was used to observe `GET /api/staff/slots/weeks` (the periods listed in the dialog) and `POST /api/staff/slots/copy-week` (the copy), and to verify that cancelling or going back sends no copy request. Persistence was checked by refreshing **Slots & tables** and opening the destination days in the day carousel. A second browser window (incognito) was used for the hiker.

Every check was performed by hand through the real UI (staff dialog, hiker booking and cancellation pages). The tester recorded the requests and responses of `/api/staff/slots/weeks`, `/api/staff/slots/copy-week` and `/api/bookings` in DevTools and took screenshots of the dialog states and of the phone layout (390 × 844). Data was also compared through `GET /api/staff/slots` with the employee session, and the removal of the cancelled booking (MH9-M29) was checked in the database.

The seed creates demo slots on the days 1, 2, 4, 5, 7, 9, 10, 12, 13, 15, 16, 18, 20 and 21 after the day it runs, each with three slots (12:00–13:00, 13:00–14:00, 19:00–21:00) that have a demo table set. The test day **D** is **Sunday 29 November 2026**, so the periods used are:

| Period | Dates | Content before the session | Use in this session |
| --- | --- | --- | --- |
| Source | D+1 – D+7: Mon 30 Nov – Sun 6 Dec 2026 | Seed slots on 30 Nov, 1, 3, 4 and 6 Dec; one extra slot without tables added on Wed 2 Dec | Copied in every check |
| P1 | D+8 – D+14: 7 – 13 Dec 2026 | Seed slots on 8, 9, 11 and 12 Dec, no bookings | Replaced (slots, no bookings) |
| P2 | D+15 – D+21: 14 – 20 Dec 2026 | Seed slots; one active booking made by the hiker | Locked (active booking) |
| P3 | D+22 – D+28: 21 – 27 Dec 2026 | Empty | Copied with P5 and P6 (MH9-M30 – M32); period with slots in MH9-M33; then the `409` check |
| P4 | D+29 – D+35: 28 Dec 2026 – 3 Jan 2027 | 13 slots (on 28, 29, 30, 31 Dec and 1 Jan) from an earlier copy of Sun 29 Nov – Sat 5 Dec, made before these checks; no bookings | Not used as a destination; checked to be unchanged in MH9-M32 |
| P5, P6 | D+36 – D+49: 4 – 17 Jan 2027 | Empty (shown after *Show more periods*) | Two contiguous periods copied together with P3 |
| P7 | D+50 – D+56: 18 – 24 Jan 2027 | Empty (shown after *Show more periods*) | Ticked with P3 in the `409` check, to verify that nothing is copied |
| P8 | D+57 – D+63: 25 – 31 Jan 2027 | Empty | Empty source in MH9-M11 and MH9-M43; empty destination in MH9-M33; copied on the phone in MH9-M46 |
| P9 | D+64 – D+70: 1 – 7 Feb 2027 | Empty (shown after *Show more periods* twice) | Copy into an empty period (MH9-M12 – M18) |

MH9-M12 – M18 were run after the other checks, when P3 already had slots and a booking, so they used the empty period P9. Because P4 was not empty, the several-periods checks used P3 + P5–P6 instead of P4–P5 + P7, and the `409` check used P7 instead of P6. The intent of each check is unchanged.

Before the copies, the tester recorded the source slots (day, times, table set, seats):

| Source day | Slots (times · table set · seats) |
| --- | --- |
| Mon 30 Nov (D+1) | 12:00–13:00 · Demo Balanced · 27 seats<br>13:00–14:00 · Demo Mixed · 35 seats<br>19:00–21:00 · Demo Large Groups · 24 seats |
| Tue 1 Dec (D+2) | 12:00–13:00 · Demo Mixed · 35 seats<br>13:00–14:00 · Demo Large Groups · 24 seats<br>19:00–21:00 · Demo Compact · 20 seats |
| Wed 2 Dec (D+3) | 12:00–13:00 · no tables · 0 seats (added by the employee before the checks) |
| Thu 3 Dec (D+4) | 12:00–13:00 · Demo Compact · 20 seats<br>13:00–14:00 · Demo Balanced · 27 seats<br>19:00–21:00 · Demo Mixed · 35 seats |
| Fri 4 Dec (D+5) | 12:00–13:00 · Demo Balanced · 27 seats<br>13:00–14:00 · Demo Mixed · 35 seats<br>19:00–21:00 · Demo Large Groups · 24 seats |
| Sat 5 Dec (D+6) | No slots |
| Sun 6 Dec (D+7) | 12:00–13:00 · Demo Large Groups · 24 seats<br>13:00–14:00 · Demo Compact · 20 seats<br>19:00–21:00 · Demo Balanced · 27 seats |

## Manual checklist — access and opening the flow

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M01 | As a visitor (logged out), open `http://localhost:3001/slots`. | Redirect to the login; after logging in as staff, back to **Slots & tables**. | ✅ | |
| MH9-M02 | As the hiker, open `/slots`. | A staff-only page is shown; no *Copy this week* control is available. | ✅ | |
| MH9-M03 | As the employee, open **Slots & tables** and select D+1 in the day carousel. | The week line reads **Selected period** with D+1 – D+7 and shows **Copy this week**. | ✅ | |
| MH9-M04 | Clear Network, then select **Copy this week**. | The dialog **Copy this week** opens; one `GET /api/staff/slots/weeks` returns 200. | ✅ | |
| MH9-M05 | Inspect the **Period to copy** section. | It shows D+1 – D+7, the total of slots and the slots of each day, matching the recorded source. | ✅ | |
| MH9-M06 | Inspect the continuation periods. | Four periods starting at D+8, D+15, D+22, D+29, each with its full date range. The source period is not in the list. | ✅ | |
| MH9-M07 | Compare the rows of P1, P2 (after its booking) and P3. | P1: "No bookings. N slots can be replaced." P2: "N booking(s) — cannot be replaced.", checkbox disabled. P3: "Nothing to replace." · 0 slots. | ✅ | |
| MH9-M08 | Select **Show more periods**. | Four more periods (from D+36) are added below; the ticks already made are kept. | ✅ | |
| MH9-M09 | With no period ticked, inspect the main button. | **Copy to 0 periods** is disabled; nothing can be submitted. | ✅ | |
| MH9-M10 | Tick a period, then close the dialog with **Cancel**, then reopen it and close it with **Escape**. | The dialog closes each time; no `POST /api/staff/slots/copy-week` is sent; on reopening no period is ticked. | ✅ | |
| MH9-M11 | Select a day whose seven-day period has no slots (e.g. D+57), then **Copy this week**. | The flow shows there is nothing to copy and the main copy action cannot be submitted. | ✅ | |

## Manual checklist — copy into an empty period

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M12 | From the source D+1, select **Show more periods** twice and tick P9 only. | The row is ticked, "1 selected", the button reads **Copy to 1 period**. | ✅ | |
| MH9-M13 | Select **Copy to 1 period** while watching Network. | No confirmation step; the button reads **Copying…** and is disabled while saving; `POST /api/staff/slots/copy-week` returns **200**. | ✅ | |
| MH9-M14 | Inspect the page after the copy. | The dialog closes; an info alert "Copied D+1 – D+7 to 1 continuation period." is shown; the page is not fully reloaded and stays on D+1. | ✅ | |
| MH9-M15 | Open each day of P9 in the carousel. | Each source slot is on the same relative day (D+1 → D+64 … D+7 → D+70) with the same times, table set and seats. | ✅ | |
| MH9-M16 | Open Wed 3 Feb (D+66, the copy of Wed 2 Dec). | The slot 12:00–13:00 is there without tables (0 seats), offering *Choose tables*. | ✅ | |
| MH9-M17 | Check that no booking was copied: as the hiker, open **My bookings**; as the employee, check the seats of the P9 slots. | No new booking exists; the P9 slots have all their seats free. | ✅ | |
| MH9-M18 | Open the source days again and press F5 on a P9 day. | The source is unchanged; the P9 slots are still there after the refresh. | ✅ | |

## Manual checklist — replace a period with slots and no bookings

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M19 | Before copying, record the P1 slots (seed slots on 8, 9, 11 and 12 Dec). | Recorded in *Observed behavior*. | ✅ | P1 before the copy: 7 Dec empty; 8 Dec 12:00–13:00 Demo Balanced 27, 13:00–14:00 Demo Mixed 35, 19:00–21:00 Demo Large Groups 24; 9 Dec 12:00–13:00 Demo Mixed 35, 13:00–14:00 Demo Large Groups 24, 19:00–21:00 Demo Compact 20; 10 Dec empty; 11 Dec 12:00–13:00 Demo Compact 20, 13:00–14:00 Demo Balanced 27, 19:00–21:00 Demo Mixed 35; 12 Dec 12:00–13:00 Demo Balanced 27, 13:00–14:00 Demo Mixed 35, 19:00–21:00 Demo Large Groups 24; 13 Dec empty. 12 slots in total. |
| MH9-M20 | Open **Copy this week** from D+1 and tick P1. | The row text turns red: "N slots will be replaced by this copy." | ✅ | |
| MH9-M21 | Select **Copy to 1 period**. | A confirmation step opens: "Replace the slots of 1 period?", naming P1 and its number of slots, with **Go back** and **Replace and copy**. No POST is sent yet. | ✅ | |
| MH9-M22 | Select **Go back**. | The list returns with P1 still ticked; no POST is sent. | ✅ | |
| MH9-M23 | Continue again and select **Replace and copy**. | **Copying…** while saving; POST returns **200**; the dialog closes and the success alert is shown. | ✅ | |
| MH9-M24 | Open every day of P1 and press F5. | P1 contains exactly the source slots mapped to 7 – 13 Dec. On 12 Dec (copy of Sat 5 Dec, which has no slots) the seed slots are gone and the day is empty; on 9 Dec (copy of Wed 2 Dec) only the 12:00–13:00 slot without tables is left. No old slot remains next to a copied one. | ✅ | |

## Manual checklist — locked periods and cancelled bookings

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M25 | With the P2 booking made during the setup, open **Copy this week** from D+1 as the employee. | P2 shows "1 booking — cannot be replaced." and the booking count on the right; its checkbox is disabled and cannot be ticked. | ✅ | The count on the right reads "1 bookings" (O-03). |
| MH9-M26 | Click the P2 row and its checkbox. | Nothing is ticked; the selected count does not change; other periods can still be ticked. | ✅ | |
| MH9-M27 | Close the dialog and open the days of P2. | The P2 slots, the booking and its seats are unchanged. | ✅ | |
| MH9-M28 | As the hiker, book a slot in P1, then cancel that booking. As the employee, open **Copy this week**. | P1 is not locked (only a cancelled booking): it can be ticked and shows its slots as replaceable. | ✅ | |
| MH9-M29 | Tick P1, **Copy to 1 period**, **Replace and copy**. | The copy succeeds (200); P1 has the source schedule again; the cancelled booking no longer appears for the hiker. | ✅ | |

## Manual checklist — several periods at once

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M30 | From D+1, tick P3, select **Show more periods**, tick P5 and P6 (contiguous with each other, not with P3). | "3 selected", the button reads **Copy to 3 periods**. | ✅ | |
| MH9-M31 | Select **Copy to 3 periods** while watching Network. | No confirmation step (all three are empty); one POST with two destination intervals (P3 and P5–P6) returns 200; alert "… to 3 continuation periods." | ✅ | |
| MH9-M32 | Open the days of P3, P4, P5, P6 and P7. | P3, P5 and P6 contain the same schedule, mapped to their own dates; P4 keeps its 13 slots unchanged; P7 stays empty. | ✅ | |
| MH9-M33 | Tick one period with slots (P3) and one empty period (P8), then **Copy to 2 periods**; then select **Go back** and **Cancel** without copying. | The confirmation names P3 with its slots and says "1 selected period is empty, so nothing is replaced there."; after closing, no POST was sent and P3 and P8 are unchanged. | ✅ | |

## Manual checklist — a booking arrives while the dialog is open (`409`)

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M34 | As the employee, open **Copy this week** from D+1, tick P3, select **Show more periods** and tick P7. Do not submit. | Both are ticked. | ✅ | |
| MH9-M35 | In the incognito window, as the hiker, book a slot in P3. | The booking succeeds. | ✅ | |
| MH9-M36 | Back in the employee window, submit (**Copy to 2 periods**, then **Replace and copy**). | POST returns **409**; the dialog shows "A selected continuation period now has a booking. Nothing was copied."; the list reloads, P3 is locked and unticked, P7 stays ticked. | ✅ | |
| MH9-M37 | Close the dialog and open the days of P3 and P7. | Nothing was copied: P3 keeps its slots and the new booking; P7 is still empty. | ✅ | |

## Manual checklist — texts against the mockup

| ID | Manual check | Mockup text | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M38 | Main button and *Show more* label. | "Copy to *N* weeks", "Show more weeks" | ❌ | UI: **Copy to *N* periods** and **Show more periods**. The wording "period" matches the E2E scenarios, not the mockup (O-01). |
| MH9-M39 | Locked row. | "Has bookings, so it cannot be replaced. · *N* bookings" | ❌ | UI: "*N* booking(s) — cannot be replaced." · "*N* bookings" (O-01, O-03). |
| MH9-M40 | Confirmation step. | "Replace the slots of *N* week? *Week* has *N* slots and no bookings. They will be deleted and replaced by the *N* slots of *copied week*." | ❌ | UI: "Replace the slots of *N* period(s)? *Period* has *N* slots and no bookings. They will be deleted and replaced." It does not say how many slots of the copied period replace them (O-01). |
| MH9-M41 | Success alert. | "*Copied week* copied to *N* weeks: *the weeks*." | ❌ | UI: "Copied *Mon 30 Nov – Sun 6 Dec* to *N* continuation period(s)." The destination periods are not listed (O-01). |
| MH9-M42 | `409` alert. | "*Week* now has a booking. Nothing was copied." | ❌ | UI: "A selected continuation period now has a booking. Nothing was copied." The period that got the booking is not named (O-01). |
| MH9-M43 | Source week with no slots. | *Copy this week* off, with "No slots this week" beside it. | ❌ | Source 25 – 31 Jan (0 slots): **Copy this week** stays enabled and no "No slots this week" text is shown. The dialog opens with "Period to copy · 0 slots" and the main button disabled (as in MH9-M11), so nothing can be copied (O-02). |

## Manual checklist — phone layout (390 × 844)

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M44 | Open **Slots & tables** in DevTools device mode, 390 × 844. | The week line and **Copy this week** are visible and usable; **+ Add a slot** stays in the bar at the bottom. | ✅ | |
| MH9-M45 | Open **Copy this week**. | The dialog fits the screen; the periods scroll; the buttons stay visible, with the main button first. | ✅ | |
| MH9-M46 | Make a copy into an empty period on the phone. | The copy works as on desktop and the success alert is readable. | ✅ | |

## Manual checklist — boundaries

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH9-M47 | Select today (D) in the carousel and open **Copy this week**. | The source is D – D+6; the first continuation period starts at D+7, so no period that has already started can be a destination (see the open clarification [#61](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/61)). | ✅ | |
| MH9-M48 | Select a day other than Monday as the source. | Periods start on the selected day, not on Monday, and continuation periods stay aligned to it (every 7 days). | ✅ | |

## Not covered

- **Intervals not aligned to the source, or a destination equal to the source:** the frontend lists only aligned continuation periods after the source, so these cannot be selected from the UI. They are covered by the backend API tests, not by this manual session.

## Observations

| ID | Observation |
| --- | --- |
| O-01 | The UI texts follow the [MH-09 E2E scenarios](../e2e-definitions/MH-9-repeat-weekly-schedule-e2e-scenarios.md), which say "period", while the [mockup](../mockups/copy-week/README.md) says "week" and gives more detail: the confirmation does not say how many slots of the copied period replace the old ones, the success alert does not list the destination periods, and the `409` alert does not name the period that got the booking (MH9-M38 – M42). The team should decide which one is right and align the mockup or the UI. |
| O-02 | With a source period that has no slots, **Copy this week** stays enabled and "No slots this week" is not shown on the week line, as the mockup asks. The dialog does block the copy (0 slots, main button disabled), so no wrong copy is possible (MH9-M11, MH9-M43). |
| O-03 | Plural not handled on the right of a locked row: "1 bookings" (MH9-M25, MH9-M39). The text on the left is correct ("1 booking — cannot be replaced."). |
| O-04 | The mockup lists "Choose at least one week." when copying with no week ticked; the UI disables **Copy to 0 periods** instead (MH9-M09), so that message never appears. |

## Sources

- [MH-09 — Repeat a weekly schedule](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-09.md)
- [MH-09 E2E scenarios](../e2e-definitions/MH-9-repeat-weekly-schedule-e2e-scenarios.md)
- [Copy a week mockup](../mockups/copy-week/README.md)
- [MH-02 Slots & tables manual test report](slots-tables-manual-test-report.md)
