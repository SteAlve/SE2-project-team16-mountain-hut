# MH-222 — Active hikes frontend manual test report

## Scope and result

This report documents a **manual browser test session** of **MH-21 — View active hikes** in the QUOTA Mountain Hut application. The tester verified the staff page **Active hikes**: access for the employee and the warden and the denial for hikers and visitors, the empty state, the moment a hike becomes active (with the automatic refresh), the list (order by expected return, the content of each card and the count of hikers), the planned route with its passage points, hikes that stay listed after their expected return, the **Refresh** button, the failures of the list, an expired session and the phone layout.

The checks were based on the [MH-21 E2E scenarios](../e2e-definitions/MH-21-view-active-hikes-e2e-scenarios.md), the [Active hikes mockup](../mockups/active-hikes/README.md), the [OpenAPI contract](../openapi.json) (`GET /api/staff/hikes/active`), the product owner's clarifications ([#49](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/49), [#51](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/51), [#53](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/53)) and the actual observable frontend behavior. The official [MH-21 story](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-21.md) has no approved clarifications: the order of the list, the count, the refresh and the access of the warden are decisions of the team's mockup.

**Result: 38 manual checks performed, 38 passed, 0 failed.** The employee and warden can view the active hikes, and the page behavior, refresh, error handling and phone layout passed the listed checks. Two behavior details are recorded for confirmation: an expanded route closes after refresh (O-01), and the hiker count is shown on a phone although the phone mockup omits it (O-02).

