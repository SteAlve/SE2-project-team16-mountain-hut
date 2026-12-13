# Overdue hikers mockup (MH-24)

Mockup for story **MH-24 Identify overdue hikers**, used by the staff frontend and backend tasks and their tests.

> "As an employee I want to be alerted when a hiker has not checked in by the expected time so that I can assess the situation and initiate the appropriate safety procedure."

No new page. A **pop-up** warns the staff on whatever page they are on, [Active hikes](../active-hikes/README.md) shows the state of each hike with a colour and a badge, and the warden gets an **email**. When the hiker comes back, a second pop-up and a second email tell the staff that the emergency is solved.

**Figma (source of truth):** page *MH-24 Overdue hikers* in [Mountain Hut – Mockups (Team 16)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=945-196). The emails are on the page *Emails* ([emails mockup](../emails/README.md), emails 7, 8 and 9). The screens reuse the staff navbar, the *Active hike card*, the buttons and the phone bars. This story adds four components, on the *Components* page:

- *Dialog / Overdue hikers*: the pop-up, with a title, a line of text, the list of overdue hikers and the buttons.
- *Dialog / Hiker returned*: the pop-up that tells the staff that the hiker is back. Same layout as the other one, with a green row.
- *Overdue alert row*: one hiker of the pop-up, with the name, the destination, the expected return time and the hours of delay.
- *Status badge*: the pill next to the name of a hike on Active hikes. Variants: `State` (Overdue, Late, On time).

Same QUOTA brand and fonts. The three states use the colours of the occupancy mockup ([MH-12](../occupancy/README.md)): green, yellow and red, each with its soft background.

## Rules on these screens

