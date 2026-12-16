# MH-23 - Register party members

> As a hiker, I want to provide the number and details of the people in my party
> so that the hut knows who is taking part in the hike.
>
> Clarifications: "As per MH-20 it is possible to provide no info about the party
> size." "It should be possible to provide partial details, i.e. not all
> members." "The information for the known party members include name, surname
> and an optional phone number." "The information can be provided and possibly
> updated until the time of hike start."

These Given/When/Then scenarios define end-to-end coverage for the party of a
hike: the new review step **Check your hike** of the registration, where the
hiker gives the party size and the details of the companions they know, the
update of the party of a planned hike before its departure, and the read-only
party on **My hikes** and on the staff page **Active hikes**. They are written
so that they can be translated directly into Playwright tests.

PO clarification #58 says that the registering hiker counts in the party size
and that the details of none, some or all of the other members can be given.
PO clarification #70 says that each identified member has a first name, a last
name and an optional phone. PO clarification #71 says that the party can be
changed only before the hike starts (#53: a hike starts at its planned
departure), while route and timing changes belong to MH-27. The review step,
the *Not specified* / *Specify number* choice, the capacity rules of the editor,
the *At least N people* lower bound, the disclosure on the cards, the header of
**Active hikes**, the *Party size* row of the email and the absence of an email
for a party update are team decisions of the
[mockup](../mockups/party-members/README.md).

