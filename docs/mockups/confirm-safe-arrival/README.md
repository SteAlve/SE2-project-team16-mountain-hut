# Confirm safe arrival mockup (MH-22)

Mockup for story **MH-22 Confirm safe arrival**, used by the hiker frontend and backend tasks and their tests.

> "As a hiker I want to mark my hike as safely completed so that the hut knows no follow-up action is required."
>
> Clarification: "It is also possible to declare completed a hike before it started, meaning that it has been cancelled."

Only the hiker's page changes: **My hikes** (from [MH-20](../register-a-hike/README.md)) splits the hikes into three tabs, **In progress**, **Planned** and **Finished**, and shows the status of each hike and one button to finish it. **End hike** finishes a hike in progress: a small dialog asks whether the hiker is **back safely** or **didn't leave** at all. **Cancel hike** finishes a hike that has not started yet, after a confirmation. The staff page [Active hikes](../active-hikes/README.md) (MH-21) is not changed.

**Figma (source of truth):** page *MH-22 Confirm safe arrival* in [Mountain Hut – Mockups (Team 16)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=922-126). Every element is an instance from the *Components* page. Most of them are already used by the [register a hike mockup](../register-a-hike/README.md): the hiker navbar with *My hikes*, button, alert, the planned route and the phone bars. This story adds:

