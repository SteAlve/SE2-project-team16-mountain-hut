# MH-205 — Register a hike frontend manual test report

## Scope and result

This report documents a **manual browser test session** of **MH-20 — Register a hike** in the QUOTA Mountain Hut application. The tester verified the **My hikes** page and the *Register a hike* dialog: access control, the empty state, manual hikes from the hut and from a custom start, the popular hikes (choose, customize, switch), the order of the passage points (keyboard and drag), missing information, past departures, a return at or before the departure, overlapping and adjacent hikes, the pending and network error states, the input limits, the list order, ownership between two hikers, the confirmation email and the phone layout.

The checks were based on the [MH-20 E2E scenarios](../e2e-definitions/MH-20-register-a-hike-e2e-scenarios.md), the [Register a hike mockup](../mockups/register-a-hike/README.md), the [hike registered email mockup](../mockups/emails/README.md#6-hike-registered-mh-20), the product owner's clarifications ([#49](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/49), [#51](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/51), [#53](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/53), [#57](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/57)) and the actual observable frontend behavior.

**Result: 76 manual checks performed, 75 Pass, 1 Fail.** Every functional check passed; the only failure (MH20-M64) is a card that does not show the year of a hike in another year, as the mockup asks (see O-01).

| Run details | Value |
| --- | --- |
| Date | 2 December 2026 |
| Tester | Ferrone Luca |
| Task | [MH-205 — MH-20 frontend manual testing](https://polito-se2-26-16.youtrack.cloud/issue/MH-205) |
| Branch / commit | `dev` / `c34b065` (same code as `qa` / `996db47`) |
| Environment | Local QUOTA deployment using Docker Compose, built from the source (`docker compose up --build`) |
| Application | `http://localhost:3001` (frontend and API) |
| Email capture | Mailpit, `http://localhost:8025` |
| Browser | Google Chrome |
| Time zone | Browser and hut in `Europe/Rome` |
| Responsive viewport | **390 × 844** |
| Database | New local PostgreSQL database of the Docker Compose application, seeded with `node scripts/seed.js` on the test day |
| Test accounts | Seeded hiker: Lucas Bennett (`lucas.bennett@quota.example`); seeded employee: James Taylor (`james.taylor@quota.example`); seeded warden: Emily Parker (`emily.parker@quota.example`); second hiker created with *Sign up* during the session: Giulia Rossi (`giulia.rossi.mh20@example.com`) |

## Method and test data

The tester used the real running frontend and backend, with no mocked responses. The requests and responses of `GET /api/hikes` and `POST /api/hikes` were recorded from the browser's network traffic, to check the status codes, the bodies and that no registration request is sent while the hiker fills, closes or fixes a draft. Persistence was checked by reloading **My hikes** and comparing with the `hike` table in the database. Every confirmation email was opened in Mailpit, in **Plain text** and **HTML**. Separate browser sessions were used for the visitor, the employee, the warden and the two hikers.

Three states needed a special setup:

- **Pending state** (MH20-M59): the network was throttled with a latency of 2.5 s, so that the dialog stays in *Registering…* long enough to inspect it.
- **Network error** (MH20-M60): the browser was put **Offline** before *Register hike*.
- **Stale browser** (MH20-M42): the browser clock was set to **Mon 30 Nov 2026, 12:00**, two days before the server's, so that only the server sees the departure as past.

The hike in the past used for the list order (MH20-M63) cannot be registered from the UI, so it was inserted in the database: *Past hike Monviso*, 20 Nov 2026, 08:00–16:00, one passage point.

The test day **D** is **Wednesday 2 December 2026**. The hiker had no hikes and no bookings at the start. Each check used its own days or its own interval, so that no check depends on another. The main hikes registered during the session:

| Hike | Day and times | Start · passage points | Use in this session |
| --- | --- | --- | --- |
| Rifugio Quintino Sella | Wed 9 Dec, 08:00 – 16:30 | Hut · none | Manual hike from the hut (MH20-M13 – M16) |
| Monte Granero | Thu 10 Dec 07:00 – Fri 11 Dec 15:00 | Pian del Re · Lago Fiorenza, Colle del Granero | Custom start, return on the next day (MH20-M17 – M20) |
| Passo Alpe Lunga | Sat 12 Dec, 08:00 – 17:00 | Hut · Colle Basso, Pian dei Fiori | Popular hike as it is (MH20-M21 – M22) |
| Lago Chiaretto e Lago Superiore | Sun 13 Dec, 09:00 – 14:00 | Pian della Regina · Viso Mozzo alto | Popular hike *Lago Chiaretto*, edited (MH20-M23) |
| Cima Rossa | Mon 14 Dec, 06:30 – 18:45 | Chiesa di Crissolo · Bivacco Nord | *Passo Alpe Lunga* switched to *Cima Rossa* (MH20-M24 – M25) |
| Punta Udine / Rocca la Meja | Tue 15 Dec and Wed 16 Dec, 08:00 – 12:00 | Hut · A – D / A – G | Moving the passage points (MH20-M27 – M31) |
| Monte Meidassa | Tue 22 Dec, 09:00 – 13:00 | Hut · none | Existing hike for the overlap checks (MH20-M48 – M54) |
| Punta Venezia | Wed 23 Dec, 09:00 – 11:00 | Hut · none | Existing hike for the adjacent and separate hikes (MH20-M55 – M58) |
| Colle delle Traversette | Tue 5 Jan 2027, 08:00 – 15:00 | Hut · none | A day in another year (MH20-M64) |

## Manual checklist — access and navigation

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M01 | As a visitor (logged out), open `http://localhost:3001/hikes`. | Redirect to **Log in**; after logging in as the hiker, back to **My hikes**. | ✅ | |
| MH20-M02 | As the hiker, inspect the navbar and select **My hikes**. | The link **My hikes** is after *My bookings* and opens `/hikes`. | ✅ | Navbar: The hut · Book a table · My bookings · My hikes. |
| MH20-M03 | As the employee, inspect the navbar and open `/hikes`. | No **My hikes** link; redirect to **Slots & tables** (`/slots`). | ✅ | |
| MH20-M04 | As the warden, inspect the navbar and open `/hikes`. | No **My hikes** link; redirect to `/slots`. | ✅ | |
| MH20-M05 | From the employee, warden and visitor sessions, send `GET /api/hikes` and a valid `POST /api/hikes`. | Employee and warden **403**, visitor **401**; no hike data in the answers; no hike saved and no email sent. | ✅ | 403 "Only hikers have hikes" / "Only hikers can register a hike"; 401 "Authentication required". 0 hikes in the database, 0 emails. |
| MH20-M06 | As the hiker with no hikes, open **My hikes**. | Subtitle "Your registered hikes, by departure date."; **No registered hikes** with its text and **Register a hike**; the *Good to know* box with its four lines. | ✅ | |

## Manual checklist — the dialog and discarding a draft

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M07 | Select **Register a hike**. | The dialog **Register a hike** opens with its subtitle, the three steps (*Start from a popular hike* · Optional, *When*, *Route description*) and *Your route*. **Start** is filled with "Rifugio Alpe Lunga · 2.450 m"; the days show "Choose a day" and the times "–:–"; no popular hike is chosen; the route counter reads "0 / 500"; the footer reads "Nothing is saved yet." | ✅ | |
| MH20-M08 | Fill a destination, a route and the departure, then select **Close**; open the dialog again. | The dialog closes; the new form is empty again, with the hut as start. | ✅ | |
| MH20-M09 | Choose the popular hike *Cima Rossa*, edit its destination, then press **Escape**; open the dialog again. | The dialog closes; the new form has no popular hike chosen, no passage points and an empty destination. | ✅ | |
| MH20-M10 | After MH20-M08 and M09, reload **My hikes** and check Network and Mailpit. | No `POST /api/hikes` was sent; the list is still empty; no email. | ✅ | |
| MH20-M11 | Open **Departure, time**, then press **Escape**. | Only the time picker closes; the *Register a hike* dialog stays open and the time stays "–:–". | ✅ | |
| MH20-M12 | Choose the departure day in the date field and the time with **Departure hour**, **Departure minute** and **Done**; the same for the return. | The fields show "Wed 9 Dec" and "08:00"; the minutes go in steps of 5. | ✅ | See O-02 for the 5-minute steps. |

## Manual checklist — a manual hike from the hut

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M13 | Register *Rifugio Quintino Sella*, Wed 9 Dec 08:00 – 16:30, start left at the hut, no passage points, no popular hike. | `POST /api/hikes` returns **201** with `start: null`; the dialog closes; the blue note "Your hike to Rifugio Quintino Sella is registered. We emailed the confirmation to lucas.bennett@quota.example." is shown. | ✅ | |
| MH20-M14 | Inspect the new card. | Day box *WED 9 DEC*, the destination as title, the route, *Departure* "Wed 9 Dec · 08:00", *Return* "Wed 9 Dec · 16:30"; *Planned route*: "Rifugio Alpe Lunga · Starting point" then the destination. No *Show passage points* line. | ✅ | |
| MH20-M15 | Reload **My hikes**. | The same card is shown; the blue note is gone; `GET /api/hikes` returns the hike with `start: null`. | ✅ | |
| MH20-M16 | Open the email in Mailpit (Plain text and HTML). | One email to the hiker, subject "Your hike is registered: Rifugio Quintino Sella", with name, **Start: Rifugio Alpe Lunga**, destination, route, departure, expected return and registration time; no *Passage points* section. | ✅ | Departure "9 December 2026, 08:00", Expected return "9 December 2026, 16:30", Registered on "2 December 2026, 10:22". |

## Manual checklist — a custom start and passage points

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M17 | Replace **Start** with "Pian del Re", add the passage points "Lago Fiorenza" and "Colle del Granero", register *Monte Granero*, Thu 10 Dec 07:00 – Fri 11 Dec 15:00. | **201**; the request has `start: "Pian del Re"` and the two points in order. | ✅ | |
| MH20-M18 | Inspect the card right after the registration. | The passage points are open: "Hide 2 passage points", Lago Fiorenza, Colle del Granero, between *Pian del Re · Starting point* and *Monte Granero · Destination*. *Return* reads "Fri 11 Dec · 15:00". | ✅ | |
| MH20-M19 | Reload, then select **Show 2 passage points** and **Hide 2 passage points**. | After the reload the points are closed; the line opens them in the saved order and closes them again; start and destination stay visible. | ✅ | |
| MH20-M20 | Open the email of *Monte Granero*. | **Start: Pian del Re** and the section *Passage points, in order*: Lago Fiorenza, Colle del Granero, in Plain text and HTML. | ✅ | |

## Manual checklist — popular hikes

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M21 | In a new form, with both times empty, select **Passo Alpe Lunga** while watching Network. | The card is marked as chosen; destination, route and the points *Colle Basso*, *Pian dei Fiori* are filled in order; the start stays the hut; both days and times stay empty; no request is sent. | ✅ | |
| MH20-M22 | Choose the times (Sat 12 Dec 08:00 – 17:00), register, reload and open the points. | Exactly one `POST` (**201**); the card shows the popular hike's destination, route and points with the chosen times. | ✅ | |
| MH20-M23 | Choose **Lago Chiaretto**, set the start "Pian della Regina" and the times, edit the destination, the route and the point, then register and reload. | The edited values are saved: *Lago Chiaretto e Lago Superiore*, the edited route, the point *Viso Mozzo alto*, the custom start. | ✅ | |
| MH20-M24 | Choose **Passo Alpe Lunga**, set the start "Chiesa di Crissolo" and the times Mon 14 Dec 06:30 – 18:45, edit the destination and a point, then select **Cima Rossa** while watching Network. | Destination, route and points are replaced by those of *Cima Rossa*; the custom start and the four day and time values stay; *Cima Rossa* is the only one marked; no request is sent. | ✅ | |
| MH20-M25 | Register the switched hike and reload. | The card shows *Cima Rossa*, "Normal route, same way back", *Bivacco Nord*, the start *Chiesa di Crissolo* and 06:30 – 18:45. | ✅ | |
| MH20-M26 | In a new form, select **Lago Chiaretto** again. | The original values are loaded ("Lago Chiaretto", "Via the Chiaretto lake", *Viso Mozzo*): the edits of MH20-M23 did not change the popular hike. | ✅ | |

## Manual checklist — the order of the passage points

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M27 | Add the points A, B, C, D; rename B to "  B revised  " (spaces around); remove C; add one blank row. Focus **Move D** and press **Arrow Up** twice. | The list becomes D, A, B revised, blank; the focus stays on **Move D**. | ✅ | |
| MH20-M28 | Register (*Punta Udine*) and reload. | The request and the card have D, A, B revised: the text is trimmed, the removed and blank rows are not saved. | ✅ | |
| MH20-M29 | Add the points A – G, rename B, remove C and add a blank row (7 rows). | The list stops growing and scrolls inside *Your route*; **Start**, **Add a passage point**, **Destination**, **Close** and **Register hike** stay in view. | ✅ | List box 232 px high for 406 px of points. |
| MH20-M30 | Drag **Move D** by its handle above A. | While dragging, D is highlighted and a line shows where it will land (above A); after the drop the list is D, A, B revised, E, F, G, blank. | ✅ | |
| MH20-M31 | Register (*Rocca la Meja*), reload and open the points. | Saved and shown in the order D, A, B revised, E, F, G. | ✅ | |
| MH20-M32 | Inspect **Start** and **Destination** in *Your route*. | They have no move handle and no remove button; Start is always first and Destination always last. | ✅ | |

## Manual checklist — missing information

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M33 | In an empty form, select **Register hike** while watching Network. | Under the fields: "Choose the departure day and time.", "Choose the return day and time.", "Describe your route.", "Enter a destination."; the fields are red; the focus goes to the first one; the footer reads "Nothing has been saved."; no request is sent. | ✅ | |
| MH20-M34 | Clear **Start**, write only spaces in **Route**, then submit. | "Enter a starting point." under Start and "Describe your route." under Route. | ✅ | |
| MH20-M35 | Choose only the departure day (no time) and only the return time (no day), then submit. | "Choose the departure day and time." and "Choose the return day and time." under the two pairs. | ✅ | |
| MH20-M36 | Inspect the form after the refusals. | The valid values are kept (destination "Becca di Viso", departure day, return time). | ✅ | |
| MH20-M37 | Fix the fields one by one, then submit. | Each message goes away when its field is fixed; the hike is registered (**201**). | ✅ | |
| MH20-M38 | Check the database and Mailpit after MH20-M33 – M37. | Only the corrected hike was saved and only its email was sent. | ✅ | |

## Manual checklist — past departure and the current minute

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M39 | Departure the day before (Tue 1 Dec, 12:30), then **Register hike**. | "The departure cannot be in the past." under the departure; no request; the footer reads "Nothing has been saved." | ✅ | |
| MH20-M40 | Departure today at an earlier time (10:05, at 10:23), then **Register hike**. | The same message; no request. | ✅ | |
| MH20-M41 | Choose a later departure (Sat 19 Dec 08:00) and submit. | The message goes away when the departure changes; the hike is registered (**201**). | ✅ | |
| MH20-M42 | With the browser clock two days back (30 Nov), departure Tue 1 Dec 10:00, submit. | The browser lets it through, the server answers **400** `DEPARTURE_IN_PAST`; the dialog shows "The departure cannot be in the past." under the departure and stays open; nothing saved, no email. | ✅ | |
| MH20-M43 | At 10:25:15, register a departure today at **10:25** (the current minute). | **201**; after the reload the card shows "Wed 2 Dec · 10:25". | ✅ | |

## Manual checklist — return at or before the departure

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M44 | Departure Sun 20 Dec 09:00, return the same day at 07:00. | "The return must be after the departure."; no request; the draft is kept. | ✅ | |
| MH20-M45 | Departure Sun 20 Dec 09:00, return Sat 19 Dec 18:00. | The same message; no request; the draft is kept. | ✅ | |
| MH20-M46 | Departure and return both Sun 20 Dec 09:00. | The same message; no request; the draft is kept. | ✅ | |
| MH20-M47 | Change the return to Mon 21 Dec 10:00 and submit. | **201**; the card shows *Return* "Mon 21 Dec · 10:00". | ✅ | |

## Manual checklist — overlapping hikes

The existing hike is *Monte Meidassa*, Tue 22 Dec 09:00 – 13:00. Each attempt has its own destination and route.

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M48 | Register 12:00 – 15:00 (overlaps the end). | **409** `HIKE_OVERLAP`; red note "These times overlap your hike to Monte Meidassa (Tue 22 Dec, 09:00 – 13:00). Choose other times. Nothing has been saved."; every choice is kept. | ✅ | |
| MH20-M49 | Register 10:00 – 11:00 (inside). | The same **409** and note. | ✅ | |
| MH20-M50 | Register 09:00 – 13:00 (identical). | The same **409** and note. | ✅ | |
| MH20-M51 | Register 07:00 – 10:00 (overlaps the beginning). | The same **409** and note. | ✅ | |
| MH20-M52 | Register 07:00 – 15:00 (contains it). | The same **409** and note. | ✅ | |
| MH20-M53 | After each refusal, check the database and Mailpit. | No hike saved for the refused destinations, no email; *Monte Meidassa* unchanged. | ✅ | |
| MH20-M54 | In the last refused draft, change the times to 14:00 – 16:00 and submit, then reload. | The red note goes away when the times change; **201**; both cards show their own times. | ✅ | |

## Manual checklist — adjacent and separate hikes

The existing hike is *Punta Venezia*, Wed 23 Dec 09:00 – 11:00.

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M55 | Register 11:00 – 13:00 the same day (starts when it ends). | **201**. | ✅ | |
| MH20-M56 | Register 07:00 – 09:00 the same day (ends when it starts). | **201**. | ✅ | |
| MH20-M57 | Register 15:00 – 17:00 the same day (a gap) and 09:00 – 11:00 on Thu 24 Dec (another day). | **201** for both. | ✅ | |
| MH20-M58 | Reload **My hikes**. | Each hike has its own card and times; the shared endpoints 09:00 and 11:00 are kept. | ✅ | |

## Manual checklist — saving, network error and limits

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M59 | With the network slowed down, select **Register hike**, then press **Escape** while it is saving. | The button reads **Registering…**; the button, **Close**, the fields and the popular hikes are disabled; Escape does not close the dialog; once the answer arrives the dialog closes and the hike is saved once. | ✅ | |
| MH20-M60 | Put the browser **Offline**, submit; then go back online and submit again. | Red note "Something went wrong on our side. Try again in a minute. Nothing has been saved."; every choice is kept; the second attempt is registered (**201**). | ✅ | |
| MH20-M61 | Type 101 characters in **Start**, **Destination** and a passage point, and 501 in **Route**; submit and reload. | The fields stop at 100, 100, 100 and 500 characters; the counter reads "500 / 500"; the saved hike and its card have the full 100 and 500 characters. | ✅ | |
| MH20-M62 | Add 100 passage points, then try to add one more. | **Add a passage point** is disabled at 100; no 101st row. | ✅ | |

## Manual checklist — the list, the year and two hikers

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M63 | With the past hike inserted in the database (20 Nov), open **My hikes** and reload twice. | All the hikes are listed in departure order, the past one first, the same order after each reload and as in the database. | ✅ | 23 hikes, from Fri 20 Nov to Tue 5 Jan. The past hike has no status (see O-03). |
| MH20-M64 | Register *Colle delle Traversette* on Tue 5 Jan 2027 and inspect the form and the card. | In the form and on the card the day shows the year: "Tue 5 Jan 2027". | ❌ | The form shows "Tue 5 Jan 2027", but the card shows "Tue 5 Jan · 08:00" and "TUE 5 JAN", with no year (O-01). |
| MH20-M65 | Sign up a second hiker (Giulia Rossi) and register a hike with the same interval as *Monte Meidassa* (Tue 22 Dec 09:00 – 13:00), with a custom start and a point. | **201**: two different hikers can have the same interval. | ✅ | |
| MH20-M66 | Reload **My hikes** in both sessions; call `GET /api/hikes` as Giulia. | Each hiker sees only their own hikes and route details; the email of Giulia's hike goes only to Giulia. | ✅ | |
| MH20-M67 | Count the confirmation emails of the session. | Exactly one email per hike saved from the app, from `no-reply@quota.example`. | ✅ | 23 hikes saved from the app by Lucas Bennett, 23 emails. |

## Manual checklist — phone layout (390 × 844)

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH20-M68 | Open the app at 390 × 844 as the hiker. | The navbar is folded into **Open menu**, where **My hikes** is. | ✅ | |
| MH20-M69 | Open **My hikes**. | One column; *Register a hike* full width; the cards fit the screen, details under the destination; *Good to know* under the list; no horizontal scroll. | ✅ | |
| MH20-M70 | Open **Register a hike**. | A sheet from the bottom, full width; its content scrolls; the footer, **Register hike** (first) and **Close** stay visible. | ✅ | |
| MH20-M71 | Open a time picker in the sheet. | The picker fits the screen at the bottom. | ✅ | |
| MH20-M72 | Choose *Lago Chiaretto*, change the destination, choose the times and register. | It works as on desktop; the sheet closes and the blue note is readable. | ✅ | |

## Manual checklist — texts against the mockup

| ID | Manual check | Result | Observed behavior |
| --- | --- | --- | --- |
| MH20-M73 | Page texts: eyebrow, subtitle, empty state, *Good to know*. | ✅ | Same as the mockup. |
| MH20-M74 | Dialog texts: title, subtitle, steps, *Your route* hint, placeholders, footer ("Nothing is saved yet." / "Nothing has been saved."). | ✅ | Same as the mockup. |
| MH20-M75 | Messages: missing information, past departure, return before departure, overlap, server or network error, registered. | ✅ | Same as the mockup, word for word. |
| MH20-M76 | Email: subject, rows, *Passage points* section, closing "Have a good hike!". | ✅ | Same as the email mockup. |

## Not covered

- **The exact server boundary of the current minute** (for example 10:25 accepted and 10:24 refused at 10:25:45): the server uses its real clock, and the time picker has only 5-minute steps. MH20-M43 checked a departure in the current minute; the exact boundary is covered by the backend tests with an injected clock.
- **An email that fails to send:** with Mailpit running, every email was delivered. A failed send (the hike stays registered) is covered by the backend test with an injected mailer.
- **Dragging a passage point with a finger on a phone:** the drag was checked with the mouse on desktop; on the phone the points were not moved.

## Observations

| ID | Observation |
| --- | --- |
| O-01 | A hike in another year shows its year only in the form ("Tue 5 Jan 2027"). On the **My hikes** card the day box ("TUE 5 JAN"), *Departure* and *Return* ("Tue 5 Jan · 08:00") have no year, while the [mockup](../mockups/register-a-hike/README.md#texts-and-answers) says "A day in another year shows it (*Sat 17 Jul 2027*)" (MH20-M64). With past hikes in the list, a hike of last year cannot be told apart from one of this year. |
| O-02 | The time picker has minutes in steps of 5, while the API accepts any minute. A hiker who leaves at 10:23 has to choose 10:25 (or 10:20, which is refused as past) (MH20-M12, MH20-M43). |
| O-03 | **My hikes** lists the past hikes with no status, as the open question in the mockup ("Which hikes are listed") still says. Completing a hike is MH-22. |
| O-04 | The red overlap note goes away at the first edit of any field, as the code intends, even before the times are changed (MH20-M54). The next *Register hike* shows it again if the times still overlap. |
| O-05 | Every time the dialog opens, **Start** is already filled with the hut (*Rifugio Alpe Lunga · 2.450 m*), and choosing a popular hike does not change it (MH20-M07, MH20-M21, MH20-M24). This is as the [mockup](../mockups/register-a-hike/README.md) asks ("Filled with the hut; the hiker can change it"), and a start left at the hut is saved as `start: null` (MH20-M13). It is still a team decision not confirmed by the product owner, who lists only the destination, the route and the passage points ([#49](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/49)). |
| O-06 | A passage point cannot be dragged before **Start**: the first place a point can take is right after the start (MH20-M30, MH20-M32). This is as the [mockup](../mockups/register-a-hike/README.md) asks ("The start and the destination keep their place"), and the dialog tells the hiker so in the *Your route* hint. A hiker who wants to start from one of the passage points has to write it in **Start** and remove it from the passage points. |

## Sources

- [MH-20 — Register a hike](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-20.md)
- [MH-20 E2E scenarios](../e2e-definitions/MH-20-register-a-hike-e2e-scenarios.md)
- [Register a hike mockup](../mockups/register-a-hike/README.md)
- [Hike registered email mockup](../mockups/emails/README.md#6-hike-registered-mh-20)
- Product owner's clarifications [#49](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/49), [#51](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/51), [#53](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/53), [#57](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/57)
