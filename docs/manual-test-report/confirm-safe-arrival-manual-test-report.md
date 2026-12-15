# MH-248 - Confirm safe arrival frontend manual test report

## Scope and result

This report documents a **manual browser test session** of **MH-22 - Confirm safe arrival** in the QUOTA Mountain Hut application. The tester verified the hiker's **My hikes** page: access control, the three tabs and their counts, the cards of each status, the dialogs **End your hike?** and **Cancel this hike?**, the success notes, closing a dialog, a cancellation confirmed after the departure, a late hike, the pending state, server and network errors and the retry, a hike already finished in another session (`409`), a hike that no longer exists (`404`), an expired session (`401`), the effect on the staff page **Active hikes**, the time freed for a new registration, and the phone layout. A second, **exploratory** part tried to break the page as a careless or clever user would: HTML in a destination, very long text, double clicks, hikes of another year, a very long history, a failed list load, keyboard only use and typed URLs.

The checks follow the 15 scenarios of the [MH-22 E2E scenarios](../e2e-definitions/MH-22-confirm-safe-arrival-e2e-scenarios.md), the [Confirm safe arrival mockup](../mockups/confirm-safe-arrival/README.md), the product owner's clarifications (PO issues 53 and 64) and the actual observable frontend behaviour.

**Result: 61 manual checks performed, 57 Pass, 4 Fail.** One check of the 15 scenarios failed: pressing **Esc** twice closes a dialog while its request is pending (MH22-M30, O-05). The other three failures come from the exploratory part: dates of another year are shown without the year, so a hike of last year reads as tomorrow (MH22-M57, O-02), the **Finished** tab has no paging (MH22-M58, O-03), and an unknown URL has no "page not found" page (MH22-M61, O-04).

