# MH-282 - Register party members frontend manual test report

## Scope and result

This report documents a **manual browser test session** of **MH-23 - Register party members** in the QUOTA Mountain Hut application. The tester verified the new **Review hike** step of the registration (**Check your hike**), the party size selector, the member detail form and its validation, the draft rules (Back, unfinished member form, failed request), the registered hike on **My hikes**, the confirmation email, editing the party of a planned hike, a hike that starts while its party is being edited, the staff page **Active hikes**, a large party and the phone layout. A second, **exploratory** part tried to break the feature as a careless or clever user would: HTML in a name, very long names, double clicks, out of range sizes, a save with no change, the registering hiker added again as a member, closing a filled form, and direct API requests.

No E2E definition exists yet for MH-23, so the checks follow the [Register party members mockup](../mockups/party-members/README.md), the server rules of the party update (`server/src/dto/hikes.js`, `server/src/usecases/updateHikeParty.js`), the product owner's clarifications (PO issues 58, 70, 71 and 73) and the actual observable frontend behaviour.

**Result: 49 manual checks performed, 45 Pass, 4 Fail.** Every check of the flow described in the mockup passed. The four failures come from the exploratory part: a party size above 100 is cut to 100 without a message (MH23-M45), **Save changes** with nothing changed still says the party was updated (MH23-M46), the registering hiker can be added again as a member and is then counted twice (MH23-M47), and closing a filled registration form loses everything without asking (MH23-M48).

