# Register party members mockup (MH-23)

As a hiker, I want to provide the number and details of the people in my party so that the hut knows who is taking part in the hike. The mockup extends Register a hike, My hikes, Active hikes and the hike registration email. [Official MH-23 story](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-23.md)

**Figma source of truth** · [MH-23 Register party members](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-126) in Mountain Hut – Mockups (Team 16).

## Product Owner requirements

The party size is optional. When provided, it includes the registering hiker and starts at one. Additional members' details are optional. A hiker can provide details for zero, some or all of the additional members, up to the party size minus one. [MH-23 clarifications](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-23.md#clarifications) · [PO answer in issue #58](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/58#issuecomment-7215512984)

## Pending Product Owner clarifications

| Question | Provisional interpretation used in the mockup |
|---|---|
| [#70 · Required party member details](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/70) | An added member has a required first name and last name, with an optional phone number. |
| [#71 · Updating registered party members](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/71) | Party details are read-only after registration. Changes after registration are provisionally reserved for MH-27. |

Both issues were open with zero replies when checked on 10 December 2026.

## Components and visual baselines

- Register a hike keeps the MH-20 dialog, route editor and phone sheet. The fourth step reuses Step heading, People stepper, Text field, Button and Alert instances. The selector follows Hiker mode, contact initials follow Hiker option, and the compact list follows MH-05. [MH-20 design](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=663-520) · [MH-05 design](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=357-3978) · [MH-07 design](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=381-1282)
- My hikes keeps MH-22 Hike card with status and Hike tabs instances, dates, passage points and finish or cancellation actions. Active hikes keeps MH-24's card layout, badges, refresh, ordering and overdue visual treatment. The shared disclosure is placed below the existing hike information. [MH-22 design](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=922-126) · [MH-24 design](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=945-196)
- The Components page adds [Party size mode](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1013-1185), [Party contact row](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1013-1186), [Party member row](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1013-1195) and [Party members disclosure](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1013-1226). The contact and member rows have optional phone layers. The contact exposes initials and the “(You)” label as properties. The disclosure has collapsed and expanded variants and an expandable member-list slot. The story uses existing QUOTA color variables, Barlow, Barlow Condensed, IBM Plex Mono, the people and chevron icons, and the phone bars. [Components page](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=2-20)

## Register a hike

1. **Party members · Optional** follows the route description and sits above the existing registration footer. **Not specified** is selected initially. The helper reads “You can register your hike without specifying the party size.”
2. **Specify number** reveals **Number of people** and starts at **1** on first selection. The helper reads “Include yourself in the total number of people.” The registering hiker's profile fills the read-only **Party contact** row. It appears first, even for an individual hike.
3. **+ Add party member details** opens one inline editor. Added forms are created on demand. **Done** validates and replaces the editor with a compact row. **Cancel** discards a new entry or restores the previous values of an edited entry. The form remains a draft until registration.
4. The completed rows show **Edit** and a remove ×. The counter includes the contact. Examples include **1 of 1 member**, **1 of 4 members**, **3 of 4 members** and **4 of 4 members**. The list helper reads “Providing additional party member details is optional.”
5. At capacity, Add is disabled. It is also disabled while an editor is open. The minus control stops at the contact plus the number of completed members, counting an open new editor as a reserved place. Removing a completed member frees a place. A size change preserves entered details. There is no upper party-size limit in the design.
6. Switching to **Not specified** retains the total and completed member details in the draft and shows “Your previous party details are kept in this form. They will be omitted if you register with Not specified selected.” Selecting **Specify number** again restores the draft. The mode cannot be switched while an editor is open. Registering with **Not specified** selected omits the total and additional member details.

### Fields and validation

| Field | Rule | Error shown after Done |
|---|---|---|
| First name * | Required for an added member | Enter the first name. |
| Last name * | Required for an added member | Enter the last name. |
| Phone (optional) | MH-07 format uses digits and spaces with an optional leading `+`. | Enter a valid phone number. |

Errors keep the editor expanded with the current values. Register hike with an open editor shows “Finish or cancel the open party member editor before registering the hike.” An unspecified total, one-person hike, missing optional phone, or absent or partial set of additional members is valid. Capacity is enforced through the controls. The existing route, date, departure, return and overlap validation still applies. [MH-07 field conventions](../reservation-for-a-hiker/README.md#new-hiker-quick-entry) · [MH-20 validation and messages](../register-a-hike/README.md#texts-and-answers)

The footer begins with “Nothing is saved yet.” During submission, **Registering…** is displayed and input is disabled. A failure keeps every value and shows “Something went wrong on our side. Try again in a minute. Nothing has been saved.” The footer then says “Nothing has been saved.” Successful registration uses the existing blue information alert with “Your hike to Lago Chiaretto is registered. We emailed the confirmation to giulia.rossi@example.com.”

### Large parties

Desktop examples use 20 people and 15 completed additional members. The additional list shows about four rows and scrolls inside the form. The stepper, contact, Add and counter sit outside that list. When the form exceeds the viewport, the dialog body scrolls and the footer stays visible. Opening a new or edited member brings that editor into view. On a phone the list grows with the sheet, which is the only registration scroll area. [Desktop scroll preview](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1017-7190) · [Phone scroll preview](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1017-7341)

## My hikes and Active hikes

- A party summary shows **1 person**, **N people** or **Party size not specified**. **Show party members** is always available, starts collapsed and works independently of passage points. When open it reads **Hide party members**.
- When the size is known, the disclosure shows the number identified, with the party contact first. A partial party shows one summary such as “1 additional member — details not provided.” or “2 additional members — details not provided.” Unknown size shows the contact and “Party size not specified.” The expanded list uses neutral copy and shows a phone when available.
- My hikes labels the registering hiker “(You).” Employee and Warden see the same read-only party information in Active hikes, with the “(You)” suffix omitted. The existing page-level count continues to count hikers with active hike records. The on-time, late and overdue cards use the same disclosure.

### Good to know

| Surface | Added note |
|---|---|
| My hikes | You can register your hike without specifying the party size or providing details for every party member. |
| Active hikes | Party size and member details may not be provided for every hike. |

The desktop panels retain the current MH-22 and MH-24 notes and trail blazes. The supplied phone baselines present the hike list without the desktop panel.

## Hike registration email

The existing confirmation adds one **Party size** detail row after **Registered on**, using Email / Row in Figma. The row reads **1 person**, **N people** or **Not specified**. The HTML mockup and the plain-text example contain the same summary. [Desktop email](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=736-299) · [Phone email](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=736-339) · [Email documentation](../emails/README.md#6-hike-registered-mh-20)

## Desktop screens

| # | Figma frame | Export |
|---|---|---|
| 01 | [Register a hike — Party size not specified](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-136) | [PNG](01-party-size-not-specified.png) |
| 02 | [Register a hike — 1 person](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-471) | [PNG](02-one-person.png) |
| 03 | [Register a hike — 4 people](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-856) | [PNG](03-four-people.png) |
| 04 | [Register a hike — Add a member](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-1228) | [PNG](04-add-a-member.png) |
| 05 | [Register a hike — Edit a member](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-1652) | [PNG](05-edit-a-member.png) |
| 06 | [Register a hike — Some details provided](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-2088) | [PNG](06-some-details-provided.png) |
| 07 | [Register a hike — All details provided](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-2481) | [PNG](07-all-details-provided.png) |
| 08 | [Register a hike — Member validation](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-2884) | [PNG](08-member-validation.png) |
| 09 | [Register a hike — Large party](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-3320) | [PNG](09-large-party.png) |
| 10 | [Register a hike — Large party editor](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-3997) | [PNG](10-large-party-editor.png) |
| 11 | [Register a hike — Retained draft](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-4557) | [PNG](11-retained-draft.png) |
| 12 | [Register a hike — Unfinished member](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-4907) | [PNG](12-unfinished-member.png) |
| 13 | [Register a hike — Registering](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-5331) | [PNG](13-registering.png) |
| 14 | [Register a hike — Registration failed](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1014-5703) | [PNG](14-registration-failed.png) |
| 15 | [My hikes — Party members collapsed](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-4545) | [PNG](15-my-hikes-party-collapsed.png) |
| 16 | [My hikes — Some details provided](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-4716) | [PNG](16-my-hikes-party-expanded.png) |
| 17 | [My hikes — Individual hike](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-4920) | [PNG](17-my-hikes-individual-hike.png) |
| 18 | [My hikes — Party size not specified](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-5104) | [PNG](18-my-hikes-unspecified-party.png) |
| 19 | [My hikes — Hike registered](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-5403) | [PNG](19-hike-registered.png) |
| 20 | [Active hikes — Party members collapsed](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-5568) | [PNG](20-active-hikes-party-collapsed.png) |
| 21 | [Active hikes — Overdue party expanded](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-5917) | [PNG](21-active-hikes-overdue-party.png) |
| 22 | [Active hikes — Solo and unspecified parties](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-6296) | [PNG](22-active-hikes-solo-and-unspecified.png) |
| 23 | [Register a hike — Desktop scroll](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1017-7190) | [PNG](23-desktop-scroll.png) |
| 24 | [Register a hike — Complete a member](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1017-7449) | [PNG](24-complete-a-member.png) |

## Phone screens

| # | Figma frame | Export |
|---|---|---|
| P1 | [Register a hike — Party size not specified](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-8226) | [PNG](phone/01-party-size-not-specified.png) |
| P2 | [Register a hike — 1 person](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-8452) | [PNG](phone/02-one-person.png) |
| P3 | [Register a hike — Add a member](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-8701) | [PNG](phone/03-add-a-member.png) |
| P4 | [Register a hike — Multiple members](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-8998) | [PNG](phone/04-multiple-members.png) |
| P5 | [Register a hike — Member validation](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-9268) | [PNG](phone/05-member-validation.png) |
| P6 | [My hikes — Party members expanded](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-9577) | [PNG](phone/06-my-hikes-party-expanded.png) |
| P7 | [Active hikes — Party members expanded](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-9749) | [PNG](phone/07-active-hikes-party-expanded.png) |
| P8 | [My hikes — Party members collapsed](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-10024) | [PNG](phone/08-my-hikes-party-collapsed.png) |
| P9 | [Active hikes — Party members collapsed](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1015-10156) | [PNG](phone/09-active-hikes-party-collapsed.png) |
| P10 | [Register a hike — Sheet scroll](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1017-7341) | [PNG](phone/10-registration-sheet-scroll.png) |
| P11 | [Register a hike — 4 people](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1017-7893) | [PNG](phone/11-four-people.png) |

The prototype includes sample mode changes, editor opening and dismissal, field validation, party disclosures, and desktop and mobile scrolling. The counts and submitted states are represented by fixed examples. The native PNGs are full-frame exports at 1280 px on desktop and 390 px on phone.

## Team decisions

The hiker's profile supplies the first row and identifies the party contact. The two-mode selector keeps unknown size distinct from a known solo hike. The temporary draft is retained when changing modes and the UI tells the hiker which data will be submitted. The party summary is included in the existing confirmation email.

## Functionality left out

Member accounts, email fields, notes and emergency contacts are outside this flow. Emergency information and rescue actions belong to MH-25, and updates to a registered party are provisionally reserved for MH-27. The mockup covers the four existing surfaces and their design documentation.
