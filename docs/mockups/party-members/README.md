# Register party members mockup (MH-23)

Mockup for story **MH-23 Register party members**, used by the hiker and staff frontend and backend tasks and their tests.

> As a hiker I want to provide the number and details of the people in my party so that the hut knows who is taking part in the hike.

The existing [Register a hike (MH-20)](../register-a-hike/README.md) flow gains a review dialog, **Check your hike**, where party information can be provided optionally. The hiker can also update the party of a planned hike before departure. **My hikes** and [Active hikes (MH-21)](../active-hikes/README.md) show the same party information with a read-only disclosure.

**Figma (source of truth):** page *MH-23 Register party members* in [Mountain Hut – Mockups (Team 16)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1084-18026). Main components and variants are in the [Components page](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=2-20). The review follows the existing MH-05 *Check your booking* pattern. The same QUOTA brand, colours, typography, controls and responsive layout are retained.

## Rules on these screens

| Source | Rule |
|---|---|
| [Story MH-23](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-23.md) | The hiker may register a hike without giving a party size. Details of the other members are optional and can be partial. |
| Product owner, [#58](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/58) | The registering hiker counts in the total party size. For a specified total N, details can be given for none, some or all of the N − 1 other members. |
| Product owner, [#70](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/70) and story clarification | Each identified additional member has a name and surname; the phone number is optional. |
| Product owner, [#71](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/71) and story clarification | Party information can be provided and updated until the planned hike start. The party is read-only from departure onwards. |
| [MH-27](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-27.md) | Route and timing updates belong to MH-27, not this story. They can be made until the hike is marked as complete. |
| Team decision | The initial form has three sections and a **Review hike** action. The review is a required confirmation step, but party information is not required. |
| Team decision | A known total includes the registering hiker automatically and cannot be smaller than the number of identified people. With an unknown total, known companion details can still be specified. The UI does not infer a solo hike or an exact total from the identified count. |
| Team decision | Keep the registering hiker as the read-only party contact, even when the total is unknown. The contact phone can be absent, just as a companion phone can be absent. No separate accounts are created for additional members. |
| Team decision | The employee and warden see the same read-only party details. The header counts hikes separately from people; if any total is unknown, the aggregate people count is a lower bound. Existing active-hike status, ordering, refresh and MH-24 alerts are unchanged. |
| Team decision | The existing hike confirmation email includes Party size, without other members' names or phone numbers. No new email is sent solely for a party edit. |

## The flow

1. **Register a hike** opens the existing three-section form: *Start from a popular hike*, *When* and *Route description*. There is no fourth section. **Review hike** validates the original required hike information and opens the review. Existing route and timing rules continue to apply.
2. **Check your hike** shows the read-only hike summary on the left and *Party members — OPTIONAL* on the right. Under *Review hike*, the party size selector defaults to *Not specified*. Choose *Specify number* to set a total, starting at the number of already identified people (one when only the contact is identified). The registering hiker is automatically included. The total is independent of the member details. Departure, expected return and destination use dashed row separators; the route description and planned route sit in a light-green summary box.
3. The contact appears first, even when the total is unspecified. If the total is unknown or a known total has remaining unidentified places, **+ Specify member details** opens the input form inside the right column, not another popup. **Specify details** confirms the new detail row in the draft; it does not add another person to a declared total. The empty state uses a dashed container; after details are specified, compact white rows replace it. The form remains available for successive additions. The counter includes the contact (`K identified` for an unknown total, `K of N members` for a known total).
4. **Edit** loads a member into the same form; **Update details** applies the changes to that member. The remove action deletes a member's details from the draft, without changing the total. The registering hiker cannot be removed or edited here. A known total has a minimum of the number of already identified people; reducing it must not silently delete details. Switching to Not specified retains all confirmed detail rows. Switching back to Specify number initializes the total at no less than the identified count.
5. **Back** returns to the first form while preserving the unsaved draft. **Register hike** confirms the registration. A failed request keeps the review open with the entered values. Successful registration shows the new hike in My hikes and sends the existing confirmation email. Nothing is persisted by individual member actions.
6. In **My hikes**, the number of people appears under the hike heading. *Show party members / Hide party members* sits below the planned route and its grey divider. The party disclosure is independent of the passage-point disclosure. A partial party shows one summary of the unidentified members, not placeholder rows.
7. On an eligible **Planned** hike, **Edit** opens the same *Check your hike* dialog with prefilled data. Only party size and additional member information can change. **Cancel** discards the edit and **Save changes** saves the whole party update. A successful update refreshes the card and shows a blue information alert. On the hike card, the collapsed or expanded party members disclosure sits 10 px above the 1 px grey separator used in MH-22. Below the separator, the footer keeps its 14 px top padding, followed by the existing text and actions. On desktop, the text and actions share a row. On a phone, they stack. **Edit** keeps its existing style, **Cancel hike** stays red and outlined, and in-progress hikes retain **End hike**.
8. Once the planned departure time is reached, party editing is unavailable. If the hike starts while the dialog is open, the server refuses the save. The dialog displays an error, discards the unsaved changes, shows the last saved party information read-only (no stepper, fields, specify/edit/remove actions), and offers only **Close**. Refresh the list so the newly started hike has the correct status. In-progress and overdue hikes retain their existing completion actions; completed or cancelled hikes have no party edit action.
9. In **Active hikes**, the count appears below the registering hiker's name, followed by the same read-only disclosure after the route. The staff see the party contact without *(You)* and the existing status/return-time information. The page header shows the number of active hikes and the total or lower-bound number of people, e.g. `4 hikes · at least 10 people`. No staff edit action is added.

## Screens

The PNGs below are representative states from the revised Figma storyboard after the review of PR #253. The original Figma frame number is linked in the table; the existing filenames are preserved and the new examples are appended to the desktop and phone tables. The full prototype keeps intermediate stepper, scroll and confirmation variants that do not need a separate PNG here. Exports retain the original 1280 px desktop width.

| # | Screen | Figma | Image |
|---|---|---|---|
| 1 | Register a hike: three sections, with Review hike as the main action. | [Figma 02](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-856) | ![register a hike](01-register-a-hike.png) |
| 2 | Check your hike: default Not specified; specifying known companion details is available. The contact has no phone number in this example. | [Figma 03](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-13255) | ![check your hike unspecified](02-check-your-hike-unspecified.png) |
| 3 | Specified party size of one; only the registering hiker. | [Figma 04](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-471) | ![solo hike](03-solo-hike.png) |
| 4 | Four people, no additional member details; empty dashed container. | [Figma 07](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1017-7449) | ![no additional details](04-no-additional-details.png) |
| 5 | Specify a companion’s details using the form in the same review. | [Figma 08](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-1228) | ![specify member details](05-add-party-member.png) |
| 6 | First additional member added; the form is ready for the next one. | [Figma 09](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-12014) | ![first member added](06-first-member-added.png) |
| 7 | Partial details; compact rows, phone below name and missing phone text. | [Figma 12](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-2088) | ![partial party details](07-partial-party-details.png) |
| 8 | Edit an identified member using the same form. | [Figma 13](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-1652) | ![edit party member](08-edit-party-member.png) |
| 9 | All members of a known total are identified; Specify member details is disabled. | [Figma 14](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-2481) | ![all members identified](09-all-members-identified.png) |
| 10 | Missing mandatory name fields; inline validation. | [Figma 16](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-2884) | ![member validation](10-member-validation.png) |
| 11 | Large party and long route; bounded desktop list. | [Figma 17](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-3320) | ![large party and route](11-large-party-and-route.png) |
| 12 | Registration in progress. | [Figma 21](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-5331) | ![registering](12-registering.png) |
| 13 | Registration failed; the review and draft remain available. | [Figma 22](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-5703) | ![registration failed](13-registration-failed.png) |
| 14 | Successful registration with unspecified size; at least one identified person. | [Figma 24](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1082-16086) | ![registered unspecified](14-registered-unspecified.png) |
| 15 | Successful registration with partial party details. | [Figma 30](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1082-17912) | ![registered partial party](15-registered-partial-party.png) |
| 16 | In-progress hike: expanded read-only party section and End hike. | [Figma 33](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-4716) | ![my hikes party expanded](16-my-hikes-party-expanded.png) |
| 17 | Planned hike: Edit and red outlined Cancel hike below the disclosure, with the original MH-22 footer text. | [Figma 36](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-14316) | ![my hikes planned party](17-my-hikes-planned-party.png) |
| 18 | Planned hike with unspecified size; contact and 1 identified. | [Figma 37](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-14527) | ![my hikes planned unspecified](18-my-hikes-planned-unspecified.png) |
| 19 | Check your hike for a planned hike; prefilled party and read-only route/timing. | [Figma 38](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-14736) | ![edit planned party](19-edit-planned-party.png) |
| 20 | Editing an existing member before departure. | [Figma 40](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-15028) | ![edit planned member](20-edit-planned-member.png) |
| 21 | Previously unspecified party can be provided before departure. | [Figma 42](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-15579) | ![edit unspecified party](21-edit-unspecified-party.png) |
| 22 | Failed party update; the draft remains open. | [Figma 44](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-15927) | ![party update failed](22-party-update-failed.png) |
| 23 | The hike starts while editing; the server refuses the save and the last saved party information is read-only, with Close only. | [Figma 45](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-16226) | ![hike started while editing](23-hike-started-while-editing.png) |
| 24 | Successful party update and refreshed expanded summary. | [Figma 46](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-16525) | ![party details updated](24-party-details-updated.png) |
| 25 | Staff: overdue party expanded; status and other cards preserved. Header shows 4 hikes · at least 10 people. | [Figma 48](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-5917) | ![active hikes party expanded](25-active-hikes-party-expanded.png) |
| 26 | Staff: solo and unspecified party sizes distinguished. | [Figma 49](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-6296) | ![active hikes solo and unspecified](26-active-hikes-solo-and-unspecified.png) |
| 27 | Unknown total, two known companions; 3 identified. Contact phone is optional. | [Figma 10](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-4907) | ![unknown total with details](27-unknown-total-with-details.png) |
| 28 | Registered with unknown total and two known companions; At least 3 people. | [Figma 29](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1082-17608) | ![registered unknown total with details](28-registered-unknown-total-with-details.png) |

### On a phone

The same website uses the existing 390 px phone mockup. Below 992 px (react-bootstrap `lg`), the review is a single scrollable sheet with *Review hike* above *Party members*. Member rows and the input fields flow vertically; there is no independently scrolling member list or per-member popup on mobile. Other desktop states follow the same rules.

| # | Screen | Figma | Image |
|---|---|---|---|
| 1 | Three-section registration sheet. | [Figma P2](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1017-7893) | ![register a hike](phone/01-register-a-hike.png) |
| 2 | Default review; an unspecified total does not disable member details. Contact phone is not provided. | [Figma P3](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-13942) | ![check your hike unspecified](phone/02-check-your-hike-unspecified.png) |
| 3 | Consecutive specification of companion details in the same sheet. | [Figma P9](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-13551) | ![first member added](phone/03-first-member-added.png) |
| 4 | Partial details with compact rows. | [Figma P11](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-8998) | ![partial party details](phone/04-partial-party-details.png) |
| 5 | Inline name errors. | [Figma P14](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-9268) | ![member validation](phone/05-member-validation.png) |
| 6 | Large party; a single scrollable sheet. | [Figma P15](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1029-9392) | ![large party](phone/06-large-party.png) |
| 7 | Registered hike with at least one identified person. | [Figma P17](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1082-16249) | ![registered unspecified](phone/07-registered-unspecified.png) |
| 8 | Read-only party details on an in-progress hike. | [Figma P26](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-9577) | ![my hikes party expanded](phone/08-my-hikes-party-expanded.png) |
| 9 | Prefilled review and party editing before departure. | [Figma P28](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-16949) | ![edit planned party](phone/09-edit-planned-party.png) |
| 10 | Departure-time restriction on a phone: last saved party read-only, with Close only. | [Figma P31](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1064-17495) | ![hike started while editing](phone/10-hike-started-while-editing.png) |
| 11 | Staff view on a phone; 3 hikes · 9 people for the three displayed parties. | [Figma P34](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-9749) | ![active hikes party expanded](phone/11-active-hikes-party-expanded.png) |
| 12 | Unknown total and two known companions, 3 identified; missing contact phone. | [Figma P10](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1078-17366) | ![unknown total with details](phone/12-unknown-total-with-details.png) |
| 13 | Registered with unknown total and two known companions; At least 3 people. | [Figma P22](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1082-17769) | ![registered unknown total with details](phone/13-registered-unknown-total-with-details.png) |

## Fields and rules

### Party size and additional members

| Part | Rule |
|---|---|
| Party size | Optional total; Not specified is distinct from 1 person. When specified, an integer of at least K, where K is the number of identified people, including the contact (K ≥ 1). No arbitrary maximum is introduced by this mockup. |
| Party contact | The registering hiker, already included in the total; read-only. The white row has the name, phone or Phone not provided, and Party contact label. |
| First name | Required for each additional member whose details are entered. |
| Last name | Required for each additional member whose details are entered. |
| Phone (optional) | Use the existing MH-07 field validation. A missing phone is shown as Phone not provided in the summary, not as an error. |
| Specify / Edit / Remove details | All operate on the draft. The same input form is used for specifying and editing details. Specifying another companion is allowed with an unknown total and disabled only when a known total is fully identified or the party is read-only. Removing a detail row does not change a declared total. |
| Capacity | With known total N and K identified people (including the contact), K cannot exceed N. The minus action is disabled at K. Removing a companion’s details makes capacity available. No member detail is mandatory simply because a place remains. For an unknown total, there is no declared capacity against which to validate K; any separately justified technical input limit must not be presented as a PO requirement. |
| Switching total mode | Switching to Not specified retains all confirmed companion detail rows, including on save; only the declared total becomes unknown. Switching back to Specify number initializes the number at least at K. An unfinished detail form must be completed or explicitly discarded, not silently lost. |
| Large parties | On desktop, the additional member list scrolls after approximately three or four compact rows. The party contact, form and footer remain accessible. On mobile, the sheet itself scrolls. |
| Save boundary | Back preserves the registration draft. Cancel discards the edit. Register hike or Save changes persists the corresponding complete operation. Unfinished member inputs must be completed or explicitly discarded, not silently lost. |

### Party information on hike cards

| Case | Party size label | Disclosure counter | Expanded information |
|---|---|---|---|
| Total not specified, no known companions | At least 1 person | 1 identified | Contact; Total party size not specified. |
| Total not specified, two known companions | At least 3 people | 3 identified | Contact and both known companions; Total party size not specified. Do not invent a number of unidentified companions. |
| Explicit solo hike | 1 person | 1 of 1 | Contact only. |
| Four people, no additional details | 4 people | 1 of 4 | Contact; 3 additional members — details not provided. |
| Four people, partial details | 4 people | 3 of 4 | Contact, known members, 1 additional member — details not provided. |
| Four people, all identified | 4 people | 4 of 4 | Contact and all additional members. |

The Active hikes header counts the active hike records, not distinct contacts, and separately displays the people count across those parties. If every declared total is known, show the sum of those totals (`3 hikes · 9 people` in the phone example). Otherwise, show a lower bound: add each known total and each unknown party’s identified count, including its contact (`4 hikes · at least 10 people` in the desktop example). Do not count the same person twice within a party or claim to deduplicate people across different hikes. An unknown total remains unknown in storage; it is not converted into K. The existing active-hike ordering, late status and refresh behavior are unchanged.

## Texts and answers

| When | What the user sees |
|---|---|
| Default review | Not specified; Total party size not specified. Specify the details you know about your companions. |
| Specified total | You are already included in the total. |
| Open detail form | + Specify member details |
| Confirm new detail row | Specify details |
| Edit an existing detail row | Edit member details / Update details |
| Empty additional list | No additional party member details provided. |
| Known total fully identified | Details provided for everyone. |
| Missing first name | Enter the first name. |
| Missing last name | Enter the last name. |
| Invalid non-empty phone | Enter a valid phone number. |
| Missing phone in a saved row | Phone not provided |
| Registration in progress | Registering… |
| Update in progress | Saving… (same loading pattern). |
| Request failed | Something went wrong on our side. Try again in a minute. Nothing has been saved. |
| Hike has started | This hike has already started. Party details can no longer be updated. Your saved party information is now read-only. Your changes were not saved. Only Close remains available. |
| Update succeeded | Party details for your hike to Lago Chiaretto have been updated. (Use the actual destination.) |
| My hikes — Good to know | You can register your hike without specifying the party size or providing details for every party member. · You can update your party details until the hike starts. |
| Active hikes — Good to know | Party size and member details may not be provided for every hike. |

Use the existing TextField/Alert variants: errors in `#B42318` on `#FEF3F2`, information/confirmation in `#175CD3` on `#EFF8FF`. Optional omissions are not errors. Existing MH-20 route/timing validation and MH-22/MH-24 actions and status colours remain unchanged.

## Components

Use the native components and instances in the Components page. Existing Figma component names are retained where appropriate; user-visible labels are updated. In addition to the existing QUOTA buttons, text fields, alerts, route information and phone bars, the story uses:

- *Party size mode* and the existing *People stepper*.
- *Party contact row*, *Party member row*, *Party member Add container* (visible action: Specify member details) and *Party size summary*.
- *Party member input form* (Specify, Edit and validation states), *Review hike summary*, and the shared *Check your hike / Edit party members* dialog.
- *Party members disclosure*, *Hike card body with party summary* and *Hike party actions*.

The two review contexts share the same layout: registration uses Back / Register hike, modification uses Cancel / Save changes, and a modification that becomes ineligible at departure shows a read-only variant with Close only. The unknown-total partial variant shows two companions and 3 identified without a declared total. The left column uses the MH-05 dashed row separators and light summary panel; the right column uses its green OPTIONAL tag and empty-state treatment. Phone numbers are grey and below names. The party contact row is white like the others.

## Confirmation email

The existing *Hike registered* email (MH-20) gains the **Party size** row immediately below Name. Use `1 person`, `N people` or `Not specified`. An unknown total is shown as Not specified even when several companion details are known; the email does not imply the identified lower bound is the exact total. Do not include additional members' names, phone numbers or the identified-member counter. A failed registration sends no email. A party-only update does not trigger a new email (team decision).

The updated design is in the shared Emails page: [desktop (06)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=736-299) and [phone (P6)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=736-339). See the [emails mockup](../emails/README.md) for the existing email documentation.

The updated desktop and phone email exports are included in the shared [Emails mockup](../emails/README.md), replacing only `06-hike-registered.png` and `phone/06-hike-registered.png`.

## Left out on purpose

- Route and timing updates (MH-27).
- Emergency details (MH-25), staff editing and other future hike management stories.
- New accounts, login credentials or email addresses for additional party members.
- New notifications, search, pagination or a separate party management page.

## Open questions and implementation notes

The official MH-23 story includes the clarifications on optional total, partial details, names/optional phone and editing until hike start; #58, #70 and #71 are not pending requirements. Independent entry of a declared total and known companion details is the revised team interpretation, consistent with the optional information in the story. The review layout, capacity controls, lower-bound labels, disclosure, aggregate header, email contents and feedback are team UX decisions rather than additional PO requirements.

### Server-side validation

The UI restriction is not sufficient. The backend must enforce ownership, the party data rules and the departure-time restriction on every party update. A party update is allowed only for a hike that is still planned and unfinished, strictly before its planned departure according to the server clock. At the departure instant and afterwards, and for cancelled or completed hikes, updates must be refused without persisting any partial changes. The implementation must protect the check and write against concurrent state changes, using the existing transaction/locking conventions as appropriate. Do not define an HTTP error code until the API contract is agreed. A refused save must not overwrite previously saved party details; after a departure conflict, the UI shows the last saved party information read-only and refreshes the list.

### Integration and estimate

The required Review hike step changes the MH-20 registration UI and its existing E2E tests even when no optional information is entered. Keep the agreed two-step flow and explicitly review the estimate of MH-280 (reported as one hour in PR #253) with the team before implementation; this document does not change the estimate. Separate the MH-20 regression adjustments and new MH-23 E2E coverage in the implementation plan. The Active hikes header assertion from MH-21 also needs to reflect the new hike/people count without weakening its existing ordering, status and refresh coverage. Figma is a visual prototype, not evidence that these backend and integration rules have been implemented or tested.