| Run details | Value |
| --- | --- |
| Date | 15 December 2026 |
| Tester | Roussi Hatim |
| Task | [MH-282 - MH-23 frontend manual testing](https://polito-se2-26-16.youtrack.cloud/issue/MH-282) |
| Branch / commit | `dev` / `3769e3c` |
| Environment | Local QUOTA deployment using Docker Compose, built from the source (`docker compose up --build`), in its own project so that the test data stays apart |
| Application | `http://localhost:3002` (frontend and API) |
| Email capture | Mailpit, `http://localhost:8026` |
| Browser | Chromium (Claude desktop app browser) |
| Time zone | Browser and hut in `Europe/Rome` |
| Responsive viewport | **390 × 844** |
| Database | New local PostgreSQL database of the Docker Compose application, seeded with `npm run db:seed` on the test day |
| Test accounts | Seeded employee: James Taylor (`james.taylor@quota.example`); four test hikers created in the database for the session (`p23-anna`, `p23-ben`, `p23-carl` and `p23-dina`, all `@example.com`, with the demo password) |

## Summary

### What worked

| Area | What was verified | Checks |
| --- | --- | --- |
| Server rules | Too many members, another hiker's hike, a started or finished hike, blank names, a bad phone and bad sizes are all refused | M01 - M06 |
| Review step | **Review hike** opens **Check your hike** with **Not specified**, the party contact and the counter | M07 - M09 |
| Member form | Required names, bad phone, missing phone, edit and remove | M10 - M15 |
| Size rules | The total never drops below the identified people; switching between **Not specified** and **Specify number** keeps the members | M16 - M20 |
| Draft and errors | An unfinished member form blocks the flow; **Back** keeps the draft; a failed request keeps everything | M21 - M24 |
| Registration | The success note, the card, the party disclosure and the email | M25 - M28 |
| Hike cards | Every label of the mockup table; no **Edit** on hikes in progress or finished | M29 - M32 |
| Editing | **Cancel** discards, the form is prefilled, **Save changes** saves and refreshes the card | M33 - M36 |
| Started while editing | The save is refused, the party becomes read-only with **Close** only, and the list refreshes | M37, M38 |
| Active hikes | The people count in the header, the read-only party, no staff edit | M39, M40 |
| Large party and phone | The member list scrolls, long names wrap, one request per double click, the phone sheet scrolls | M41 - M44 |
| HTML in a name | Shown as plain text, no script | M49 |

### Findings

Confirmed by the tester:

| Finding | Check | Observation | GitHub issue |
| --- | --- | --- | --- |
| A party size above 100 is cut to 100 without any message | MH23-M45 ❌ | O-01 | Issue 294 |
| **Save changes** with nothing changed still sends the update and shows "Party details ... have been updated." | MH23-M46 ❌ | O-02 | Issue 295 |
| The registering hiker can be added again as a party member, so the same person is counted twice | MH23-M47 ❌ | O-03 | Issue 296 |
| **Close** (or **Esc**) on a filled **Register a hike** form closes it at once and loses the draft, with no confirmation | MH23-M48 ❌ | O-04 | Issue 297 |

## Method and test data

The tester used the real running frontend and backend. The party requests (`POST /api/hikes` and `PUT /api/hikes/{hikeId}/party`) and their answers were read from the browser's network traffic, and the `hike.party_size` column and the `hike_party_member` table were compared with the page after each action. Mailpit was read after each registration.

A hike that has already started cannot be registered from the UI (MH-20 refuses a departure in the past), so the hikes in progress, finished or with a given party were **inserted in the database**, with times on the 5-minute grid. The direct API requests were sent with `curl`, using each hiker's own session cookie.

Some states needed a special setup:

- **Failed request** (MH23-M24): the registration request was answered in the page with a `500`.
- **Hike started while editing** (MH23-M37, M38): the **Edit** dialog was opened while the hike was planned, then its departure was moved to the past in the database before pressing **Save changes**.

The main hikes:

| Hiker | Hike | State and party | Use in this session |
| --- | --- | --- | --- |
| Anna | Lago Chiaretto, Sun 20 Dec 08:00 - 15:00 | Registered through the UI, 3 people, 1 member | Review step, member form, registration, email (M07 - M28) |
| Ben | Lago Chiaretto, Thu 17 Dec | Planned, 4 people, 2 members | Cards, editing (M29, M33 - M36) |
| Ben | Pian del Re, Fri 18 Dec | Planned, then 31 people with 21 members, two of them with 100 character names | Large party, started while editing (M37, M38, M41 - M43) |
| Ben | Colle Bettone, Sat 19 Dec | Planned, 1 person | Solo card, save with no change, self as member (M29, M46, M47) |
| Ben | Soon peak | In progress, not specified | Refused update, no **Edit** (M03, M31) |
| Carl | Monte Meidassa | In progress, 3 of 3 | Cards, Active hikes (M30, M39) |
| Carl | Rifugio Sella | Planned, total not specified, 2 members | Lower bound label (M30) |
| Dina | Punta Udine / Viso Mozzo | Completed, 2 people / cancelled, 5 people | Refused update, no **Edit** (M04, M32) |

## Manual checklist - server rules

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M01 | Send `PUT /api/hikes/{id}/party` with more members than the total minus the contact. | **400**; nothing saved. | ✅ | 400 "partySize must be at least 3...". |
| MH23-M02 | Send the update for another hiker's hike. | **404**; nothing saved. | ✅ | |
| MH23-M03 | Send the update for a hike in progress. | Refused; nothing saved. | ✅ | 422 `HIKE_STARTED`. |
| MH23-M04 | Send the update for a cancelled hike. | Refused; nothing saved. | ✅ | 409 `HIKE_ALREADY_FINISHED`. |
| MH23-M05 | Send a member with a blank name, and one with the phone `abc`. | **400**. | ✅ | |
| MH23-M06 | Send the sizes `0`, `101`, `1.5` and `"3"`. | **400** for each. | ✅ | The server limit is 100 people and 99 members (`server/src/dto/hikes.js`). |

## Manual checklist - review step

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M07 | As Anna, fill **Register a hike** and press **Review hike**. | **Check your hike** opens with the hike summary on the left and the party on the right; the size is **Not specified**. | ✅ | |
| MH23-M08 | Look at the party contact. | Anna first, read-only, with her phone and **Party contact**; counter "1 identified". | ✅ | |
| MH23-M09 | Choose **Specify number**. | The total starts at 1 and the minus button is disabled. | ✅ | |

## Manual checklist - member form

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M10 | Open **+ Specify member details** and press **Specify details** with empty names. | "Enter the first name." and "Enter the last name."; no row added. | ✅ | |
| MH23-M11 | Enter only spaces as names. | Refused as empty. | ✅ | |
| MH23-M12 | Enter the phone `call me`. | "Enter a valid phone number." | ✅ | |
| MH23-M13 | Add a member with no phone. | The row shows "Phone not provided", not an error. | ✅ | |
| MH23-M14 | Edit a member with **Edit details**, change it and press **Update details**. | The row is updated; the counter does not change. | ✅ | |
| MH23-M15 | Remove a member with **Remove details**. | The row disappears; the declared total stays the same. | ✅ | |

## Manual checklist - size rules

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M16 | With a known total, identify everyone. | "Details provided for everyone."; **+ Specify member details** disabled. | ✅ | |
| MH23-M17 | Try to lower the total below the identified people. | The minus button is disabled at the identified count. | ✅ | |
| MH23-M18 | Remove a member from a full party. | The total is kept and a place becomes free. | ✅ | |
| MH23-M19 | Switch to **Not specified** with members entered. | The rows are kept; the counter shows "2 identified". | ✅ | |
| MH23-M20 | Switch back to **Specify number**. | The total starts at the identified count. | ✅ | |

## Manual checklist - draft and errors

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M21 | Leave the member form half filled and press **Register hike**. | Blocked with a message. | ✅ | "Finish or discard the member details you are entering before continuing." |
| MH23-M22 | The same with **Back**. | Blocked with the same message. | ✅ | |
| MH23-M23 | Press **Back**, then **Review hike** again. | The first form keeps its values and the party draft is kept. | ✅ | |
| MH23-M24 | The registration request fails (`500`). | "Something went wrong on our side. Try again in a minute. Nothing has been saved."; the review stays open with everything entered. | ✅ | |

## Manual checklist - registration

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M25 | Register Anna's hike with 3 people and 1 member. | The success note "Your hike to Lago Chiaretto is registered..." and the hike in **Planned**. | ✅ | |
| MH23-M26 | Look at the new card. | "3 people" under the heading and the counter "2 of 3". | ✅ | |
| MH23-M27 | Open **Show party members**. | The contact, the member, and one summary line for the member without details (no placeholder rows). | ✅ | |
| MH23-M28 | Open the confirmation email in Mailpit. | "Party size: 3 people" under the name; no member names or phones. | ✅ | |

## Manual checklist - hike cards

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M29 | Ben's planned cards. | "At least 1 person / 1 identified", "4 people / 3 of 4" and "1 person / 1 of 1", as in the mockup table. | ✅ | |
| MH23-M30 | Carl's cards (unknown total with 2 members; 3 of 3 in progress). | "At least 3 people / 3 identified" with "Total party size not specified."; "3 people / 3 of 3". | ✅ | |
| MH23-M31 | A hike in progress. | No **Edit**; **End hike** kept. | ✅ | |
| MH23-M32 | Dina's completed and cancelled hikes. | No **Edit**; the party is shown read-only. | ✅ | |

## Manual checklist - editing a planned hike

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M33 | Press **Edit** on Ben's Lago Chiaretto. | The same **Check your hike** dialog, prefilled; route and times read-only; **Cancel** and **Save changes**. | ✅ | |
| MH23-M34 | Change the party, then press **Cancel** and open **Edit** again. | The change is discarded. | ✅ | |
| MH23-M35 | Edit a member's phone with **Update details**, then **Save changes**. | The blue note "Party details for your hike to Lago Chiaretto have been updated." | ✅ | |
| MH23-M36 | Look at the card after saving. | The card shows the new party without a reload. | ✅ | |

## Manual checklist - hike started while editing

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M37 | Open **Edit** on a planned hike, change it, let the hike start, then press **Save changes**. | "This hike has already started. Party details can no longer be updated." and "Your changes were not saved."; the last saved party read-only, with only **Close**. | ✅ | |
| MH23-M38 | Press **Close**. | The list is refreshed and the hike is in **In progress**; the saved party is unchanged. | ✅ | |

## Manual checklist - Active hikes

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M39 | As the employee, open **Active hikes**. | The header counts hikes and people, with "at least" when a total is unknown. | ✅ | "7 hikes · at least 9 people". |
| MH23-M40 | Open a party on that page. | The same read-only disclosure; the contact without "(You)"; no edit action. | ✅ | |

## Manual checklist - large party and phone

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M41 | Edit a party of 31 people with 21 members on desktop. | The member list scrolls in its own area; the contact, form and footer stay reachable. | ✅ | |
| MH23-M42 | Members with 100 character first and last names. | The names wrap; no horizontal scroll. | ✅ | |
| MH23-M43 | Double click **Save changes**. | One update request. | ✅ | One `PUT`. |
| MH23-M44 | On a 390 × 844 screen, open **Edit**. | One scrolling sheet: the review above the party; **Save changes** reachable; no horizontal scroll. | ✅ | |

## Exploratory checklist - trying to break it

| ID | Manual check | Expected | Result | Observed behaviour |
| --- | --- | --- | --- | --- |
| MH23-M45 | In **Specify number**, type `150` in the size and leave the field. | Either 150 is accepted (the mockup says "No arbitrary maximum"), or the hiker is told about the limit. | ❌ | The value silently becomes 100, with no message (see O-01). |
| MH23-M46 | Open **Edit** on Colle Bettone, change nothing and press **Save changes**. | Nothing to save: no request and no "updated" note, or the button stays disabled. | ❌ | A `PUT` is sent and the blue note says "Party details for your hike to Colle Bettone have been updated." (see O-02). |
| MH23-M47 | As Ben, add a member with Ben's own name. | The contact is already counted; the app warns or refuses. | ❌ | Accepted: Ben is listed as contact and as member and is counted twice (see O-03). |
| MH23-M48 | Fill **Register a hike** (destination, day, times, route), then press **Close** or **Esc**. | A confirmation before the draft is lost. | ❌ | The dialog closes at once and the next opening starts empty (see O-04). |
| MH23-M49 | A member name made of HTML (`<b>Bold</b><img src=x onerror=alert(1)>`). | Shown as plain text everywhere. | ✅ | No element created, no alert. |

## Not covered

- **The exact boundary at the departure instant:** the server uses its real clock. It is covered by the backend tests.
- **Two sessions editing the same party at once:** only the "started while editing" conflict was tested.
- **The pending state** (**Registering…**, **Saving…**) was not held long enough to be checked on purpose.
- **Keyboard and screen reader use** of the party editor.

## Observations

| ID | Observation |
| --- | --- |
| O-01 | The size field caps the value at 100 (the server limit, `MAX_PARTY_SIZE` in `server/src/dto/hikes.js`) without telling the hiker. The mockup says no arbitrary maximum is introduced, and that a technical limit must not be presented as a product owner rule; if the limit stays, the hiker should see a message such as "At most 100 people." (MH23-M45). |
| O-02 | **Save changes** is always enabled and always shows the blue "updated" note, even when nothing changed. The note should appear only after a real change, or the button should stay disabled until something changes (MH23-M46). |
| O-03 | Nothing stops the registering hiker from being added again as a member. The mockup says not to count the same person twice within a party, but the people count (also on **Active hikes**) then includes the hiker twice (MH23-M47). |
| O-04 | **Close** and **Esc** on **Register a hike** call the same close action (`client/src/components/RegisterHikeDialog/RegisterHikeDialog.jsx:36` and `:41`), and the dialog starts empty at each opening (`client/src/pages/MyHikesPage/MyHikesPage.jsx:32`). A hiker who closes by mistake loses everything typed. A confirmation such as "Discard this hike?" is needed when the form has values (MH23-M48). |

## Sources

- [MH-23 - Register party members](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-23.md)
- [Register party members mockup](../mockups/party-members/README.md)
- Product owner's clarifications, PO issues 58, 70, 71 and 73