| Source | Rule |
|---|---|
| Story MH-24 | A hiker who does not record the end of the hike is considered missing 2 hours after the expected return time, and the system sends a notification. A new one is sent after each following hour until 6 hours are reached. |
| Story MH-24 | The notification is a pop-up on the web page of the app and an email to the warden. |
| Product owner, [#52](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/52) | If the server is unavailable or unreachable, a single notification is enough when it is available again, instead of all the missed ones. |
| Product owner, [#64](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/64) | The start and the end of a hike are at the hut. In the screens, every hike starts at *Rifugio Alpe Lunga*, and the destination is the point the hike reaches before coming back to the hut. |
| Product owner, [#69](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/69) | If the hiker marks a safe arrival after the 2 hours have passed and the warden was notified: the notifications stop, the hike disappears from the list of active hikes, the system sends a "hiker returned" email to the warden and shows a pop-up to the staff, to let them know that the emergency is solved and they can stop any safety procedure they have started. |
| Team decision (not yet confirmed by the product owner) | The 6 hours are counted from the expected return time: notifications at +2, +3, +4, +5 and +6 hours. |
| Team decision (not yet confirmed by the product owner) | The pop-up is shown to employees and the warden, on any page. Hikers never see it. |
| Team decision (not yet confirmed by the product owner) | **Close** affects only that browser. The same notification is not shown there twice; the next hour shows the pop-up again. |
| Team decision (not yet confirmed by the product owner) | Someone who logs in after a notification was raised still sees it, once. |
| Team decision (not yet confirmed by the product owner) | One dialog lists all the new notifications. Dialogs never stack. |
| Team decision (not yet confirmed by the product owner) | On Active hikes every hike has one of three states, shown with a colour and a badge, so the information stays after *Close*: **On time** (green), **Late** (yellow, past the expected return time for less than 2 hours) and **Overdue** (red, 2 hours or more). |
| Team decision | The server checks the hikes with a periodic job, and the browser asks for the overdue hikes (polling). |
| Team decision | The browser asks at login and then every 5 minutes on the clock (:00, :05, :10…), because hike times are multiples of 5 minutes. |

## The flow

1. A hike is 2 hours past its expected return time and has not been ended. The pop-up **Overdue hiker** opens over the page the employee or the warden is on, here *Slots & tables* (screen 1), and the warden gets the email.
2. **Close** goes back to the page as it was, with what was typed in its fields. **View active hikes** opens the list.
3. With more than one hiker to report, the same dialog is titled **Overdue hikers** and lists them, the longest delay first (screen 2). A notification raised while it is open is added to it.
4. On Active hikes each hike shows its state with a coloured card, the badge and the colour of the return box: green *On time*, yellow *Late*, red *Overdue* (screen 3).
5. Every hour the pop-up opens again with the new delay, until 6 hours (screen 4). After that there are no more notifications, and the hike stays on Active hikes, marked, until it is ended.
6. When the hiker ends the hike (MH-22), the alerts stop and the hike leaves Active hikes at the next check. The pop-up **Hiker returned** opens for the staff (screen 5) and the warden gets the email *Hiker returned*. No more alert emails are sent. The pop-up is shown only if there were alerts for that hike: a hiker who is back before the 2 hours causes nothing.
7. If the server was unavailable for some hours, it sends one notification when it is back, with the current delay, not one for every missed hour (#52).

## Screens

| # | Screen | Image |
|---|---|---|
| 1 | The pop-up on any page | ![The pop-up on any page](01-alert-on-any-page.png) |
| 2 | Several overdue hikers | ![Several overdue hikers](02-several-overdue-hikers.png) |
| 3 | The three states on Active hikes | ![The three states on Active hikes](03-overdue-on-active-hikes.png) |
| 4 | The last alert | ![The last alert](04-last-alert.png) |
| 5 | The hiker returned | ![The hiker returned](05-hiker-returned.png) |

### On a phone

The same website in a phone browser. The dialog is as wide as the screen allows (16 px on each side). Screen 1 is on *Slots & tables*. On screen 2 the name and the badge go on a second line when they do not fit.

| # | Screen | Image |
|---|---|---|
| 1 | The pop-up | ![The pop-up on a phone](phone/01-overdue-pop-up.png) |
| 2 | The three states on Active hikes | ![The three states on a phone](phone/02-overdue-hikes.png) |
| 3 | The hiker returned | ![The hiker returned on a phone](phone/03-hiker-returned.png) |

## Fields and rules

### Pop-up

| Part | Rule |
|---|---|
| Title | **Overdue hiker** with one hiker, **Overdue hikers** with more. |
| Text | Not back 2 hours or more after the expected time. |
| Row | The name of the hiker; under it the destination and "back by *HH:MM*", the expected return time; on the right "*N* h late". At 6 hours: "6 h · last alert". |
| Order | The longest delay first. |
| Delay | Whole hours past the expected return time, from 2 to 6. |
| Close | Closes the dialog. |
| View active hikes | Closes the dialog and opens Active hikes. Not shown when the user is already there. |

### Pop-up *Hiker returned*

| Part | Rule |
|---|---|
| When | The hiker ends a hike (MH-22) that had at least one alert. It opens at the first check after that, like the alerts. |
| Title | **Hiker returned**. |
| Text | The emergency is solved: you can stop any safety procedure you have started. |
| Row | As in the other pop-up, in green: the name, the destination and "back at *HH:MM*", the time the hiker ended the hike; on the right the label *Safe*. With several hikers, one row each. |
| Close | Closes the dialog. Only in that browser, like the alerts. |
| After it | The hike is no longer on Active hikes (screen 5) and no more alerts or emails are sent for it. |

### Checks

| Part | Rule |
|---|---|
| When | At login, then every 5 minutes on the clock, a few seconds after the mark, so that the server has already recorded the notification. Also when the user comes back to the browser tab. |
| Active hikes | The list refreshes at the same moments. **Refresh** still updates it at once. |

### What changes on Active hikes (MH-21)

Nothing is removed from the page: the cards, the planned route, the order and the buttons are those of the [Active hikes mockup](../active-hikes/README.md). Each card gets the colour and the badge of its state.

| State | When | Badge | Card | Return box |
|---|---|---|---|---|
| On time (green) | The expected return time has not passed. | **On time**, with a check mark. | `free-soft` background, `free` outline. | `free-soft` background, `free` text, label *ON TIME*. |
| Late (yellow) | The expected return time has passed, for less than 2 hours. | **Late**, with a clock. | `partial-soft` background, `partial` outline. | `partial-soft` background, `partial` text, label *LATE* (under 1 hour) or *N H LATE*. |
| Overdue (red) | 2 hours or more past the expected return time. | **Overdue**, with a warning sign. | `full-soft` background, `full` outline. | `full-soft` background, `full` text, label *N H LATE*, up to *6 H LATE*. |

| Part | Rule |
|---|---|
| Colours | The same as the occupancy mockup ([MH-12](../occupancy/README.md)): `free-soft` #E4F2E7 and `free` #1F6B3B, `partial-soft` #FCF1D3 and `partial` #855800, `full-soft` #FBE6E4 and `full` #A3271E. |
| Badge | A pill next to the name of the hiker: the colour of the state as background, white bold text 14 px and a 14 px icon. It is the *Status badge* component. |
| Card | The soft colour as background (at 55%), a 1.5 px outline of the strong colour. Inside, the colours of the text do not change, except the return box. |
| Order | Unchanged: by expected return time. |
| Automatic refresh | Every 5 minutes **on the clock**, no longer 5 minutes after the page was opened. |
| *Good to know* | Two new lines: "Green: on time. Yellow: late. Red: overdue, 2 hours or more late." and "A hike starts and ends at the hut. The destination is the point it reaches." The line on the refresh becomes: "The list refreshes every 5 minutes (:00, :05, :10…). Use Refresh to update it now." |

The three states depend only on the clock and on the expected return time of each hike. The badge and the colours also help who is colour blind: the text and the icon say the same as the colour.

## Texts and answers

| When | What the user sees |
|---|---|
| One new notification | The dialog **Overdue hiker**. |
| Several new notifications | The dialog **Overdue hikers**. |
| No new notification | Nothing. |
| A hiker returns after the alerts | The dialog **Hiker returned**, with the text above. |
| A check fails | No message from the pop-up; the next check tries again. |
| The server was unavailable | One pop-up when it is back, with the current delay of each hike. |
| Hiker logged in | No pop-up. |

## Left out on purpose

- Stopping or acknowledging the notifications of a hike.
- Notifications outside the web page (browser or phone notifications).
- The emergency details of a party (MH-23, MH-25) and the hiker's phone number.
- Ending a hike for the hiker (MH-30).
- The notifications of late hikers of MH-26.

## Open questions

These are for the product owner. Until they are answered, the mockup follows the team decisions above.

- **The 6-hour limit.** Is it counted from the expected return time, so notifications are sent at +2, +3, +4, +5 and +6 hours?
- **Who sees the pop-up.** All employees and the warden? If one of them closes it, should it stay for the others?
- **Late logins.** Should an employee who logs in after the notification was raised still see it?
- **Stopping the notifications.** Can someone stop them, for example after having contacted the hiker?
- **Active hikes.** Should hikes be marked on the list with the three states (on time, late, overdue)? The team asks for it, but the story does not.
- **Hikes more than 6 hours late.** Should someone who logs in later, even days later, still get the pop-up for them?
- **Several overdue hikers.** One email per hiker, or one summary email?
- **Who sees *Hiker returned*.** Same people as the alerts (employees and the warden)? Does it stay for the others when one of them closes it?
- **Content of the email.** What must it contain? For example, is the hiker's phone number needed?

## MH-24 integration

Reuse the [MH-21 planned route](../active-hikes/README.md) on overdue cards, with *Hike destination* followed by the hut as *Return point*. Apply the route row changes in [email mockups 7–9](../emails/README.md) when integrating MH-24.

The names, hikes, days and times of the screens are examples. Sample data is invented for the mockup.