| Run details | Value |
| --- | --- |
| Date | 14 December 2026 |
| Tester | Roussi Hatim |
| Task | [MH-248 - MH-22 frontend manual testing](https://polito-se2-26-16.youtrack.cloud/issue/MH-248) |
| Branch / commit | `dev` / `3769e3c` |
| Environment | Local QUOTA deployment using Docker Compose, built from the source (`docker compose up --build`) |
| Application | `http://localhost:3001` (frontend and API) |
| Email capture | Mailpit, `http://localhost:8025` |
| Browser | Chromium |
| Time zone | Browser and hut in `Europe/Rome` |
| Responsive viewport | **390 × 844** |
| Database | New local PostgreSQL database of the Docker Compose application, seeded with `npm run db:seed` on the test day |
| Test accounts | Seeded employee: James Taylor (`james.taylor@quota.example`); seeded warden: Emily Parker (`emily.parker@quota.example`); nine test hikers created in the database for the session (`mh22-mara`, `mh22-bruno`, `mh22-carla`, `mh22-dario`, `mh22-elisa`, `mh22-franco`, `mh22-gina`, and for the exploratory part `mh22-xena` and `mh22-yuri`, all `@example.com`, with the demo password) |

## Summary

### Scenarios that worked

The 15 scenarios of the E2E definition (MH22-M01 to M52) passed, except MH22-M30 in Scenario 8:

| Scenario | What was verified | Checks |
| --- | --- | --- |
| Access | Only hikers reach **My hikes**; staff and visitors cannot finish a hike (`403`, `401`) | M01 - M04 |
| 1 | Tabs, counts, order and cards of each status; the empty states | M05 - M11 |
| 2 | **I’m back safely** completes the hike at the minute of the click; no email; other hikers untouched | M12 - M18 |
| 3 | **I didn’t leave** after the departure completes the hike | M19 |
| 4 | **Cancel hike** cancels a planned hike; the other planned hikes stay | M20 - M22 |
| 5 | **Not now**, **Keep the hike** and **Esc** change nothing | M23 - M25 |
| 6 | A cancellation confirmed after the departure completes the hike | M26 |
| 7 | A late hike can still be ended, at the time of the click | M27, M28 |
| 8 | Pending state: one request, buttons disabled; the dialog is kept open after one **Esc**, but **Esc** twice closes it (M30 ❌) | M29, M30 |
| 9 | Server and network errors keep the hike unchanged; the retry works | M31 - M35 |
| 10 | A hike finished in another session gives **Hike already finished** | M36 - M38 |
| 11 | A hike that no longer exists gives **Hike not found** | M39, M40 |
| 12 | An expired session goes to the login page and finishes nothing | M41, M42 |
| 13 | A finished hike leaves the staff page **Active hikes** | M43, M44 |
| 14 | The time freed by an early end or a cancellation can be registered again | M45, M46 |
| 15 | Phone layout and every dialog state on a 390 × 844 screen | M47 - M52 |

### Findings

Confirmed by the tester in the browser:

| Finding | Check | Observation | GitHub issue |
| --- | --- | --- | --- |
| **Esc** pressed twice closes a dialog while its request is pending | MH22-M30 ❌ | O-05 | Issue 299 |
| Dates of another year are shown without the year: in **Departure** and **Return**, in the day box of the card, in "Completed on / Cancelled on", in the **Cancel this hike?** text, in the "already completed / cancelled" note and on the staff **Active hikes** card | MH22-M57 ❌ | O-02 | Issue 218 (already open from MH-20) |
| The **Finished** tab has no paging: every finished hike is on one page | MH22-M58 ❌ | O-03 | Issue 283 |
| A URL that does not exist opens the home page, with no "page not found" page | MH22-M61 ❌ | O-04 | Issue 284 |

The tester also checked the longest destination accepted: the form stops at **100 characters**, the same limit as the server (`server/src/dto/hikes.js:22`), and a 100 character name with no space still fits the card and the dialogs (MH22-M54). This is the intended behaviour.

## Method and test data

The tester used the real running frontend and backend. The finish requests (`POST /api/hikes/{hikeId}/finish`) and their answers were read from the browser's network traffic, and `finished_at` was compared with the `hike` table after each action. Mailpit was read before and after the session.

A hike that has already started cannot be registered from the UI (MH-20 refuses a departure in the past), so every hike in progress, finished or late was **inserted in the database**, with times on the 5-minute grid around the moment of the test. The test hikers used the demo password of the seed. Each hiker had their own hikes, so that no check depends on another.

Some states needed a special setup:

- **Pending state** (MH22-M29, M30): the finish request was held in the page for 3 to 8 seconds before it went to the real server. The **Esc** twice re-run of M30 (15 December, after the review of PR 285) used Chrome DevTools network throttling (**Slow 3G**) instead.
- **Server error and network error** (MH22-M31 to M35, M50): the first finish request was answered in the page with a `500`, or failed as a network error; the retry went to the real server.
- **Cancellation confirmed after the departure** (MH22-M26): the dialog was opened while the hike was planned, then its departure was moved to the past in the database before confirming.
- **Already finished** (MH22-M36 to M38, M51): the same hiker finished the hike from a second session (`curl`) while the page still showed it.
- **Not found** (MH22-M39, M40): the hike was deleted in the database after the page loaded.
- **Expired session** (MH22-M41, M42): the hiker's rows of the `session` table were deleted, keeping the cookie and the page.

The test moment **T** is **Monday 14 December 2026, 22:40** (hut time). The main hikes:

| Hiker | Hike | Times (hut time) | Use in this session |
| --- | --- | --- | --- |
| Mara Testa | Colle Basso | Mon 14 Dec 16:40 - 21:10, in progress, late | Tabs, late hike (M05 - M08, M27, M28) |
| Mara Testa | Lago Fiorenza | Mon 14 Dec 21:40 - Tue 15 Dec 01:40, in progress | Tabs, pending state (M05, M29) |
| Mara Testa | Monte Granero, Punta Venezia | Wed 16 Dec and Fri 18 Dec, planned | Tabs, closing the dialogs (M07, M23 - M25) |
| Mara Testa | Rocca la Meja, Pian del Re | Completed 12 Dec, cancelled 8 Dec | Finished tab (M08) |
| Carla Villa | Viso Mozzo, Lago Superiore + finished ones | Planned 15 and 17 Dec | No hike in progress, cancel (M09, M20 - M22, M51) |
| Bruno Neri / Dario Galli | Monte Meidassa / Punta Udine | Mon 14 Dec 20:40 - Tue 15 Dec 01:40, in progress, same times | I'm back safely, I didn't leave, other hiker untouched (M12 - M19) |
| Bruno Neri | Monte Bracco | In progress for 3 hours from about 22:45, added after M13 | Already completed (M36) |
| Dario Galli | Rocca Bianca | In progress for 3 hours from about 22:45, added after M19, then deleted | Not found (M39) |
| Elisa Ferri | Rifugio Quintino Sella, then Monte Ferra and Rocca Senghi | Planned, then moved / in progress / planned; the last two added after M26 | Started meanwhile, expired session, Active hikes (M26, M41 - M44) |
| Franco Riva | Pian della Regina, Lago Fiorenza Alto, Colle di Luca | In progress, planned, planned | Errors and retry, already cancelled (M31 - M35, M37) |
| Xena Bold | A 100 character destination with no space; `<img src=x onerror=alert(1)><b>Bold</b>`; a hike of 14 Dec 2025; a hike of 3 Jan 2027; two planned hikes | In progress, completed, planned | Exploratory part (M53 - M57, M60) |
| Yuri Long | 150 completed hikes, one per day back to July | Completed | Long history (M58) |
| Gina Sala | Lago Grande, Colle Armoine, Monte Losetta | Mon 14 Dec 21:45 - Tue 15 Dec 03:45, Tue 15 Dec 22:45 - Wed 16 Dec 03:45, Wed 16 Dec, planned | Pending cancel on Monte Losetta, time freed after cancelling Colle Armoine (M30, M45, M46) |

## Manual checklist - access

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH22-M01 | As a visitor, open `http://localhost:3001/hikes`, then log in as a hiker. | Redirect to **Log in** with "Log in to see your hikes."; after logging in, back to **My hikes**. | ✅ | |
| MH22-M02 | As the employee, look for **My hikes** and open `/hikes`. | No **My hikes** link; redirect to `/slots`. | ✅ | |
| MH22-M03 | As the warden, the same. | No **My hikes** link; redirect to `/slots`. | ✅ | |
| MH22-M04 | Send `POST /api/hikes/{id}/finish` as the employee, the warden and a visitor. | Employee and warden **403**, visitor **401**; nothing finished. | ✅ | 403 "Only hikers can finish a hike"; 401 "Authentication required". |

## Manual checklist - tabs and cards (Scenario 1)

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH22-M05 | As Mara (2 in progress, 2 planned, 1 completed, 1 cancelled), open **My hikes**. | A tab list **Your hikes** with **In progress 2**, **Planned 2**, **Finished 2**; the page opens on **In progress**. | ✅ | |
| MH22-M06 | Inspect **In progress**. | Colle Basso then Lago Fiorenza (by departure), each **In progress**, "Back, or never left? End the hike." and **End hike**. | ✅ | |
| MH22-M07 | Inspect **Planned**. | The two hikes by departure, each **Planned**, "Not leaving? Cancel the hike." and **Cancel hike**. | ✅ | The cards also have the **Edit** button of MH-23 (see O-01). |
| MH22-M08 | Inspect **Finished**. | The completed hike first (later departure), "Completed on Sat 12 Dec · 04:40."; then the cancelled one, "Cancelled on Tue 8 Dec · 22:40.", with its destination crossed out. No button. | ✅ | |
| MH22-M09 | As Carla (no hike in progress), open **My hikes**. | Opens on **Planned**; counts 0, 2, 2; **In progress** says "No hike in progress." | ✅ | |
| MH22-M10 | As Bruno (one hike in progress, nothing else), open **Planned** and **Finished**. | "No planned hikes." and "No finished hikes yet." | ✅ | |
| MH22-M11 | As a hiker with no hikes at all, open **My hikes**. | The MH-20 empty state. | ✅ | "No registered hikes" and **Register a hike**; no tabs. |

## Manual checklist - finishing a hike (Scenarios 2, 3 and 4)

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH22-M12 | As Bruno, select **End hike**. | **End your hike?**, "Tell the hut how your hike to Monte Meidassa went. This cannot be undone.", **I’m back safely** (I went and I am back.), **I didn’t leave** (I never set off.) and **Not now**. | ✅ | |
| MH22-M13 | Select **I’m back safely**. | `POST /api/hikes/16/finish` answers **200** with `status: COMPLETED` and `finishedAt`. | ✅ | `finishedAt: 2026-12-14T22:42`. |
| MH22-M14 | Look at the page. | The dialog closes; **Finished** opens; blue note "Welcome back! Your hike to Monte Meidassa is completed."; counts 0, 0, 1. | ✅ | |
| MH22-M15 | Look at the card. | **Completed**, "Completed on Mon 14 Dec · 22:42.", the minute of the click, no button. | ✅ | Clicked at 22:42:27. |
| MH22-M16 | Reload, then read the database. | The note is gone; the hike is still **Completed** at 22:42; `finished_at` has 0 seconds and 0 milliseconds. | ✅ | `22:42:00.000`. |
| MH22-M17 | As Dario (a hike in progress at the same times), reload **My hikes**. | Dario's hike is still **In progress** with **End hike**; `finishedAt` null. | ✅ | |
| MH22-M18 | Read Mailpit. | No email for finishing a hike. | ✅ | No email to the hikers or the warden for any finish of the session. |
| MH22-M19 | As Dario, **End hike** then **I didn’t leave**. | **Completed**, not cancelled (its departure had passed); note "Your hike to Punta Udine is ended." | ✅ | |
| MH22-M20 | As Carla, **Cancel hike** on Viso Mozzo. | **Cancel this hike?**, "Your hike to Viso Mozzo (Tue 15 Dec · 22:40) will be cancelled. This cannot be undone.", **Keep the hike** and **Cancel hike**. | ✅ | |
| MH22-M21 | Select **Cancel hike** in the dialog. | **200** with `CANCELLED`; **Finished** opens with "Your hike to Viso Mozzo is cancelled."; the card is crossed out with "Cancelled on Mon 14 Dec · 22:43."; **Planned** counts 1 and still has Lago Superiore. | ✅ | |
| MH22-M22 | Reload. | The note is gone; the hike is still **Cancelled** with its time. | ✅ | |

## Manual checklist - closing, started meanwhile and late (Scenarios 5, 6 and 7)

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH22-M23 | As Mara, open **End your hike?** and select **Not now**. | The dialog closes; nothing changes. | ✅ | |
| MH22-M24 | Open **Cancel this hike?** and select **Keep the hike**. | The dialog closes; nothing changes. | ✅ | |
| MH22-M25 | Open both dialogs again and press **Esc**; check the network and the database. | The dialogs close; no finish request; tabs, buttons and counts unchanged; no `finished_at`. | ✅ | |
| MH22-M26 | As Elisa, open **Cancel this hike?** on Rifugio Quintino Sella, her only hike at that moment (departure 23:40); move its departure to 22:10 in the database; confirm. | **200** with `COMPLETED`; **Finished** opens with "Your hike to Rifugio Quintino Sella had already started, so it is completed, not cancelled."; the card says "Completed on ...". | ✅ | The browser still showed **Planned** before confirming. |
| MH22-M27 | As Mara, look at Colle Basso, expected back at 21:10, checked at 22:44 (94 minutes later). | **In progress** with **End hike**. | ✅ | |
| MH22-M28 | End it with **I’m back safely**. | **Completed** at the time of the click, not at the expected return. | ✅ | "Completed on Mon 14 Dec · 22:44." |

## Manual checklist - pending, errors and conflicts (Scenarios 8 to 12)

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH22-M29 | With the request held, choose **I’m back safely**, then press every button and **Esc**. | The choice reads **Saving…**; the other choice and **Not now** are disabled; the dialog stays open; one request. | ✅ | The choice pressed is disabled too. |
| MH22-M30 | As Gina, with the request held, confirm **Cancel hike** on Monte Losetta, then press the buttons and **Esc**, once and then twice quickly. | **Cancelling…**; both buttons disabled; the dialog stays open; one request. | ❌ | Buttons disabled and one request; one **Esc** keeps the dialog open, but a second **Esc** closes it while it still says **Cancelling…** (re-run on 15 December, see O-05). |
| MH22-M31 | Make the first request of **I’m back safely** fail with `500`. | The dialog stays open with the red note "Your hike is not ended yet: something went wrong on our side, try again."; the choices are active again. | ✅ | |
| MH22-M32 | Select **Not now** after the failure. | The hike is still **In progress**; no `finished_at`. | ✅ | |
| MH22-M33 | Open the dialog again, fail once, then choose again. | The retry succeeds; the hike is **Completed** once. | ✅ | |
| MH22-M34 | Make the first cancellation fail as a network error. | Red note "Your hike is not cancelled yet: something went wrong on our side, try again."; the confirm button reads **Try again**; the hike is still **Planned**. | ✅ | |
| MH22-M35 | Select **Try again**. | **200** with `CANCELLED`; the note "Your hike to Lago Fiorenza Alto is cancelled." | ✅ | |
| MH22-M36 | As Bruno, end Monte Bracco from a second session, then **End hike** and **I didn’t leave** in the page. | **409**; the dialog is titled **Hike already finished** with the blue note "This hike is already completed (Mon 14 Dec · 22:47)." and only **Close**. | ✅ | |
| MH22-M37 | As Franco, cancel Colle di Luca from a second session, then **Cancel hike** in the page. | **409**; "This hike is already cancelled (Mon 14 Dec · 22:47)." and only **Close**. | ✅ | |
| MH22-M38 | Select **Close**; read the database. | The list reloads and opens **Finished** with the status of the first action; `finished_at` is the one of the first request. | ✅ |  |
| MH22-M39 | As Dario, with the hike in progress deleted after the page loaded, **End hike** and a choice, then **Close**. | **404**; **Hike not found** with the red note "This hike cannot be found. Reload the page." and only **Close**; Close reloads the list, where the hike is gone. | ✅ | |
| MH22-M40 | The same with a deleted planned hike and **Cancel hike**. | The same as M39. | ✅ | |
| MH22-M41 | As Elisa, with her session deleted, **End hike** and **I’m back safely**. | **401**; the login page with "Log in to see your hikes." | ✅ | |
| MH22-M42 | Log in again. | Back to **My hikes**; the hike is still **In progress** and was not finished. | ✅ | |

## Manual checklist - effects on other pages (Scenarios 13 and 14)

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH22-M43 | As the employee, open **Active hikes**. | Elisa's hike in progress is listed, her planned hike is not; no card has a button to finish or cancel a hike. | ✅ | 6 hikes, with the 5 demo hikes as comparison. |
| MH22-M44 | Elisa ends her hike in progress and cancels her planned one; the employee selects **Refresh**. | Elisa's hike is gone; the demo hikes are still listed; the count drops by one; the cancelled planned hike never appeared. | ✅ | "5 hikes · at least 5 people". |
| MH22-M45 | As Gina, after ending Lago Grande (21:45 - 03:45) at 22:45, register through the **Register a hike** form a hike from 22:55 to 02:00. | The registration succeeds; the new hike is in **Planned**; Lago Grande stays in **Finished**. | ✅ | |
| MH22-M46 | After cancelling Colle Armoine, register a hike with exactly its times; then a hike that overlaps the new hike. | The first is accepted (**201**); the second is refused (**409**). | ✅ | Sent with `POST /api/hikes`, the request of the form (see "Not covered"). |

## Manual checklist - phone (390 × 844, Scenarios 1, 2, 4 and 15)

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH22-M47 | As Carla, open **My hikes**. | The status is above the destination; the three tabs share the width; the button of the card takes the full width of its footer. | ✅ | Tabs 117 px each; button 230 px, the width of the footer. |
| MH22-M48 | Open **End your hike?**. | A dialog in the middle of the screen, inside it, with all its buttons visible; the page behind cannot be reached. | ✅ | Centre within 0 px of the screen's centre; a modal dialog. |
| MH22-M49 | Open **Cancel this hike?**. | The same as M48. | ✅ | |
| MH22-M50 | The failure state of both dialogs. | The same as M48, with the red note visible. | ✅ | |
| MH22-M51 | The **Hike already finished** state. | The same as M48, with the blue note and **Close**. | ✅ | |
| MH22-M52 | End a hike and cancel another on the phone. | As on desktop: **Finished** opens with the note. | ✅ | |

## Exploratory checklist - trying to break it

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH22-M53 | A destination made of HTML (`<img src=x onerror=alert(1)><b>Bold</b>`): look at the card, the dialog and the success note. | Shown as plain text everywhere; no image, no bold, no script. | ✅ | No element was created from the text, no alert. |
| MH22-M54 | A destination of 100 letters with no space, on desktop and on the phone. | The text wraps; no horizontal scroll; the dialog stays inside the screen. | ✅ | Page overflow 0 px; dialog 358 px on a 390 px screen. The title takes five lines on desktop, which is acceptable. |
| MH22-M55 | Double click **End hike** with the real mouse. | One dialog. | ✅ | |
| MH22-M56 | Double click **I’m back safely** with the real mouse. | One finish request; one success note. | ✅ | One `POST`, `200`. |
| MH22-M57 | A completed hike of 14 December 2025 and a planned hike of 3 January 2027. | A date outside the current year shows its year, as the registration form does. | ❌ | Shown as "Sun 14 Dec" and "Completed on Mon 15 Dec · 03:55." with no year: on Mon 14 Dec 2026 a hike finished a year ago reads as finished **tomorrow** (see O-02). |
| MH22-M58 | A hiker with 150 finished hikes opens **Finished**. | All hikes are reachable; the page stays usable, with paging or a way to load older hikes. | ❌ | 150 cards drawn at once on one page about 59,000 px tall, with no paging or "Show older hikes"; finding an old hike means scrolling through all of them (see O-03). |
| MH22-M59 | The list request fails when opening **My hikes**. | An error message and a way to retry; no empty state that suggests the hiker has no hikes. | ✅ | "Something went wrong on our side. Try again in a minute." with **Try again**. |
| MH22-M60 | Keyboard only: **Tab** to **Cancel hike**, **Enter**, then **Tab** through the dialog. | The dialog opens with focus on the safe choice **Keep the hike**; **Tab** stays inside the dialog. | ✅ | |
| MH22-M61 | While logged in, type `http://localhost:3001/hikes/999` in the address bar. | A "page not found" page with a way back. | ❌ | The home page opens with no explanation (see O-04). |

## Not covered

- **The exact boundary at the departure instant** (finishing at the departure or one millisecond before): the server uses its real clock. It is covered by the backend tests with an injected clock.
- **A real network outage:** the network error was produced in the page (the request fails before reaching the server), not by switching the browser off line.
- **Esc twice in End your hike?** (M29) was not re-run; the dialog uses the same `Modal` as **Cancel this hike?**, so O-05 most likely applies to it too.
- **M46 used the API:** the cancelled variant of Scenario 14 sent `POST /api/hikes` with the body of the form, instead of filling the form a second time; the completed variant (M45) used the real form.
- **Two tabs at once:** finishing the same hike in two browser tabs was covered through a second session (`curl`, M36 and M37), not two tabs of the page.
- **Overdue hikes:** finishing a hike that had MH-24 alerts ("hiker returned") belongs to MH-24 and was not tested here.

## Observations

| ID | Observation |
| --- | --- |
| O-01 | The planned cards also have the **Edit** button of MH-23, next to **Cancel hike**. The MH-22 definition lists only **Cancel hike**; the two do not conflict. |
| O-02 | `formatMoment` (`client/src/lib/changeBooking.js:73`) never shows the year, against the MH-22 definition (Formatting, item 1: "with the year when it is not the current one"). It is used for **Departure**, **Return** and "Completed on / Cancelled on" on the cards, in the **Cancel this hike?** text and in the "already completed / cancelled" note (`client/src/components/FinishHikeDialog/FinishHikeDialog.jsx:14` and `:17`), and on the staff card (`client/src/components/ActiveHikeCard/ActiveHikeCard.jsx:45`); the day box of the card has no year either. The registration form does show it (`formatPickedDay` in `client/src/lib/hikes.js:39`). The **Finished** tab keeps hikes forever, so after a year a past hike can show a date that is later than today (MH22-M57). |
| O-03 | The **Finished** tab has no paging: every finished hike stays on one page, so a regular hiker gets a longer and longer page, and the list request returns every hike (37 KB for 150 hikes). The tab needs paging or a "Show older hikes" button (MH22-M58). |
| O-04 | A typed URL that does not exist (`/hikes/999`) silently opens the home page, with no "page not found" page. This affects the whole app, not only MH-22 (MH22-M61). |
| O-05 | `client/src/components/Modal/Modal.jsx:30-32` blocks **Esc** only with `preventDefault()` in the `cancel` event of the native `<dialog>`. Chromium honours that once per user activation, so a second **Esc** closes the dialog while the request is pending, against the MH-22 definition ("While a request is pending the dialog cannot be closed"). If the request then fails, the red note goes into a closed dialog and the hiker believes the hike was ended (MH22-M30). |

## Sources

- [MH-22 - Confirm safe arrival](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-22.md)
- [MH-22 E2E scenarios](../e2e-definitions/MH-22-confirm-safe-arrival-e2e-scenarios.md)
- [Confirm safe arrival mockup](../mockups/confirm-safe-arrival/README.md)
- Product owner's clarifications, PO issues 53 and 64
