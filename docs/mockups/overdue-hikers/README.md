# Overdue hikers mockup (MH-24)

Mockup for story **MH-24 Identify overdue hikers**, used by the staff frontend and backend tasks and their tests.

> "As an employee I want to be alerted when a hiker has not checked in by the expected time so that I can assess the situation and initiate the appropriate safety procedure."

No new page. A **pop-up** warns the staff on whatever page they are on, [Active hikes](../active-hikes/README.md) marks the late hikes, and the warden gets an **email**.

**Figma (source of truth):** page *MH-24 Overdue hikers* in [Mountain Hut – Mockups (Team 16)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=945-196). The emails are on the page *Emails* ([emails mockup](../emails/README.md), emails 7 and 8). The screens reuse the staff navbar, the *Active hike card*, the buttons and the phone bars. This story adds two components, kept on the MH-24 page:

- *Dialog / Overdue hikers*: the pop-up, with a title, a line of text, the list of overdue hikers and the buttons.
- *Overdue alert row*: one hiker of the pop-up, with the name, the destination, the expected return time and the hours of delay.

Same QUOTA brand, colours and fonts.

## Rules on these screens

| Source | Rule |
|---|---|
| Story MH-24 | A hiker who does not record the end of the hike is considered missing 2 hours after the expected return time, and the system sends a notification. A new one is sent after each following hour until 6 hours are reached. |
| Story MH-24 | The notification is a pop-up on the web page of the app and an email to the warden. |
| Team decision (not yet confirmed by the product owner) | The 6 hours are counted from the expected return time: notifications at +2, +3, +4, +5 and +6 hours. |
| Team decision (not yet confirmed by the product owner) | The pop-up is shown to employees and the warden, on any page. Hikers never see it. |
| Team decision (not yet confirmed by the product owner) | **Close** affects only that browser. The same notification is not shown there twice; the next hour shows the pop-up again. |
| Team decision (not yet confirmed by the product owner) | Someone who logs in after a notification was raised still sees it, once. |
| Team decision (not yet confirmed by the product owner) | One dialog lists all the new notifications. Dialogs never stack. |
| Team decision (not yet confirmed by the product owner) | On Active hikes, a hike 2 hours or more late has a **red return box**, so the information stays after *Close*. |
| Team decision | The server checks the hikes with a periodic job, and the browser asks for the overdue hikes (polling). |
| Team decision | The browser asks at login and then every 5 minutes on the clock (:00, :05, :10…), because hike times are multiples of 5 minutes. |

## The flow

1. A hike is 2 hours past its expected return time and has not been ended. The pop-up **Overdue hiker** opens over the page the employee or the warden is on (screen 1), and the warden gets the email.
2. **Close** goes back to the page as it was, with what was typed in its fields. **View active hikes** opens the list.
3. With more than one hiker to report, the same dialog is titled **Overdue hikers** and lists them, the longest delay first (screen 2). A notification raised while it is open is added to it.
4. On Active hikes the late hikes keep the red return box with the hours of delay (screen 3).
5. Every hour the pop-up opens again with the new delay, until 6 hours (screen 4). After that there are no more notifications, and the hike stays on Active hikes, marked, until it is ended.
6. When the hiker ends the hike (MH-22), it leaves the list and the pop-up at the next check, and no more emails are sent.

## Screens

| # | Screen | Image |
|---|---|---|
| 1 | The pop-up on any page | ![The pop-up on any page](01-alert-on-any-page.png) |
| 2 | Several overdue hikers | ![Several overdue hikers](02-several-overdue-hikers.png) |
| 3 | Overdue hikes on Active hikes | ![Overdue hikes on Active hikes](03-overdue-on-active-hikes.png) |
| 4 | The last alert | ![The last alert](04-last-alert.png) |

### On a phone

The same website in a phone browser. The dialog is as wide as the screen allows (16 px on each side).

| # | Screen | Image |
|---|---|---|
| 1 | The pop-up | ![The pop-up on a phone](phone/01-overdue-pop-up.png) |
| 2 | Overdue hikes | ![Overdue hikes on a phone](phone/02-overdue-hikes.png) |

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

### Checks

| Part | Rule |
|---|---|
| When | At login, then every 5 minutes on the clock, a few seconds after the mark, so that the server has already recorded the notification. Also when the user comes back to the browser tab. |
| Active hikes | The list refreshes at the same moments. **Refresh** still updates it at once. |

### What changes on Active hikes (MH-21)

| Part | Rule |
|---|---|
| Late hike | From 2 hours of delay, the return box is red (`error-soft` background, `error` text) and its label *RETURN* becomes "*N* H LATE", up to "6 H LATE". |
| Order | Unchanged: by expected return time. |
| Automatic refresh | Every 5 minutes **on the clock**, no longer 5 minutes after the page was opened. |
| *Good to know* | One new line: "A red return time means 2 hours or more late." The line on the refresh becomes: "The list refreshes every 5 minutes (:00, :05, :10…). Use Refresh to update it now." |

## Texts and answers

| When | What the user sees |
|---|---|
| One new notification | The dialog **Overdue hiker**. |
| Several new notifications | The dialog **Overdue hikers**. |
| No new notification | Nothing. |
| A check fails | No message from the pop-up; the next check tries again. |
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
- **Active hikes.** Should overdue hikes also be highlighted in the list?
- **Hikes more than 6 hours late.** Should someone who logs in later, even days later, still get the pop-up for them?
- **Several overdue hikers.** One email per hiker, or one summary email?
- **Content of the email.** What must it contain? For example, is the hiker's phone number needed?
- **Safe after an alert.** If the hiker ends the hike after some notifications, should the warden be told?

The names, hikes, days and times of the screens are examples. Sample data is invented for the mockup.