- *Hike tabs*: the three tabs of My hikes, each with the number of hikes in it. Variants: `Tab` (In progress, Planned, Finished), the selected one. Text properties: the three counts. The selected tab is green with a thick line under it. The tabs share the width equally, also on a phone.
- *Hike card with status*: the hike card of MH-20 with a status and a footer. Variants: `Size` (Desktop, Phone) and `Status` (Planned, In progress, Completed, Cancelled). The status is a small label next to the destination (above it on a phone). The footer has one line of text and one button: *Cancel hike* for Planned, *End hike* for In progress. A cancelled hike has its destination crossed out. It is a separate component: the *Hike card* of MH-20 is not changed.
- *End hike option*: one choice of the *End your hike?* dialog, a large button with a title and a line under it. Variants: `Kind` (Back safely, Didn't leave) and `State` (Default, Saving, Disabled).
- *Dialog / Finish hike*: the dialog that finishes a hike. Variants: `Size` (Desktop, Phone), `Action` (End hike, Cancel) and `State` (End hike: Choose, Saving, Failed, Already finished; Cancel: Confirm, Saving, Failed, Already finished). It has the same layout as *Dialog / Log out*.

Same QUOTA brand, colours and fonts.

## Rules on these screens

Everything shown comes from the story or from the product owner's answers. Nothing from later stories.

| Source | Rule |
|---|---|
| Story MH-22 | The hiker marks the hike as safely completed, so that the hut knows that no follow-up action is required. |
| Story MH-22 (clarification) | A hike can also be declared completed before it starts: it means that it has been cancelled. |
| Product owner, [#53](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/53) | A hike is considered started at its planned departure time. A hiker who decides not to leave declares the hike finished with MH-22, even before it starts. |
| Product owner, [#64](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/64) | A hike starts and ends at the hut. *Back safely* means back at the hut. |
| Team decision (not yet confirmed by the product owner) | A hike has one of four statuses, worked out from its times and from the moment it was finished: **Planned** (departure not reached, not finished), **In progress** (departure passed, not finished), **Completed** (finished after its departure), **Cancelled** (finished before its departure). |
| Team decision (not yet confirmed by the product owner) | One button per hike: **Cancel hike** while it is Planned, **End hike** while it is In progress. Completed and Cancelled hikes have no button. |
| Team decision (not yet confirmed by the product owner) | **End hike** asks how it went, with two choices: **I'm back safely** (the main one) and **I didn't leave**. A hike counts as started at its departure time (#53), but a hiker may never set off (weather, illness, a change of plans): saying *I'm back* would not be true, so *I didn't leave* is there for them. Pressing a choice finishes the hike at once. |
| Team decision (not yet confirmed by the product owner) | Both choices and *Cancel hike* do the same thing on the server: they finish the hike. The server decides whether it is completed or cancelled from the time it receives the request, not from the button pressed. A hike finished after its departure time is **Completed**: also with *I didn't leave* (screen 11) and with a *Cancel hike* that arrives late (screen 10). |
| Team decision (not yet confirmed by the product owner) | Finishing a hike **cannot be undone**. A hiker who changes plans afterwards registers a new hike (MH-20). |
| Team decision (not yet confirmed by the product owner) | *My hikes* has three tabs: **In progress** (at most one hike, because two hikes of the same hiker cannot overlap, MH-20), **Planned** (by departure date) and **Finished** (completed and cancelled, by departure date, the most recent first; each one says when it was finished). The page opens on *In progress* if there is a hike in progress, otherwise on *Planned*. |
| Team decision (not yet confirmed by the product owner) | Only the hiker who registered the hike can finish it here. Finishing a hike for a hiker is the staff's story (MH-30). |
| Team decision (not yet confirmed by the product owner) | No email is sent when a hike is finished: the note on the page is the confirmation. |

## The flow

1. **My hikes** opens on the **In progress** tab (screen 1), with the hike in progress and its **End hike** button. The **Planned** tab (screen 2) lists the hikes to come, each with **Cancel hike**. The **Finished** tab (screen 3) lists the completed and cancelled hikes, with no buttons. Each tab shows how many hikes it has.
2. **End hike** opens the dialog **End your hike?** (screen 4) with two choices, one under the other: **I'm back safely** ("I went and I am back.") and **I didn't leave** ("I never set off."). Pressing a choice finishes the hike: there is no other confirmation. **Not now** closes the dialog and nothing changes.
3. While the request is sent, the choice pressed says *Saving…* and the rest of the dialog is disabled (state *Saving*).
4. After **I'm back safely**, the dialog closes, the page opens the **Finished** tab and a blue note says *Welcome back!* (screen 5). The hike is there as **Completed**, with the time it was marked. It leaves [Active hikes](../active-hikes/README.md) at the next refresh of that page.
5. After **I didn't leave**, the dialog closes, the page opens the **Finished** tab and a blue note says the hike is ended (screen 11). The hike is there as **Completed**, because its departure time had passed (#53).
6. **Cancel hike**, on the Planned tab, opens **Cancel this hike?** (screen 6). **Keep the hike** closes it, **Cancel hike** confirms (the button says *Cancelling…* while it is sent).
7. When it works, the page opens the **Finished** tab and a blue note says the hike is cancelled (screen 7). The hike is there as **Cancelled**, crossed out. A cancelled hike never shows on Active hikes and never raises the alerts of MH-24 and MH-26.
8. If something goes wrong, the hike is not changed. See [Errors](#errors).

## Errors

| # | When | What the hiker sees | What happens |
|---|---|---|---|
| 8 | The server answers with an error, or the network is down. | *End your hike?* stays open with a red note above the two choices: "Your hike is not ended yet: something went wrong on our side, try again." *Cancel this hike?* shows "Your hike is not cancelled yet: something went wrong on our side, try again." and its confirm button becomes **Try again**. | Nothing is saved: the hike stays In progress (or Planned) on the list. Pressing a choice again (or *Try again*) sends the request again; *Not now* / *Keep the hike* closes the dialog. |
| 9 | The hike was already finished, e.g. from the phone while this page was open on the computer (`409`). | The dialog shows a blue note, not a red one: "This hike is already finished (Sat 17 Jul · 15:12)." Only **Close** is left. For a cancelled hike: "This hike is already cancelled (…)". | Nothing changes: the hike was already finished. *Close* closes the dialog and reloads the list, where the hike is in the *Finished* tab. |
| 10 | *Cancel hike* is confirmed after the departure time, e.g. the dialog was opened at 07:29 and confirmed at 07:31 for a departure at 07:30. | No dialog error. The page opens the *Finished* tab and the blue note says: "Your hike to Passo Alpe Lunga had already started, so it is completed, not cancelled." | The hike is finished, as asked, but it had started: the server records it as **Completed**. |
| – | The hike does not exist or belongs to another hiker (`404`). | The red note of screen 8 with "This hike cannot be found. Reload the page." and only **Close**. | Nothing changes. It can happen only with a request built by hand: the page shows only the hiker's own hikes. |
| – | The hiker is no longer logged in (`401`). | The login page (login mockup, screen 4). | Nothing changes. After logging in, the hiker goes back to *My hikes*. |

A hike that is late (past its expected return) is still **In progress** and still has *End hike*: the hiker can always say they are back, or that they never left. The alerts for late hikers are MH-24 and MH-26.

## Screens

| # | Screen | Image |
|---|---|---|
| 1 | My hikes, In progress tab | ![My hikes, In progress tab](01-my-hikes.png) |
| 2 | Planned tab | ![Planned tab](02-planned-tab.png) |
| 3 | Finished tab | ![Finished tab](03-finished-tab.png) |
| 4 | End your hike? | ![End your hike?](04-end-your-hike.png) |
| 5 | Hike completed (I'm back safely) | ![Hike completed](05-hike-completed.png) |
| 6 | Cancel this hike? | ![Cancel this hike?](06-cancel-a-hike.png) |
| 7 | Hike cancelled | ![Hike cancelled](07-hike-cancelled.png) |
| 8 | Error: something went wrong | ![Something went wrong](08-something-went-wrong.png) |
| 9 | Error: the hike is already finished | ![Already finished](09-already-finished.png) |
| 10 | The hike started meanwhile: recorded as completed | ![The hike started meanwhile](10-hike-started-meanwhile.png) |
| 11 | Hike ended, the hiker did not leave | ![Hike ended, not left](11-hike-ended-not-left.png) |

### On a phone

This is the same website in a phone browser, not a separate app. Below 992 px (react-bootstrap `lg`) the layout changes as in [MH-20](../register-a-hike/README.md#on-a-phone), and:

- The three tabs share the width of the screen, as on a computer.
- In a hike card the status is above the destination, and the button is as wide as the card, under the footer text.
- The dialog stays a small dialog in the middle of the screen (not a sheet): it has only a title, a few lines and the choices.

| # | Screen | Image |
|---|---|---|
| 1 | My hikes, In progress tab | ![My hikes on a phone](phone/01-my-hikes.png) |
| 2 | End your hike? | ![End your hike? on a phone](phone/02-end-your-hike.png) |
| 3 | Hike completed | ![Hike completed on a phone](phone/03-hike-completed.png) |
| 4 | Error: something went wrong | ![Something went wrong on a phone](phone/04-something-went-wrong.png) |

The Planned and Finished tabs, the cancellation, *I didn't leave* and the other errors are the same as on a computer, with the *Phone* variants of the dialog.

## Fields and rules

### Hike card

| Part | Rule |
|---|---|
| Status | **PLANNED** (white with a border), **IN PROGRESS** (dark green), **COMPLETED** (light green), **CANCELLED** (grey, destination crossed out). |
| Footer, Planned | "Not leaving? Cancel the hike." Button **Cancel hike** (outline). |
| Footer, In progress | "Back, or never left? End the hike." Button **End hike** (primary). |
| Footer, Completed | "Completed on *Sat 17 Jul · 15:12*." No button. |
| Footer, Cancelled | "Cancelled on *Thu 15 Jul · 20:05*." No button. |
| The rest | The MH-20 card details and shared planned route, including *Hike destination* and the hut as *Return point*. |

### My hikes

| Part | Rule |
|---|---|
| Tabs | **In progress**, **Planned**, **Finished**, each with the number of its hikes. The selected tab is green and underlined. |
| First tab | *In progress* if there is a hike in progress, otherwise *Planned*. After a hike is finished (ended or cancelled), the page opens *Finished*, where the hike is shown with the blue note above it. |
| In progress | At most one hike: two hikes of the same hiker cannot overlap (MH-20). With none: "No hike in progress." |
| Planned | The hikes still to come, by departure date. With none: "No planned hikes." |
| Finished | Completed and cancelled hikes, by departure date, the most recent first. With none: "No finished hikes yet." |
| Subtitle | "Your hikes, by departure date." (as in MH-20) |
| Status | Worked out when the page loads. A planned hike whose departure passes while the page is open stays in *Planned*, with *Cancel hike*, until the page is reloaded; the server then decides (screen 10). |

### Dialog / Finish hike

| Action | State | Rule |
|---|---|---|
| End hike | Choose | Title, a short text with the destination, the two choices (*I'm back safely* filled, *I didn't leave* with a border), **Not now**. A choice finishes the hike at once. |
| End hike | Saving | The choice pressed says *Saving…*; the other choice and *Not now* are disabled. |
| End hike | Failed | Red note above the choices; the choices are active again. |
| Cancel | Confirm | Title, a short text with the destination and the departure, **Keep the hike** and **Cancel hike**. |
| Cancel | Saving | Both buttons disabled; *Cancelling…*. |
| Cancel | Failed | Red note above the buttons; the confirm button says **Try again**. |
| Both | Already finished | Blue note; only **Close**. |

## Texts and answers

| When | What the hiker sees |
|---|---|
| *Good to know* | All hikes must start and end at the hut. · Back from your hike? Press End hike. · Not leaving? Cancel the hike, or end it if it has started. · A finished hike cannot be reopened. · This helps the hut, but it does not replace rescue services. |
| End your hike? | **End your hike?** "Tell the hut how your hike to *Passo Alpe Lunga* went. This cannot be undone." Choices: **I'm back safely** "I went and I am back." · **I didn't leave** "I never set off." Button: *Not now*. |
| Cancel this hike? | **Cancel this hike?** "Your hike to *Cima Rossa* (*Sun 25 Jul · 06:30*) will be cancelled. This cannot be undone." Buttons: *Keep the hike*, *Cancel hike*. |
| Back safely | Blue note: "Welcome back! Your hike to *Passo Alpe Lunga* is completed." |
| Didn't leave | Blue note: "Your hike to *Passo Alpe Lunga* is ended." |
| Cancelled | Blue note: "Your hike to *Cima Rossa* is cancelled." |
| Started meanwhile | Blue note: "Your hike to *Passo Alpe Lunga* had already started, so it is completed, not cancelled." |
| Errors | See [Errors](#errors). |
| Style | Short sentences: one idea each, no explanations the hiker does not need. |
| Year | As in MH-20: a day in another year shows the year. |

## Left out on purpose

These belong to other stories or were not asked for:

- Finishing a hike by the staff, and any change on the staff page Active hikes (MH-30, MH-21).
- The alerts for hikes that are late or overdue (MH-24, MH-26).
- Updating the route or the expected return of a hike (MH-27). A hiker who changes plans during a hike should update it, not end it and register a new one.
- Reopening a finished hike, or deleting a hike.
- A status of its own for a hike ended with *I didn't leave*: it is *Completed*, as the PO counts a hike as started at its departure time (#53).
- An email when a hike is finished.
- Asking the hiker for anything when back (time of arrival, notes): the time of the request is the time of the arrival.

## Open questions

These are for the product owner. Until they are answered, the mockup follows the team decisions above.

- **Undo.** Can a hiker reopen a hike marked as completed or cancelled by mistake? The mockup says no and states it in the dialog.
- **Late finish.** A hiker who forgets and finishes the hike hours later: is the time of the click enough, or should the hiker say when they were back? The mockup uses the time of the click.
- **Cancel after the departure.** Is a hike finished after its departure time always *completed*, even when the hiker never left (e.g. cancels at 07:31 for a departure at 07:30)? The mockup records it as completed.
- **Finished hikes on My hikes.** Should they stay on the page, and for how long? The mockup keeps them all, in the *Finished* tab.
- **Email.** Should the hiker (or the hut) get an email when a hike is finished? The mockup sends none.

The days, times, hikes and names of the screens are examples. Sample data (hut, names, dates) is invented for the mockup. In the screens it is Saturday 17 July, 14:50 (15:12 in screens 5 and 9, 07:45 in screen 11).