| Run details     | Value                                                                                                                                                                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date            | 3 December 2026                                                                                                                                                                                                                                                                        |
| Tester          | Audenino Paolo                                                                                                                                                                                                                                                                         |
| Task            | [MH-222 — MH-21 frontend manual testing](https://polito-se2-26-16.youtrack.cloud/issue/MH-222)                                                                                                                                                                                         |
| Branch / commit | `qa` / `0804de8`                                                                                                                                                                                                                                                                   |
| Environment     | Local QUOTA deployment using Docker Compose, built from the source, on a new database (`docker compose down -v`, then `docker compose up --build`)                                                                                                                                 |
| Application     | `http://localhost:3001` (frontend and API)                                                                                                                                                                                                                                           |
| Browser         | Google Chrome with DevTools                                                                                                                                                                                                                                                            |
| Time zone       | Browser and hut in `Europe/Rome`                                                                                                                                                                                                                                                     |
| Viewports       | Desktop **1280 × 800**; phone **390 × 844**                                                                                                                                                                                                                              |
| Database        | New local PostgreSQL database (`mountain_hut`) of the Docker Compose application, seeded with `node scripts/seed.js` on the test day                                                                                                                                               |
| Test accounts   | Only seeded accounts: employee James Taylor (`james.taylor@quota.example`); employee Oliver Wilson (`oliver.wilson@quota.example`, used only for the expired session); warden Emily Parker (`emily.parker@quota.example`); hiker Lucas Bennett (`lucas.bennett@quota.example`) |

## Method and test data

The tester used the real running frontend and backend, with no mocked responses. Chrome DevTools **Network → Fetch/XHR** was used to record `GET /api/staff/hikes/active` (status, body and number of requests), to check that nothing but that request is sent by **Refresh** and by the timer, and to simulate a failure (**Network request blocking** of `*hikes/active*`) and a slow answer (throttling). **Elements** was used to check `aria-expanded` of the passage-point toggles.

The seed creates **no hikes** and only one hiker, Lucas Bennett, so the whole session uses him. His hikes cannot overlap, so the three hikes below are scheduled at different times. They use the three **popular hikes** in the *Register a hike* form (*Lago Chiaretto*, *Passo Alpe Lunga* and *Cima Rossa*), with their route descriptions and passage points unchanged. Hikes that have already started cannot be registered through the UI (MH-20 rejects a departure in the past), so two are inserted with `psql`; the third is registered by the hiker through **My hikes → Register a hike**.

The sections are in the order they were run, because the data of one section is the starting point of the next: the page is empty until hike A becomes active, and hikes B and C are loaded only in the section "the list of hikes".

### Test day and hikes

The test day **D** is **Thursday 3 December 2026**. All the hikes start from the hut (no custom start), so the cards say *Rifugio Alpe Lunga* (the form shows *Rifugio Alpe Lunga · 2.450 m*). Times are the hut's time.

| Hike | Popular hike · route description                                    | Passage points                | Departure → expected return       | How it is created |
| ---- | -------------------------------------------------------------------- | ----------------------------- | ---------------------------------- | ----------------- |
| A    | **Lago Chiaretto** · Via the Chiaretto lake                   | Viso Mozzo                    | Thu 3 Dec 21:30 → Fri 4 Dec 10:00 | manually          |
| B    | **Passo Alpe Lunga** · Ridge path, then down the south valley | Colle Basso · Pian dei Fiori | Thu 3 Dec 09:00 → 12:00           | database          |
| C    | **Cima Rossa** · Normal route, same way back                  | Bivacco Nord                  | Tue 1 Dec 08:00 → 17:00           | database          |

All three are Lucas Bennett's. Expected order of the list, by expected return: **C** (Tue 1 Dec 17:00), **B** (Thu 3 Dec 12:00), **A** (Fri 4 Dec 10:00). A is registered first, so it has the lowest id: the order of the list is not the order of creation (B is inserted before C, A before both).

If the text of a popular hike in the form differs from the route description or the passage points above, use what the form shows for A and for the SQL, and write it in the observations.

Hikes B and C are inserted with `docker compose exec db psql -U postgres -d mountain_hut`, in this order (B, then C):

```sql
INSERT INTO hike (hiker_id, start_point, destination, route, passage_points, departure_at, return_at) VALUES
 ((SELECT id FROM app_user WHERE email = 'lucas.bennett@quota.example'), NULL, 'Passo Alpe Lunga',
  'Ridge path, then down the south valley', ARRAY['Colle Basso','Pian dei Fiori'],
  TIMESTAMP '2026-12-03 09:00' AT TIME ZONE 'Europe/Rome', TIMESTAMP '2026-12-03 12:00' AT TIME ZONE 'Europe/Rome'),
 ((SELECT id FROM app_user WHERE email = 'lucas.bennett@quota.example'), NULL, 'Cima Rossa',
  'Normal route, same way back', ARRAY['Bivacco Nord'],
  TIMESTAMP '2026-12-01 08:00' AT TIME ZONE 'Europe/Rome', TIMESTAMP '2026-12-01 17:00' AT TIME ZONE 'Europe/Rome');
```

For the check with the expired session:

```sql
DELETE FROM session WHERE user_id = (SELECT id FROM app_user WHERE email = 'oliver.wilson@quota.example');
```

For the checks on the API, run in the Console of the window with the right session (same origin, so the cookie is sent):

```js
fetch('/api/staff/hikes/active').then(async (r) => [r.status, await r.json()])
```

Record before the session:

| What                                 | Value       |
| ------------------------------------ | ----------- |
| Hikes in the database after the seed | 1           |
| Time of the session start            | start 21:00 |

## Manual checklist — access and navigation

| ID       | Manual check                                                                                                                             | Expected                                                                                                                                      | Result | Observed behavior |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M01 | As a visitor (logged out), open `http://localhost:3001/hikes/active`.                                                                  | Redirect to **Log in**; after logging in as the employee, back to **Active hikes**.                                               | ✅     |                   |
| MH21-M02 | As the hiker (Lucas Bennett), inspect the navbar and open `/hikes/active`.                                                             | The navbar has no **Active hikes** link; the **Staff only** page is shown; no hike data.                                          | ✅     |                   |
| MH21-M03 | As the employee (James Taylor), inspect the navbar and select **Active hikes**.                                                    | The link **Active hikes** is after *The hut*, *Slots & tables* and *Reservations*; it opens `/hikes/active` and looks selected. | ✅     |                   |
| MH21-M04 | Repeat M03 as the warden (Emily Parker).                                                                                                 | Same navbar, same link and the same page as the employee.                                                                                     | ✅     |                   |
| MH21-M05 | From the hiker, the employee, the warden and a visitor window run the `GET /api/staff/hikes/active` snippet (the list is still empty). | Employee and warden **200** with `[]`; hiker **403**; visitor **401**; no hike data in the 403 and 401 answers.           | ✅     |                   |
| MH21-M06 | As the employee at 390 × 844, open the menu button.                                                                                     | **Active hikes** is in the menu and opens the page.                                                                                     | ✅     |                   |

## Manual checklist — empty state and a hike that has not started

| ID       | Manual check                                                                                                                                                                                                                                          | Expected                                                                                                                                                                                                                                                                                                                                                    | Result | Observed behavior |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M07 | As the employee open **Active hikes** (desktop, no hikes in the database).                                                                                                                                                                      | The title **Active hikes** with the subtitle "Hikers on a hike now, by expected return time."; **No active hikes.** and "Hikers who are on a hike will appear here, with the time they expect to be back."; no count; **Refresh** and "Updated *21:12*" (a successful empty load counts); the *Good to know* box with its four lines. | ✅     |                   |
| MH21-M08 | Throttle the network (Slow 3G) and reload the page.                                                                                                                                                                                                   | While the request is pending "Loading the active hikes…" is shown and **No active hikes.** is not; the empty message appears only when the answer arrives.                                                                                                                                                                                           | ✅     |                   |
| MH21-M09 | Repeat M07 at 390 × 844.                                                                                                                                                                                                                             | Same texts in one column; **Refresh** and the update time visible; no count.                                                                                                                                                                                                                                                                          | ✅     |                   |
| MH21-M10 | As Lucas Bennett open **Register a hike**, choose the popular hike **Lago Chiaretto**, set the departure today at 21:30 (at least 3 minutes ahead) and the expected return Fri 4 Dec 10:00, then **Register hike**. Note the time. | Hike A is saved and appears in **My hikes** with *Lago Chiaretto*, *Via the Chiaretto lake* and the point *Viso Mozzo*.                                                                                                                                                                                                                         | ✅     |                   |
| MH21-M11 | About 3 minutes before 21:30, as the employee reload **Active hikes** (F5) and note the update time 21:27. Do not touch the page afterwards.                                                                                                    | A is not listed: **No active hikes.**; "Updated" shows; no count.                                                                                                                                                                                                                                                                                     | ✅     | L=21:27           |

## Manual checklist — a hike becomes active at its departure

| ID       | Manual check                                                                                                              | Expected                                                                                                                                                                                                                                                                                                                                 | Result | Observed behavior |
| -------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M12 | Keep the page open without touching it, watching Network. About 5 minutes after 21:27 (so after 21:30) look at the list. | No list request before 21:27 + 5 min; then one request is sent by itself (no click, no reload); A appears as the only card, with "1 hiker on a hike" (singular); "Updated" shows the time of that request.                                                                                                                              | ✅     |                   |
| MH21-M13 | Read the card of A and open its passage point.                                                                            | The hiker *Lucas Bennett*; *Lago Chiaretto* with the route *Via the Chiaretto lake*; **Departure** *Thu 3 Dec · 21:30*; the expected return *10:00* with *Fri 4 Dec*; **Starting point** *Rifugio Alpe Lunga*, **Destination** *Lago Chiaretto*; **Show 1 passage point** shows *Viso Mozzo*. | ✅     |                   |
| MH21-M14 | Select **Refresh**.                                                                                                 | One `GET /api/staff/hikes/active`; still one card of A with the count "1 hiker on a hike"; the update time advances; **My hikes** of Lucas is intact.                                                                                                                                                                            | ✅     |                   |

## Manual checklist — the list of hikes

Insert B and C with the SQL above (B first, then C). A is already there.

| ID       | Manual check                                               | Expected                                                                                                                                                                                                                                                      | Result | Observed behavior |
| -------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M15 | After the SQL, as the employee select **Refresh**.   | Three cards, in this order: **C** (return Tue 1 Dec 17:00), **B** (Thu 3 Dec 12:00), **A** (Fri 4 Dec 10:00).                                                                                                                               | ✅     |                   |
| MH21-M16 | Read each card and compare it with the table of the hikes. | Each card shows *Lucas Bennett*, the destination in bold with the route description, **Departure** (day · time) and the expected return (time and, under it, the day, also when it is not today), as in the table.                                   | ✅     |                   |
| MH21-M17 | Read the count above the list.                             | "1 hiker on a hike": Lucas Bennett, with three cards, is counted once.                                                                                                                                                                                        | ✅     |                   |
| MH21-M18 | Press F5 and read the list again.                          | The same three cards in the same order, with the same count.                                                                                                                                                                                                  | ✅     |                   |
| MH21-M19 | Look for any control on the cards.                         | No edit, cancel or complete control: the only buttons are **Refresh** and the passage-point toggles.                                                                                                                                                    | ✅     |                   |
| MH21-M20 | Open the page as the warden.                               | Same three cards, same order, same count as the employee.                                                                                                                                                                                                     | ✅     |                   |
| MH21-M21 | Run the API snippet as the employee and as the hiker.      | Employee **200** with three entries in the same order, each with `hiker` (`id`, `firstName`, `lastName`), `start`, `destination`, `route`, `passagePoints`, `departureAt` and `returnAt`; hiker **403** with no list or name. | ✅     |                   |

## Manual checklist — the planned route

| ID       | Manual check                                                                               | Expected                                                                                                                                                                                             | Result | Observed behavior |
| -------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M22 | Read the **Planned route** of B.                                                     | **Starting point** *Rifugio Alpe Lunga*, then **Destination** *Passo Alpe Lunga*.                                                                                                    | ✅     |                   |
| MH21-M23 | Look at the toggles of the three cards (all closed).                                       | B reads **Show 2 passage points** (plural); A and C read **Show 1 passage point** (singular).                                                                                            | ✅     |                   |
| MH21-M24 | Open B.                                                                                    | The points *Colle Basso*, *Pian dei Fiori* in this order between the start and the destination, which stay visible; the line reads **Hide 2 passage points**; the other cards stay closed. | ✅     |                   |
| MH21-M25 | Select **Hide 2 passage points**.                                                    | The points are hidden and the line reads **Show 2 passage points** again.                                                                                                                      | ✅     |                   |
| MH21-M26 | Open C using only the keyboard (Tab, Enter or Space); check `aria-expanded` in Elements. | The point *Bivacco Nord* is shown; `aria-expanded` is `true` when open and `false` when closed; the card grows only while it is open.                                                        | ✅     |                   |
| MH21-M27 | (Exploratory) Open B, then select **Refresh**.                                       | Record whether B stays open or closes; the content and the order do not change.                                                                                                                      | ✅     | closes            |

## Manual checklist — hikes stay listed after their expected return

| ID       | Manual check                                                                                                                                   | Expected                                                                                                                                  | Result | Observed behavior |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M28 | Look at C (returned Tue 1 Dec) and B (returned today at 12:00), then select **Refresh**. In `psql` run `SELECT count(*) FROM hike;`. | C and B are still listed, at the same place, with their expected return; nothing is completed or removed; the database still has 3 hikes. | ✅     |                   |

## Manual checklist — Refresh button

| ID       | Manual check                                                      | Expected                                                                                                                                             | Result | Observed behavior |
| -------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M29 | Throttle the network, clear Network and select **Refresh**. | One `GET /api/staff/hikes/active`; **Refresh** is disabled until the answer arrives; afterwards "Updated 21:52" shows the time of that load. | ✅     |                   |

## Manual checklist — failures of the list and an expired session

Use **Network request blocking** with the pattern `*hikes/active*` to make the list request fail.

| ID       | Manual check                                                                                                                                     | Expected                                                                                                                                                                                                                          | Result | Observed behavior |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M30 | Block the request and open the page as the employee in a fresh tab.                                                                              | The red note "Something went wrong on our side. Try again in a minute."; no cards, no **No active hikes.**, no "Updated" time; **Refresh** is available.                                                              | ✅     |                   |
| MH21-M31 | Unblock the request and select **Refresh**.                                                                                                | The note disappears; the three cards and the count appear; "Updated" shows the time of this load.                                                                                                                                 | ✅     |                   |
| MH21-M32 | With the list open, block the request and select **Refresh**.                                                                              | The red note is shown above the list; the three cards, the count and the update time stay as they were.                                                                                                                           | ✅     |                   |
| MH21-M33 | Unblock the request and select **Refresh**.                                                                                                | The note is gone; the list and the count are those of the server; the update time advances.                                                                                                                                       | ✅     |                   |
| MH21-M34 | As Oliver Wilson (employee) load the page, run the `DELETE FROM session …` SQL for Oliver, then select **Refresh** and look at Network. | `GET /api/staff/hikes/active` returns **401** without data; the page goes to **Log in**; the list, the names and the routes are no longer shown; after logging in again the page is back at **Active hikes**. | ✅     |                   |

## Manual checklist — phone layout (390 × 844)

| ID       | Manual check                                                                           | Expected                                                                                                                                                                | Result | Observed behavior |
| -------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| MH21-M35 | As the employee open **Active hikes** at 390 × 844 (list with the three cards). | One column; each card has the expected return on the left, the hiker, the destination with the route under it, the departure and the planned route as wide as the card. | ✅     |                   |
| MH21-M36 | Open the passage points of B and scroll to the last one.                               | The two points are readable in order; the start and the destination stay visible; **Hide 2 passage points** closes them.                                          | ✅     |                   |
| MH21-M37 | Look at the top of the list on the phone.                                              | Record whether the count "*N* hikers on a hike" is shown (the phone mockup omits it); **Refresh** and "Updated *22:17*" are visible.                          | ✅     | it is shown       |
| MH21-M38 | On the phone select **Refresh**, and block the request and select it again.      | The list refreshes; with the block the red note is above the list and the cards stay.                                                                                   | ✅     |                   |

## Not covered

- **The exact instant of the departure and of the expected return:** the manual test works to the minute (21:30 is a five-minute time, and the server clock cannot be moved by hand), so "at 21:30 − 1 ms" and "at 21:30" of E2E Scenarios 3 and 4 are not checked here; they are covered by the backend tests.
- **Several hikers at the same time, custom start points and hikes without passage points:** the seed has one hiker and the session uses only the three popular hikes of the form; the count of distinct hikers across different hikers and the order between different hikers are not checked.
- **Automatic refresh failures and several automatic cycles:** only the first automatic refresh was observed (M12); a failure of an automatic refresh was not simulated.
- **Completion, cancellation, late alerts, emergency details and the staff editing of a hike (MH-22, MH-24, MH-25, MH-26, MH-27, MH-30):** other stories.

- **Count definition:** whether "*N* hikers on a hike" counts distinct hikers (one hiker with three started hikes counts once, as the page does now; M17) or active registrations. The E2E definition leaves this open.

## Observations

| ID   | Observation                                 |
| ---- | ------------------------------------------- |
| O-01 | After **Refresh**, the expanded passage-point list on B closes. The mockup does not specify whether it should remain open (M27). |
| O-02 | The hiker count is shown on the phone, while the phone mockup omits it (M37). |

## Sources

- [MH-21 — View active hikes](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-21.md)
- [MH-21 E2E scenarios](../e2e-definitions/MH-21-view-active-hikes-e2e-scenarios.md)
- [Active hikes mockup](../mockups/active-hikes/README.md)
- [OpenAPI contract](../openapi.json)
- [MH-20 Register a hike manual test report](register-a-hike-manual-test-report.md)