The backend unit and integration tests (PR #268 and the open PR #277) already
cover the DTO validation and its limits, the capacity rule, ownership, the
departure check, rollback, concurrent updates and the content of the email.
These scenarios therefore test only what a browser adds: the two-step
registration, the party editor and its draft, the cards, the dialogs and their
error states, and the effects on the staff page and on the mailbox. Registering
a hike, its route and time validation and its overlap rule are covered by MH-20;
the staff list of active hikes by MH-21; finishing a hike by MH-22. They are
used here only to create fixtures or to check what the party changes elsewhere.
Route and timing updates (MH-27), emergency details (MH-25) and the overdue
alerts (MH-24, MH-26) have their own scope.

> **Implementation note:** the QA baseline contains the MH-23 backend
> (`partySize` and `partyMembers` on `POST /api/hikes`, `GET /api/hikes` and
> `GET /api/staff/hikes/active`, `hiker.phone` on the active hikes,
> `PUT /api/hikes/{hikeId}/party`, migration `010_hike_party.sql` and the
> *Party size* row of the email). The frontend (PR #279) was merged into `dev`
> only and was inspected there: `RegisterHikeDialog`, `HikeReviewDialog`,
> `PartyEditor`, `HikeParty`, `HikeCard`, `ActiveHikeCard`, `useRegisterHike`,
> `useHikePartyDraft`, `useMyHikes`, `lib/hikeParty.js` and
> `lib/activeHikes.js`. The labels below are the ones of the `dev` code and of
> the mockup. Review the integrated page once the batch reaches `qa`, before
> writing the Playwright tests. The points where code and mockup differ are
> listed in **Points to confirm**.

## Frontend contract for E2E testability

The implementation may use any component structure, but it must expose the
following observable behaviour to users and Playwright tests.

### Where and who

1. The hiker uses **My hikes** (route `/hikes`), as in MH-20 and MH-22. The
   employee and the warden see the party on **Active hikes** (route
   `/hikes/active`), as in MH-21. A `401` sends the user to the login, which
   returns to the page.
2. Only the hiker who registered a hike can give or change its party. The staff
   only read it.

### Registration in two steps

1. **Register a hike** keeps the three sections of MH-20. Its subtitle is `Tell
   the hut where you are going and when you plan to be back. You can review your
   hike before registering.` Its buttons are **Close** and **Review hike**. There
   is no **Register hike** button on this form any more.
2. **Review hike** checks the MH-20 fields as before. When something is missing
   or wrong the form stays open with the MH-20 field errors and the footer reads
   `Nothing has been saved.`. Otherwise the dialog **Check your hike** opens.
3. **Check your hike** has two parts:
   - **Review hike** (read-only): **Party size**, then **Departure**, **Expected
     return** and **Destination**, then **Hike route** with **Route
     description** and the list **Planned route** (the hut, the passage points
     in order, the destination and `Return to Rifugio Alpe Lunga`).
   - **Party members**, marked **Optional**, with the note `Specify the details
     you know about your companions.`
4. Its footer reads `Nothing is saved yet.` and has **Back** and **Register
   hike**. **Back** (or Esc) returns to the form with every value kept, and the
   party draft is kept too: **Review hike** shows it again. **Close** on the
   form discards everything, as in MH-20.
5. **Register hike** sends one `POST /api/hikes` with the hike and the party.
   While it is pending the button reads **Registering…**, **Back** and every
   control of the review are disabled and the dialog cannot be closed. On
   success the dialog closes and the MH-20 note `Your hike to <destination> is
   registered. We emailed the confirmation to <email>.` is shown.
6. A refused or failed registration keeps **Check your hike** open with the
   hike and the party draft, a red note (role *alert*) and the footer `Nothing
   has been saved.`:
   - server error or network failure: `Something went wrong on our side. Try
     again in a minute. Nothing has been saved.`
   - `409 HIKE_OVERLAP`: the MH-20 text `These times overlap your hike to
     <destination> (<range>). Choose other times. Nothing has been saved.`
   - `400 DEPARTURE_IN_PAST`, or a departure that became past while the review
     was open: `The departure cannot be in the past. Go back to change the
     departure. Nothing has been saved.` (from the server) or `The departure
     cannot be in the past. Go back to update your hike.` (seen by the client).

### Party size

1. **Party size** is a group of two toggle buttons, **Not specified** and
   **Specify number** (the selected one has `aria-pressed="true"`). A new
   registration starts on **Not specified**.
2. With **Not specified** the party editor also shows `Total party size not
   specified.`; member details can still be given.
3. **Specify number** shows a stepper (a spin button named **Party size**, with
   **One fewer** and **One more**) and the note `You are already included in the
   total.`. It starts at K, the people already identified (the hiker and the
   companions in the draft), so at 1 when no companion is given.
4. The stepper cannot go below K: **One fewer** is disabled at K, and a smaller
   typed number is marked invalid and is put back when the field is left. A
   known total is therefore never smaller than the identified people, and no
   detail is ever deleted by changing the total.
5. The stepper cannot go above 100: **One more** is disabled at 100. A larger
   typed number is marked invalid and shows `At most 100 people.` under the
   stepper; leaving the field puts back 100 and the message stays until the
   total is changed again, so the total is never capped without a word.
6. Switching back to **Not specified** keeps every confirmed companion.
   Switching again to **Specify number** starts at K.

### Party members editor

1. The contact row comes first: the hiker's name followed by `(You)`, the
   account phone or `Phone not provided`, and the label `Party contact`. It has
   no Edit or Remove button.
2. The confirmed companions follow, in the order given, in the list
   **Additional party members**. Each row shows the name and the phone or `Phone
   not provided`, and has **Edit** (named `Edit details for <first> <last>`)
   and a remove button (named `Remove details for <first> <last>`). With no
   companion the text `No additional party member details provided.` is shown
   instead.
3. **+ Specify member details** opens the inline form **Specify member
   details** with **First name** and **Last name** (required) and **Phone
   (optional)**, and the buttons **Specify details** and **Discard details**.
   Enter in a field confirms like **Specify details**.
4. **Specify details** validates the form and adds the companion at the end of
   the list. If there is still room the form stays open and empty for the next
   companion, otherwise it closes. It never changes the total.
5. **Edit** loads the companion into the same form, titled **Edit member
   details**, with **Update details** and **Cancel editing**. **Update details**
   replaces the companion in its position.
6. The remove button deletes the companion from the draft without changing the
   total.
7. Validation under the fields: `Enter the first name.`, `Enter the last name.`
   (also for blanks only) and `Enter a valid phone number.` (a phone is a `+`
   followed by digits and spaces, as in MH-07). An empty phone is not an error.
   Names and phone are saved without the spaces around them. A companion with
   the hiker's own first and last name (case and spaces aside) is refused with
   `You are already in the party as its contact. Specify the details of a
   companion.` under **First name**: the contact is already counted.
8. The counter (role *status*) reads `K identified` with an unknown total, `K of
   N members` with a known one (`1 of 1 member` for a solo hike).
9. With a known total that is fully identified **+ Specify member details** is
   disabled; when at least one companion is listed, `Details provided for
   everyone.` is shown too (a solo hike shows only the disabled button).
10. An open form with changed fields is never lost silently. **Register hike**,
    **Save changes**, **Back**, a switch between **Not specified** and **Specify
    number**, **Edit** of another row and the remove button are refused while it
    is open, with the red note `Finish or discard the member details you are
    entering before continuing.` A form that is open but untouched, such as the
    one left open after an addition, does not block anything.
11. Nothing is sent to the server by the actions of the editor: only **Register
    hike** and **Save changes** send the party.

### The party on the hike cards

1. Under the heading of each card of **My hikes**, and under the hiker's name on
   each card of **Active hikes**, the party size reads `1 person`, `N people` or,
   with an unknown total, `At least K people` (`At least 1 person`).
2. Below the planned route, a disclosure button **Show party members** / **Hide
   party members** (with `aria-expanded`) carries the counter `K identified` or
   `K of N`. It is collapsed when the page loads and is independent of the
   passage-point disclosure and of the other cards.
3. Expanded, it shows the contact row (with `(You)` on **My hikes**, without it
   on **Active hikes**), the companions in order, and one note:

| Case | Size label | Counter | Note when expanded |
|---|---|---|---|
| Not specified, no companions | At least 1 person | 1 identified | Total party size not specified. |
| Not specified, two companions | At least 3 people | 3 identified | Total party size not specified. |
| Solo | 1 person | 1 of 1 | none |
| Four, no companions | 4 people | 1 of 4 | 3 additional members — details not provided. |
| Four, two companions | 4 people | 3 of 4 | 1 additional member — details not provided. |
| Four, three companions | 4 people | 4 of 4 | none |

   No placeholder row is drawn for unidentified members, and an unknown total
   never shows a number of missing members. The disclosure has no Edit or Remove
   button.

### Editing the party of a planned hike

1. A **Planned** card has, in its footer, `Not leaving? Cancel the hike.` and the
   buttons **Edit** and **Cancel hike** (MH-22). **Edit** is shown only while
   the browser's hut time is before the planned departure. Cards **In
   progress**, **Completed** and **Cancelled** have no **Edit**.
2. When the departure of a planned card passes while the page is open, **Edit**
   disappears without a reload and the list is loaded again.
3. **Edit** opens **Check your hike** with the subtitle `Update the party
   information before your hike starts. Route and timing are read-only.`, the
   hike read-only (the destination row is named **Hike destination**) and the
   saved party in the editor. Its footer has `Nothing is saved yet.`, **Cancel**
   and **Save changes**.
4. **Save changes** is disabled while the draft is the same as the saved party
   and no member details are being entered, so an unchanged party sends no
   request and shows no note. A change that is undone disables it again.
5. **Cancel** (or Esc) discards the draft, also with an open form. **Save
   changes** sends one `PUT /api/hikes/{hikeId}/party` with the whole party.
   While it is pending the button reads **Saving…** and the controls are
   disabled.
6. After a success the dialog closes, the blue note (role *status*) `Party
   details for your hike to <destination> have been updated.` is shown above the
   list and the party disclosure of that card is expanded with the saved party.
7. Errors:
   - Server error or network failure: the dialog stays open with the draft, the
     red note `Something went wrong on our side. Try again in a minute. Nothing
     has been saved.` and the footer `Nothing has been saved.`.
   - `422 HIKE_STARTED`: the red note `This hike has already started. Party
     details can no longer be updated.` and the subtitle `Your saved party
     information is now read-only. Your changes were not saved.` The dialog
     shows the party saved on the server, read-only: **Party size** as text, the
     note `Saved party details`, no toggle, stepper, form, Edit, remove or
     **+ Specify member details**, and only **Close**. The list is loaded again.
   - `409 HIKE_ALREADY_FINISHED`: the same read-only state with the note `This
     hike has already been finished. Party details can no longer be updated.`
   - `404`: the red note `This hike is no longer available. Your changes were not
     saved.`, no hike and no party, only **Close**. The list is loaded again.
   - `401`: the hiker is taken to the login.

### Active hikes

1. The subtitle is `Hikes in progress, by expected return time.` The count next
   to it reads `N hikes · M people`, where N is the number of active hikes and M
   adds the known totals. When at least one active hike has an unknown total it
   reads `N hikes · at least M people`, where that hike adds its identified
   people (K). Examples: `1 hike · 1 person`, `3 hikes · 9 people`, `4 hikes · at
   least 10 people`. Nothing is counted across hikes: a hiker with two active
   hikes counts twice. No count is shown when the list is empty.
2. The contact on a staff card is the registering hiker, with the account phone
   or `Phone not provided`. The staff cards have no button to change the party.
3. **Good to know** has the line `Party size and member details may not be
   provided for every hike.`

### Email and layout

1. The email *Your hike is registered: <destination>* (MH-20) has the row
   **Party size** right below **Name**, in the HTML and in the text, with `1
   person`, `N people` or `Not specified`. An unknown total is `Not specified`
   also when companions are known. The email has no companion name or phone and
   no `identified` counter. A party update sends no email.
2. On a desktop (992 px and more) **Check your hike** has two columns, the
   review on the left and the party on the right, and the list of companions
   scrolls by itself after about four rows while the contact, the form and the
   footer stay reachable. Below 992 px it is one scrollable sheet, with **Review
   hike** above **Party members**, the name fields one under the other and no
   scrolling list of its own.

## Shared constraints

1. `POST /api/hikes` takes `partySize` (an integer from 1, or `null` / not sent
   for not specified) and `partyMembers` (an array, maybe empty, of `{ firstName,
   lastName, phone }`). `GET /api/hikes` and `GET /api/staff/hikes/active` return
   them with every hike, `partySize: null` for an unknown total and `phone: null`
   for a phone not given. The active hikes also carry `hiker.phone`.
2. `PUT /api/hikes/{hikeId}/party` takes both fields and replaces the saved
   party as a whole, in the order sent. It answers `200` with the hike. It
   refuses, saving nothing, `422 HIKE_STARTED` at or after the planned departure
   by the server clock, `409 HIKE_ALREADY_FINISHED` for a completed or cancelled
   hike (both with the saved hike in `details.hike`) and `404` for a hike that
   does not exist or is another hiker's.
3. A known `partySize` is never smaller than 1 + the number of companions
   (`400`). An unknown total stays `null` in the database: it is never replaced
   by the identified count. The input limits (100 people, 100 characters for a
   name, 30 for a phone) are technical, not rules of the hut, and are covered by
   the backend tests; the 100-people limit is also said in the form (Scenario 5).
4. A refused or failed registration saves no hike, no member and sends no email.
   A refused or failed update leaves the saved party as it was.
5. The registering hiker is not stored among the members: the contact is read
   from the account. No account is created for a companion. A member with the
   hiker's own first and last name (case and spaces aside) is refused with `400`
   by `POST /api/hikes` and `PUT /api/hikes/{hikeId}/party`, saving nothing.
6. Times and the departure check use the hut time zone (`HUT_TIME_ZONE`,
   default `Europe/Rome`) and the server clock.

## Scenario 1: A hike registered without party information

Run desktop and a phone variant (390 × 844 CSS pixels) independently.

**Given**

1. A hiker whose account has a phone is logged in on **My hikes**, and the
   mailbox is recorded.

**When**

1. The hiker fills the MH-20 form with a future hike and a unique destination
   and selects **Review hike**.
2. In **Check your hike** the hiker changes nothing and selects **Register
   hike**.

**Then**

1. Before the registration the review shows the hike as entered, **Not
   specified** pressed, no stepper, the contact row with `(You)`, the account
   phone and `Party contact`, `No additional party member details provided.` and
   the counter `1 identified`.
2. One `POST /api/hikes` is sent with `partySize: null` and `partyMembers: []`,
   and answers `201` with the same values.
3. The dialog closes and the MH-20 note is shown. The card reads `At least 1
   person` and **Show party members** `1 identified`, collapsed. Expanded, it
   shows only the contact and `Total party size not specified.`
4. After a reload the card is the same. The database has `party_size` null and
   no `hike_party_member` row for the hike.
5. One email is received with the row `Party size: Not specified` right below
   `Name`.

## Scenario 2: A solo hike

**Given**

1. A hiker is logged in on **My hikes** and the mailbox is recorded.

**When**

1. The hiker fills the form, selects **Review hike** and then **Specify
   number**.
2. The hiker selects **Register hike** without changing the stepper.

**Then**

1. The stepper shows 1 with **One fewer** disabled, the note `You are already
   included in the total.` is shown, **+ Specify member details** is disabled and
   the counter reads `1 of 1 member`.
2. The request has `partySize: 1` and `partyMembers: []`.
3. The card reads `1 person` and `1 of 1`. Expanded, it shows only the contact,
   with no note about missing members.
4. The email has `Party size: 1 person`.

## Scenario 3: A known total with partial details

Run desktop and a phone variant (390 × 844 CSS pixels) independently.

**Given**

1. A hiker is logged in on **My hikes** and the mailbox is recorded.

**When**

1. The hiker fills the form, selects **Review hike**, **Specify number** and
   **One more** three times (4 people).
2. The hiker selects **+ Specify member details**, enters `Sara` `Verdi` with the
   phone `+39 333 123 4567` and selects **Specify details**.
3. In the form that stays open the hiker enters `  Marco ` `Neri` without a phone
   and presses Enter.
4. The hiker selects **Discard details** on the empty form that is left open and
   then **Register hike**.

**Then**

1. After step 2 the form is open again and empty, the list shows Sara Verdi with
   her phone and the counter reads `2 of 4 members`. After step 3 it reads `3 of
   4 members`, Marco Neri shows `Phone not provided`, and the minimum of the
   stepper is now 3 (`aria-valuemin`).
2. The request has `partySize: 4` and the two members in that order, Marco's
   name trimmed and his phone `null`.
3. The card reads `4 people` and `3 of 4`. Expanded: the contact, Sara Verdi
   with her phone, Marco Neri with `Phone not provided` and `1 additional member
   — details not provided.`
4. After a reload the card is the same. The database has `party_size` 4 and two
   member rows in positions 1 and 2.
5. The email has `Party size: 4 people` and contains neither `Sara`, `Verdi`,
   `Marco`, `Neri` nor the companion's phone.

## Scenario 4: Known companions with an unknown total

**Given**

1. A hiker is logged in on **My hikes** and the mailbox is recorded.

**When**

1. The hiker reaches the review, keeps **Not specified** and specifies two
   companions.
2. The hiker selects **Register hike**.

**Then**

1. During the review the editor shows `Total party size not specified.` and the
   counter `3 identified`. After the second companion the member form opens
   again, empty, for a third one: an unknown total sets no limit.
2. The request has `partySize: null` and the two members.
3. The card reads `At least 3 people` and `3 identified`. Expanded: the contact,
   the two companions and `Total party size not specified.`, with no number of
   missing members.
4. The database keeps `party_size` null.
5. The email has `Party size: Not specified` and no companion name.

## Scenario 5: The total and the details stay consistent in the draft

**Given**

1. A hiker is logged in and has reached **Check your hike** for a new hike.

**When**

1. The hiker selects **Specify number**, sets 3 and specifies two companions,
   A and B.
2. The hiker tries **One fewer**, then types `2` in the stepper and leaves the
   field.
3. The hiker types `150` in the stepper and leaves the field, selects **One
   fewer**, then types `3` and leaves the field.
4. The hiker selects **One more**, then **One fewer**.
5. The hiker removes A.
6. The hiker selects **Not specified**, specifies a third companion C, then
   selects **Specify number** again.
7. The hiker selects **Register hike**.

**Then**

1. After step 1 the counter reads `3 of 3 members`, **+ Specify member details**
   is disabled, `Details provided for everyone.` is shown and the form is
   closed.
2. In step 2 **One fewer** is disabled; the typed `2` is marked invalid and the
   field shows 3 again after it is left. No companion is removed.
3. In step 3 the typed `150` is marked invalid with `At most 100 people.`; after
   leaving the field it shows 100, no longer invalid, the message is still shown
   and **One more** is disabled. At 99 the message is gone. The total is then 3
   again with A and B.
4. In step 4 **+ Specify member details** is enabled at 4 and disabled again at
   3.
5. After step 5 only B is listed, the total is still 3 and the counter reads `2
   of 3 members`; **+ Specify member details** is enabled.
6. In step 6 B is kept when the total becomes unknown, C is added, and
   **Specify number** starts at 3 (the contact, B and C).
7. The request has `partySize: 3` and the members B and C in that order.

## Scenario 6: Member details can be edited in place

**Given**

1. A hiker has reached **Check your hike** with an unknown total and three
   companions A, B and C (C without a phone).

**When**

1. The hiker selects **Edit** on B, changes the last name and adds a phone, and
   selects **Update details**.
2. The hiker selects **Edit** on C, changes the first name and selects **Cancel
   editing**.
3. The hiker selects **Register hike**.

**Then**

1. **Edit** opens **Edit member details** with B's values. After **Update
   details** B shows the new values in its original position, between A and C,
   the counter is still `4 identified` and the form is closed.
2. **Cancel editing** leaves C as it was.
3. The request has A, the edited B and C, in this order.

## Scenario 7: Member details are validated before they are added

Run desktop and a phone variant (390 × 844 CSS pixels) independently.

**Given**

1. A hiker has reached **Check your hike** for a new hike.

**When**

1. The hiker opens **+ Specify member details** and selects **Specify details**
   with every field empty.
2. The hiker enters spaces only in **First name** and `Verdi` in **Last name**
   and selects **Specify details**.
3. The hiker enters `Sara`, then `abc` in **Phone (optional)** and selects
   **Specify details**.
4. The hiker corrects the phone to `+39 333 123 4567` and selects **Specify
   details**.
5. The hiker enters their own first and last name, in other case and with extra
   spaces, and selects **Specify details**.
6. A `POST /api/hikes` is sent directly, with the hiker's own name among the
   members.

**Then**

1. Step 1 shows `Enter the first name.` and `Enter the last name.` under the
   fields, the focus moves to **First name** and nothing is added.
2. Step 2 shows only `Enter the first name.`.
3. Step 3 shows `Enter a valid phone number.` and nothing is added.
4. Step 4 adds Sara Verdi with her phone and clears the errors.
5. Step 5 shows `You are already in the party as its contact. Specify the
   details of a companion.` under **First name**, the focus moves to it and
   nothing is added: only Sara is listed, `2 identified`.
6. No request is sent by steps 1 to 5. The request of step 6 answers `400` and
   no hike is saved.

## Scenario 8: An unfinished member form is never lost silently

Run the registration and the edit variants independently.

**Given**

1. A hiker has reached **Check your hike** (for a new hike, or with **Edit** on a
   planned hike) with at least one companion listed, and has typed a first name
   in an open member form for a new companion.

**When**

1. The hiker selects, in turn, **Register hike** (or **Save changes**), **Back**
   (registration only), **Not specified** or **Specify number** (the one that is
   not pressed), and **Edit** or remove on a listed companion.
2. The hiker selects **Discard details** and then **Register hike** (or **Save
   changes**).

**Then**

1. Each action of step 1 is refused with the red note `Finish or discard the
   member details you are entering before continuing.`; the form keeps the typed
   name, the dialog stays open and no request is sent.
2. After **Discard details** the note is gone and the request is sent without
   the discarded companion.
3. In the edit variant, **Cancel** with the open form closes the dialog without
   any request.

## Scenario 9: Back keeps the draft and Close discards it

**Given**

1. A hiker is logged in on **My hikes** and the mailbox is recorded.

**When**

1. The hiker fills the form, selects **Review hike**, **Specify number**, sets 3
   and specifies one companion.
2. The hiker selects **Back**, changes the destination on the form and selects
   **Review hike** again.
3. The hiker presses Esc in the review, then **Close** on the form.
4. The hiker opens **Register a hike** again.

**Then**

1. After **Back** the form shows every value entered, and no request has been
   sent. After **Review hike** the review shows the new destination with the
   party draft as left (3 people, the companion, `2 of 3 members`).
2. Esc in the review returns to the form, like **Back**.
3. After **Close** no hike is saved and no email is sent. The form opens empty
   and its review starts again on **Not specified** with no companion.

## Scenario 10: A refused or failed registration keeps the review and its draft

Run the server error, the overlap and the pending variants independently.

**Given**

1. A hiker is logged in. In the overlap variant the hiker already has a planned
   hike in the interval I.
2. In the server error variant only the first `POST /api/hikes` is made to fail
   (`500`, or a network error); in the pending variant it is held. The real
   backend answers everything else.

**When**

1. The hiker fills the form (with an interval overlapping I in the overlap
   variant), reaches the review, specifies 4 people and one companion and
   selects **Register hike**.
2. Server error variant: the hiker selects **Register hike** again. Overlap
   variant: the hiker selects **Back**, chooses times that do not overlap,
   selects **Review hike** and **Register hike**. Pending variant: while the
   request is held the hiker tries **Register hike** again, **Back** and Esc.

**Then**

1. Server error: the review stays open with the party draft, the red note
   `Something went wrong on our side. Try again in a minute. Nothing has been
   saved.` and the footer `Nothing has been saved.`. No hike exists and no email
   is sent. The retry registers one hike with the party, and one email is sent.
2. Overlap: the request answers `409 HIKE_OVERLAP` and the review shows the MH-20
   overlap note naming the other hike. After **Back** and the new times the
   party draft is still there, and the registration succeeds with it.
3. Pending: **Register hike** reads **Registering…**, the controls are disabled,
   the dialog does not close and exactly one request is sent. When the answer
   arrives the scenario continues as Scenario 3.

## Scenario 11: My hikes shows the party of every hike, read-only except before departure

Run desktop and a phone variant (390 × 844 CSS pixels) independently.

**Given**

1. A hiker whose account has no phone is logged in. Hikes are seeded with the
   six cases of the table in **The party on the hike cards**, spread across
   **Planned**, **In progress**, **Completed** and **Cancelled**, with passage
   points on at least one of them.

**When**

1. The hiker opens **My hikes** and each tab, and expands and collapses the
   party of the cards one by one, and the passage points of one card.

**Then**

1. Each card shows the size label and the counter of its case. Every party is
   collapsed on load.
2. Expanding shows the rows and the note of the case. The contact row reads
   `<name> (You)`, `Phone not provided` and `Party contact`. Companions without a
   phone show `Phone not provided`.
3. Expanding one card leaves the others collapsed. The party and the passage
   points open and close independently.
4. Only the **Planned** cards have **Edit**, next to **Cancel hike**. **In
   progress** cards have only **End hike**; **Completed** and **Cancelled** cards
   have no button. No card has an Edit or remove button inside its party.
5. **Good to know** has `You can register your hike without specifying the party
   size or providing details for every party member.` and `You can update your
   party details until the hike starts.`
6. On a phone the footer text and the buttons are stacked and fit the width of
   the card.

## Scenario 12: The party of a planned hike is updated before departure

Run desktop and a phone variant (390 × 844 CSS pixels) independently. Run a
second variant where the saved party is not specified with no companion.

**Given**

1. A hiker is logged in with a planned hike, departing well in the future, with
   4 people and companions A and B (seeded). The mailbox is recorded.

**When**

1. The hiker selects **Edit** on the card.
2. The hiker sets 5 people, edits B, removes A and specifies a companion C. In
   the second variant the hiker selects **Specify number**, sets 3 and
   specifies one companion.
3. The hiker selects **Save changes**.

**Then**

1. **Check your hike** opens with the subtitle `Update the party information
   before your hike starts. Route and timing are read-only.`, the saved hike
   read-only (no field for route or times), **Specify number** pressed at 4 and A
   and B listed. In the second variant **Not specified** is pressed and only the
   contact is listed. **Save changes** is disabled until the party is changed.
2. One `PUT /api/hikes/{hikeId}/party` is sent with `partySize: 5` and the
   members B (edited) and C in this order, and answers `200`.
3. The dialog closes, the blue note `Party details for your hike to
   <destination> have been updated.` is shown, and the card reads `5 people`
   with its party expanded: `3 of 5`, the contact, B, C and `2 additional members
   — details not provided.` In the second variant the request has `partySize: 3`
   and one member, and the card reads `3 people` and `2 of 3`.
4. After a reload the note is gone and the party is the same. The database has
   `party_size` 5 and exactly two member rows, B and C. Route, passage points
   and times are unchanged.
5. No email is sent.

## Scenario 13: Cancelling a party edit changes nothing

**Given**

1. A hiker is logged in with a planned hike with a saved party (seeded).

**When**

1. The hiker selects **Edit**, changes the total and a companion, and selects
   **Cancel**. In a second pass the hiker closes with Esc.
2. The hiker selects **Edit** again, sets 4 people, then 3 again, types a first
   name in **+ Specify member details**, selects **Discard details** and then
   **Cancel**.
3. A `PUT /api/hikes/{hikeId}/party` is sent directly, with the hiker's own
   name among the members.

**Then**

1. No `PUT` request is sent. The card and the database keep the saved party and
   no note is shown.
2. The dialog opens again with the saved party, not with the discarded draft.
   **Save changes** is disabled at first, enabled at 4 people, disabled again
   at 3, enabled while the first name is typed and disabled after **Discard
   details**. No request is sent.
3. The request of step 3 answers `400` and the saved party is unchanged.

## Scenario 14: A failed party update keeps the draft and can be retried

Run the server error, network error and pending variants independently.

**Given**

1. A hiker is logged in with a planned hike with a saved party.
2. Only the first `PUT /api/hikes/{hikeId}/party` is made to fail (`500`, or a
   network error) or is held (pending variant). The real backend answers
   everything else.

**When**

1. The hiker selects **Edit**, changes the party and selects **Save changes**.
2. The hiker selects **Save changes** again (in the pending variant: tries to
   save again, **Cancel** and Esc while the request is held).

**Then**

1. After the failure the dialog stays open with the draft, the red note
   `Something went wrong on our side. Try again in a minute. Nothing has been
   saved.` and the footer `Nothing has been saved.`. The database keeps the
   saved party.
2. The retry succeeds as in Scenario 12 with one update.
3. Pending: **Save changes** reads **Saving…**, the controls are disabled, the
   dialog does not close and exactly one request is sent.

## Scenario 15: The hike starts while its party is being edited

Run the started, finished and removed variants independently.

**Given**

1. A hiker is logged in, alone with this planned hike, so that moving its
   departure cannot overlap another hike. The hike has a saved party of 3 people
   with one companion. The hiker has opened **Edit** and changed the party.
2. Before the hiker saves, the test moves the hike's departure to the past in the
   E2E database (started variant), finishes the hike in a second context
   (finished variant) or removes it from the database (removed variant). The
   browser still shows the hike as **Planned**.

**When**

1. The hiker selects **Save changes**.
2. The hiker selects **Close**.

**Then**

1. Started: the request answers `422` with the code `HIKE_STARTED` and the saved
   hike in `details.hike`. The dialog shows `This hike has already started.
   Party details can no longer be updated.`, the subtitle `Your saved party
   information is now read-only. Your changes were not saved.`, the saved party
   (3 people, the one companion) and not the draft, with no toggle, stepper,
   form, Edit, remove or specify button, and only **Close**.
2. Finished: the request answers `409 HIKE_ALREADY_FINISHED` and the dialog is
   the same, with `This hike has already been finished. Party details can no
   longer be updated.`
3. Removed: the request answers `404`. The dialog shows only `This hike is no
   longer available. Your changes were not saved.` and **Close**.
4. In each variant the database keeps the saved party. **Close** closes the
   dialog. The list has been loaded again: the started hike is **In progress**
   with **End hike** and without **Edit**, the finished hike is in **Finished**,
   the removed hike is gone.

## Scenario 16: Edit disappears when the departure passes on an open page

**Given**

1. A hiker is logged in with a planned hike departing a few minutes after the
   real time (seeded). The browser clock is installed at the real time before
   **My hikes** is opened.

**When**

1. The hiker opens **My hikes**: the card has **Edit**.
2. The test moves the browser clock past the departure without reloading.

**Then**

1. **Edit** disappears from the card without a reload and a new `GET
   /api/hikes` is sent. **Cancel hike** is still there, because the server
   clock, which the test does not move, still answers **Planned**.
2. The party stays visible and readable.

## Scenario 17: An expired session returns to the login

Run the registration and the edit variants independently.

**Given**

1. A hiker is on **Check your hike** (new hike, or **Edit** on a planned hike)
   with a party draft. The test removes the hiker's session in the E2E database
   (the MH-08 pattern) but keeps the cookie and the page.

**When**

1. The hiker selects **Register hike** (or **Save changes**).

**Then**

1. The request answers `401` without private data and the hiker is taken to the
   login (`Log in to see your hikes.`). After logging in the hiker returns to
   **My hikes**.
2. No hike is registered and no email is sent (or the saved party is
   unchanged).

## Scenario 18: The staff see the party read-only on Active hikes

Run the employee and the warden variants, and desktop and a phone variant (390
× 844 CSS pixels), independently.

**Given**

1. The only active hikes in the E2E database are fixtures of this scenario
   (checked first through `GET /api/staff/hikes/active`). They are seeded in
   progress, not overdue: H1 solo, H2 with 4 people and one companion, H3 with
   an unknown total and two companions, owned by hikers with and without a
   phone. A planned hike with a party is also seeded.
2. In a second variant H3 is replaced by a hike with 3 known people.

**When**

1. The staff member opens **Active hikes** and expands the party of each card.

**Then**

1. The count reads `3 hikes · at least 8 people` (1 + 4 + 3 identified); in the
   second variant `3 hikes · 8 people`. The planned hike is neither listed nor
   counted.
2. Each card shows the size label under the hiker's name and the counter of its
   case. Expanded: the hiker as `Party contact` without `(You)`, with the
   account phone or `Phone not provided`, the companions in order and the note of
   the case.
3. No card has an Edit, remove, specify or save control.
4. **Good to know** has `Party size and member details may not be provided for
   every hike.`
5. After **Refresh** the count and the parties are the same.

## Scenario 19: Check your hike fits a desktop and a phone

Run the desktop layout (1280 × 800) and the phone layout (390 × 844 CSS pixels)
independently.

**Given**

1. A hiker has reached **Check your hike** with an unknown total, 8 companions
   and a route of several lines with several passage points, and has closed the
   member form left open with **Discard details**.

**When**

1. The test reads the layout of the review, the party and the footer, and
   scrolls where needed.

**Then**

1. Desktop: the review and the party are side by side. The list **Additional
   party members** scrolls by itself, while the contact row, **+ Specify member
   details**, the counter and the footer buttons stay visible.
2. Phone: one sheet that scrolls as a whole, with **Review hike** above **Party
   members**, **First name** above **Last name** in the form, and no list
   scrolling by itself. Every companion, the form and the footer buttons can be
   reached and pressed, and nothing overflows the width of the screen.
3. Nothing behind the dialog can be reached while it is open.

## Test data and environment

1. Use the dedicated, migrated PostgreSQL database in `E2E_DATABASE_URL` (with
   migration `010_hike_party.sql`) and the login and fixture patterns of the
   existing suite (MH-07, MH-08, MH-20, MH-21, MH-22). Create hikers, employees
   and the warden with unique accounts: at least one hiker with a phone and one
   without. Clean up fixture-owned hikes (their member rows go with them) before
   their users.
2. Seed with a direct insert every hike that has already started, every finished
   hike and every hike whose party is the starting point of a scenario: set
   `party_size` on `hike` and insert the companions in `hike_party_member` with
   positions from 1. Register through the real form only where a scenario says
   so (Scenarios 1 to 10, 17). Give each hike a unique destination and each
   companion a unique name, so that cards, rows and emails can be told apart.
3. The MH-24 job runs every minute in the E2E server. Every seeded hike in
   progress must have its expected return in the future or less than 2 hours in
   the past, otherwise it becomes overdue and the job emails the warden during
   the test.
4. The suite runs with one worker. The count of **Active hikes** spans every
   hiker, and an old fixture with an unknown total would turn the count into a
   lower bound. Scenario 18 therefore checks first that the active list holds
   only its fixtures and fails with a clear message otherwise, as the MH-21
   suite does.
5. The departure check uses the **server** clock, which the standard launcher
   does not control. Use departures well before or after now, and move the
   departure in the database for Scenario 15, as in MH-22 Scenario 6. Scenario
   16 moves only the browser clock (`page.clock`), installed before the page
   loads. The exact boundary at the departure instant belongs to the backend
   tests (PR #277).
6. For Scenarios 10, 14 and 17 intercept or fail only the named request. Every
   other request, and every conflict of Scenario 15, uses the real backend.
   Backend rules already tested (input limits, capacity `400`, ownership,
   concurrency) are not repeated through an APIRequestContext.
7. For email checks use Mailpit (`MAILPIT_URL`): record the messages for the
   fixture's hiker before the action, filter by recipient and by the unique
   destination, and compare after the response and the list have been read,
   with no fixed sleep. Check both the HTML and the text part for the **Party
   size** row and for the absence of companion names and phones.
8. Read `party_size` and the member rows from the database, or `GET /api/hikes`,
   to complement the browser assertions, also after a refused or failed request.
9. Use accessible roles and names: the dialog **Check your hike**, the toggle
   buttons with `aria-pressed`, the spin button **Party size**, the list
   **Additional party members**, the buttons named `Edit details for …` and
   `Remove details for …`, the disclosure with `aria-expanded`, the cards named
   `Hike to <destination>` and stable user-facing text, not CSS classes. Wait for
   responses or visible states; do not use `page.waitForTimeout()`.
10. Set the phone viewport explicitly (390 × 844 CSS pixels, for example with
    `page.setViewportSize`), not by device emulation.

## Effects on the existing E2E suites

The new review step and the new count change pages that other suites already
test. Those suites must be updated in their own `test/*` Pull Request, so that
their failures are not read as MH-23 failures:

1. **MH-20** (and every suite that registers through the form, such as MH-21 and
   MH-22): the form ends with **Review hike**; **Register hike**, **Registering…**
   and the red notes of a refused registration are now in **Check your hike**.
   The subtitle of the form has changed.
2. **MH-21**: the count `N hikers on a hike` is now `N hikes · M people` (or `at
   least M people`), counts hikes and no longer distinct hikers, and the
   subtitle is `Hikes in progress, by expected return time.`
3. **MH-20 email**: the confirmation email has the new **Party size** row.

## Points to confirm

1. **Frontend not yet in `qa`.** The labels come from the `dev` code of PR #279
   and from the mockup. Check them against the integrated page when the batch
   reaches `qa`, before writing the tests.
2. **Departure boundary.** PR #277 (open) changes the DAO so that the time is read
   after the hike is locked. The scenarios do not depend on it, as they move the
   departure well into the past.
3. **Two clocks.** **Edit** is hidden by the browser clock, while the update is
   checked by the server clock. A browser clock that is wrong can show **Edit**
   after the hike has started (the save then gets the read-only state of
   Scenario 15) or hide it too early.
4. **Unknown total at the technical limit.** With an unknown total the code
   disables **+ Specify member details** at 99 companions with `Maximum member
   details provided.`; the mockup asks not to present a technical limit as a
   rule of the hut. Not covered by these scenarios.
5. **The `404` state** of a party edit (`This hike is no longer available. Your
   changes were not saved.`) is not in the mockup. The scenarios follow the
   code.
6. **Tab after a conflict.** After the read-only state the list is loaded again
   but the page stays on **Planned**; the started hike moves to **In progress**.
   The scenarios assume this.
7. **Team decisions** not confirmed by the product owner: the review step, the
   lower-bound labels and count, the email row and the absence of an email for
   a party update. Until they are answered the scenarios follow the mockup.

## Sources

- Official story [MH-23](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-23.md).
- PO answers on [partial details (#58)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/58#issuecomment-7215512984),
  [required member details (#70)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/70#issuecomment-7585815169),
  [updates until the hike starts (#71)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/71#issuecomment-7585999363)
  and [activation at departure (#53)](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/53#issuecomment-7159297552).
- [Register party members mockup](../mockups/party-members/README.md) with its
  desktop and phone screens (PR #253), and the
  [emails mockup](../mockups/emails/README.md) (Hike registered).
- [MH-23 backend PR #268](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/268),
  [backend tests PR #277](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/277)
  and [frontend PR #279](https://github.com/SteAlve/SE2-project-team16-mountain-hut/pull/279).
- [OpenAPI](../openapi.json) (`POST /api/hikes`, `GET /api/hikes`,
  `PUT /api/hikes/{hikeId}/party`, `GET /api/staff/hikes/active`), the backend
  `domain/hikeParty.js`, `dto/hikes.js`, `usecases/registerHike.js`,
  `usecases/updateHikeParty.js`, `dao/hikes.js`, `domain/hikeRegisteredEmail.js`
  and the migration `010_hike_party.sql`.
- Existing E2E definitions for [MH-20](MH-20-register-a-hike-e2e-scenarios.md),
  [MH-21](MH-21-view-active-hikes-e2e-scenarios.md),
  [MH-22](MH-22-confirm-safe-arrival-e2e-scenarios.md) (seeding, moving a
  departure, conflicts),
  [MH-08](MH-8-cancel-booking-e2e-scenarios.md) (session removal and pending
  states) and [MH-07](MH-7-reserve-for-a-hiker-e2e-scenarios.md) (phone
  validation).
