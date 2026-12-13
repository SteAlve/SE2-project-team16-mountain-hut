# Emails mockup (MH-03, MH-06, MH-07, MH-08, MH-11, MH-20, MH-23, MH-24)

Mockup of the emails QUOTA sends:

- **Booking confirmation** (MH-03). The server already sends it.
- **Password reset.** The MH-07 clarifications say that "the hiker can recover their password via email".
- **Booking changed** (MH-06). Sent when a change to a booking is saved.
- **Booking cancelled** (MH-08). Sent when the hiker confirms the cancellation.
- **Hiker account** (MH-07). When an employee adds a hiker with a full profile, the server sends the generated password to the hiker with this email and shows it once to the employee in the account-created confirmation.
- **Hike registered** (MH-20, MH-23). Sent when a hiker registers a hike, including its optional party size.
- **Overdue hiker** (MH-24). Sent to the warden when a hiker has not ended a hike in time. - **Hiker returned** (MH-24). Sent to the warden when the hiker ends a hike after the alerts started.

The other emails go to the hiker.

All use the same layout.

**Figma (source of truth):** page *Emails* (all the emails, from MH-03 to MH-24) in [Mountain Hut – Mockups (Team 16)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=406-877). The emails use three components from the *Components* page:

- **Email / Header:** the pine band with the trail blaze, the QUOTA wordmark and the hut.
- **Email / Row:** a detail line, with the label on the left and the value on the right.
- **Email / Menu:** the menu of the time (MH-11), formatted, with a note under it.

Each email is shown inside a generic email app: subject, sender, recipient. The app around it is not part of the design. Only the white card is what QUOTA sends.

## Rules on these emails

| Source | Rule |
|---|---|
| MH-03, [#24](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/24) | The confirmation has the booking reference, name, date, time and party size. Table numbers are left out on purpose. |
| MH-05 | When the booking has dietary needs, the confirmation lists them after the rows (see [Dietary needs](#dietary-needs-mh-05)). |
| MH-11, team decision | The confirmation and the email of a changed booking have the menu of the time, when the hut has written it (see [The menu of the time](#the-menu-of-the-time-mh-11)). The cancellation has no menu. |
| MH-06, team decision confirmed by the product owner | A saved change to a booking (day, time, party size or dietary needs) is emailed to the hiker, with the new details of the booking. A failed change sends no email ([hiker booking page mockup](../hiker-booking-page/README.md)). |
| MH-08, team decision confirmed by the product owner | A confirmed cancellation is emailed to the hiker, who can cancel at any time. |
| MH-07 | The hiker can recover the password by email. The email has a link to *Choose a new password* ([login mockup](../login/README.md), screen 12). |
| Product owner, [#44](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/44) | The reset link works for 24 hours. |
| Login, screen 11 | A reset email is sent only if the email has an account. The page answers the same in both cases, so nobody can find out which emails are registered. |
| MH-07, team decision | When an employee adds a hiker with a full profile, the server generates the password, sends it with the hiker account email and returns it once to the creating staff member for the account-created confirmation. The server keeps only its hash after creation. |
| MH-20, team decision | A registered hike is emailed to the hiker with its route and times. A refused registration sends no email ([register a hike mockup](../register-a-hike/README.md)). |
| Product owner, [#64](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/64) | Registrations start and end at the hut. Email 6 and the overdue alerts show both locations and label the goal *Hike destination*. |
| MH-23, team decision | The existing hike registration email includes Party size immediately below Name, in both HTML and plain text: 1 person, N people or Not specified. The email does not include additional members' names, phone numbers or the identified-member counter. A party-only update sends no new email ([party members mockup](../party-members/README.md)). |
| Story MH-24 | A hike not ended 2 hours after its expected return time raises a notification, then a new one every hour until 6 hours. Each notification is a pop-up on the web page and an email to the warden ([overdue hikers mockup](../overdue-hikers/README.md)). |
| Product owner, [#69](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/69) | If the hiker marks a safe arrival after the 2 hours and the warden was notified, the alerts stop and the system sends a "hiker returned" email to the warden, besides the pop-up for the staff. |
| MH-24, team decision (not yet confirmed by the product owner) | The hours are counted from the expected return time (+2, +3, +4, +5, +6). One email per hiker per notification. A failed email is sent again at the next check. If the server was unavailable, a single email is sent when it is back, not one for each missed hour (product owner, [#52](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/issues/52)). |
| Server | Sender: `QUOTA <no-reply@quota.example>` (`MAIL_FROM` in `server/src/config.js`). Every email has an HTML version, with tables and inline styles because that is what email apps support, and a plain text version for the apps that do not show HTML. |

## How they look

The emails share one layout, and the confirmation already uses it in [`server/src/domain/bookingConfirmation.js`](../../../server/src/domain/bookingConfirmation.js):

- **Background:** `mist` (#EEF2EF), with 32 px of space above and below and 16 px on the sides.
- **Card:** white, at most **520 px** wide, with rounded corners (8 px). On a phone it takes the full width minus 16 px on each side.
- **Header:** `pine` (#1D4A3A) with 28/32 px padding.
  - The trail blaze: three bars of 28 × 6 px, red, white, red.
  - **QUOTA** in white, bold, 22 px, letter spacing 4 px.
  - RIFUGIO ALPE LUNGA · 2.450 M in `on-dark-muted` (#9DB3A9), 12 px.
- **Body:** 32 px padding.
  - Title in bold, 26 px, `ink`.
  - Text 15 px, `stone`, line height 22 px.
  - Detail lines: label 14 px `stone`, value 15 px bold `ink`, with a 1 px `line` (#D8DFDA) border on top and 12 px above and below.
- **Font:** Helvetica, Arial, sans-serif, the fonts every email app has. Figma does not have them, so the mockup uses Inter, which looks very close. The password of email 5 is in a monospace font (Menlo, Consolas); the mockup uses IBM Plex Mono.

## Emails

| # | Email | Image |
|---|---|---|
| 1 | Booking confirmation | ![Booking confirmation](01-booking-confirmation.png) |
| 2 | Password reset | ![Password reset](02-password-reset.png) |
| 3 | Booking changed | ![Booking changed](03-booking-changed.png) |
| 4 | Booking cancelled | ![Booking cancelled](04-booking-cancelled.png) |
| 5 | Hiker account | ![Hiker account](05-hiker-account.png) |
| 6 | Hike registered | ![Hike registered](06-hike-registered.png) |
| 7 | Overdue hiker | ![Overdue hiker](07-overdue-hiker.png) |
| 8 | Overdue hiker, last alert | ![Overdue hiker, last alert](08-overdue-hiker-last-alert.png) |
| 9 | Hiker returned | ![Hiker returned](09-hiker-returned.png) |

### On a phone

| # | Email | Image |
|---|---|---|
| 1 | Booking confirmation | ![Booking confirmation on a phone](phone/01-booking-confirmation.png) |
| 2 | Password reset | ![Password reset on a phone](phone/02-password-reset.png) |
| 3 | Booking changed | ![Booking changed on a phone](phone/03-booking-changed.png) |
| 4 | Booking cancelled | ![Booking cancelled on a phone](phone/04-booking-cancelled.png) |
| 5 | Hiker account | ![Hiker account on a phone](phone/05-hiker-account.png) |
| 6 | Hike registered | ![Hike registered on a phone](phone/06-hike-registered.png) |
| 7 | Overdue hiker | ![Overdue hiker on a phone](phone/07-overdue-hiker.png) |
| 8 | Overdue hiker, last alert | ![Overdue hiker, last alert on a phone](phone/08-overdue-hiker-last-alert.png) |
| 9 | Hiker returned | ![Hiker returned on a phone](phone/09-hiker-returned.png) |

Some emails are longer, so their screens are taller: 1280 × 997 and 390 × 1043 for the confirmation (1), 1280 × 1191 and 390 × 1312 for the changed-booking email (3), 1280 × 840 and 390 × 888 for the hiker account email (5). The cancelled-booking email (4) is 1280 × 820 and 390 × 900. The hike email (6) is 1280 × 1084 and 390 × 1206. The overdue hiker emails (7 and 8) are 1280 × 1020 and 390 × 1127. The hiker returned email (9) is 1280 × 762 and 390 × 857.

## 1. Booking confirmation (MH-03)

It is sent when a booking is saved. The mockup is the email the server sends for a booking without dietary needs, at a time with a menu: the same texts, rows, colours and sizes.

It is also sent for a reservation entered by an employee ([MH-07](../reservation-for-a-hiker/README.md)), at *Save reservation*, when the hiker has an email. A new hiker with a full profile has already had the hiker account email (email 5) at *Add hiker*. A temporary hiker has no email, so no email is sent.

**Subject:** `Your table is booked (QUOTA-00042)`

**HTML:**

| Part | Text |
|---|---|
| Title | Your table is booked |
| Text | Hello *first name last name*, here are the details of your booking. |
| Rows | Booking reference: `QUOTA-` + the booking id in 5 digits · Name · Date (*17 July 2027*) · Time (*13:00–14:00*) · Party size |
| End | See you at the hut! |

**Plain text** (as the server writes it):

```
Hello Giulia Rossi,

Your table is booked. These are the details:

Booking reference: QUOTA-00042
Name: Giulia Rossi
Date: 17 July 2027
Time: 13:00–14:00
Party size: 4

Menu:
Lunch
- Barley soup with speck
- Polenta with
  - venison stew
  - porcini mushrooms (vegetarian)
- Apple strudel

The menu can still change: the latest one is in My bookings.

See you at the hut!
```

### Dietary needs (MH-05)

The MH-05 backend is on `dev`: when the booking has dietary needs, the confirmation lists them after the rows, before the menu and "See you at the hut!". Guests with exactly the same needs are shown once, with how many they are, as on the *Table booked* screen of MH-05. A booking without needs has no such part, as in the images above.

**HTML:**

| Part | Text |
|---|---|
| Title | **Dietary needs**: bold, 16 px, `ink`, with 24 px above and 8 px below. |
| One line per group | A 1 px `line` border on top. On the left, how many guests (*1 guest*, *2 guests*): 14 px, `stone`. On the right, each part on its own line, 14 px: "Allergies: *…*" in bold `blaze` red, then "Diet: *…*" in `ink`, then the other requests between quotes, in italic `stone`. Allergies come first, because the kitchen reads them first. |

**Plain text:**

```
Party size: 4

Dietary needs:
- 2 guests: Allergies: Peanuts · Diet: Vegan
- 1 guest: Diet: Vegetarian · "No onions, please"

See you at the hut!
```

### The menu of the time (MH-11)

When the hut has written the menu of the time, the confirmation has it after the rows and the dietary needs, before "See you at the hut!". A booking whose time has no menu yet has no such part. The menu is the one of the moment the email is sent: the hut can still change it, and then no email is sent, so a note says where the latest one is.

**HTML:**

| Part | Text |
|---|---|
| Title | **Menu**: bold, 16 px, `ink`, with 24 px above and 8 px below. |
| Menu | Under a 1 px `line` border, the menu as the staff wrote it: 14 px, `ink`, with bold, italic, `•` for an item and `◦` for a sub-item, in `stone`. The marks are text in a column of their own, because email apps do not all draw lists in the same way. |
| Note | The menu can still change: the latest one is in My bookings. 13 px, `stone`. |

**Plain text:** the title *Menu:*, the lines of the menu without bold and italic (an item starts with `- `, a sub-item with two spaces and `- `), an empty line and the note, as above.

The staff types the menu: it is escaped in the HTML, like the name.

## 2. Password reset (MH-07)

*Send the link* on the *Forgot password?* page sends this email ([login mockup](../login/README.md), screens 10–11). It is sent only if the email has an account.

**Subject:** `Choose a new password for QUOTA`

**HTML:**

| Part | Text |
|---|---|
| Title | Choose a new password |
| Text | Hello *first name last name*, we received a request to reset the password of your QUOTA account. Use the button to choose a new one. |
| Button | **Choose a new password**: pine, white bold text 15 px, 14/24 px padding, 6 px corners. It opens the link. |
| Link | If the button does not work, copy this link into your browser: *the full link*, underlined, in `pine`, 13 px. |
| Note | Under a line: "Did not ask for it? You can ignore this email: your password stays the same. The link works for 24 hours, and only once." 13 px, `stone`. |

**Plain text:**

```
Hello Giulia Rossi,

We received a request to reset the password of your QUOTA account.
To choose a new one, open this link:

https://quota.example/reset-password?token=…

Did not ask for it? You can ignore this email: your password stays the same.
The link works for 24 hours, and only once.
```

**The link** opens *Choose a new password* (login screen 12). It stops working in three cases:

- it is more than 24 hours old;
- it was already used;
- a newer link was asked for.

The page cannot check the link before the form, so it finds out at *Save password*, when the server refuses it. Then it shows *This link no longer works* (login screen 13).

The name comes from the account. Like in the confirmation, it is escaped in the HTML, because the hiker typed it.

## 3. Booking changed (MH-06)

*Save changes* in the *Change your booking* dialog sends this email when the change is saved ([hiker booking page mockup](../hiker-booking-page/README.md), screens 4, 7 and 8). It leaves for every saved change: day, time, party size or dietary needs. It has the same layout, sender and colours as the confirmation. A change that fails (no seats, past the 48 hours) sends no email, and the old booking stays as it is.

The details are the new ones: they replace those of the earlier emails of the same booking. The booking reference does not change.

**Subject:** `Your booking has changed (QUOTA-00042)`

**HTML:**

| Part | Text |
|---|---|
| Title | Your booking has changed |
| Text | Hello *first name last name*, here are the new details of your booking. These details replace the ones of the earlier emails for booking *QUOTA-00042*. |
| Rows | Booking reference · Name · Date · Time · Party size, as in the confirmation, then **Changed on** (*14 July 2027, 11:20*) |
| Dietary needs | When the booking has dietary needs, the same part as in the confirmation ([Dietary needs](#dietary-needs-mh-05)): the title, then one line per group of guests. A booking without needs has no such part. |
| Menu | When the hut has written the menu of the new time, the same part as in the confirmation ([The menu of the time](#the-menu-of-the-time-mh-11)). |
| End | See you at the hut! |

**Plain text:**

```
Hello Giulia Rossi,

Your booking has changed. These are the new details, and they replace the ones of the earlier emails:

Booking reference: QUOTA-00042
Name: Giulia Rossi
Date: 17 July 2027
Time: 13:00–14:00
Party size: 6
Changed on: 14 July 2027, 11:20

Dietary needs:
- 1 guest: Allergies: Peanuts · Diet: Vegan

Menu:
Lunch
- Barley soup with speck
- Polenta with
  - venison stew
  - porcini mushrooms (vegetarian)
- Apple strudel

The menu can still change: the latest one is in My bookings.

See you at the hut!
```

## 4. Booking cancelled (MH-08)

Confirming in the *Cancel this booking?* dialog sends this email ([hiker booking page mockup](../hiker-booking-page/README.md), screens 9 and 10). The hiker can cancel at any time, so it has no deadline. It has the same layout, sender and colours as the other emails.

The rows are those of the booking that was cancelled. There are no dietary needs and no menu in it: the booking no longer exists.

**Subject:** `Your booking has been cancelled (QUOTA-00042)`

**HTML:**

| Part | Text |
|---|---|
| Title | Your booking has been cancelled |
| Text | Hello *first name last name*, your booking *QUOTA-00042* has been cancelled. The seats are free again for other guests. |
| Rows | Booking reference · Name · Date · Time · Party size of the cancelled booking, then **Cancelled on** (*14 July 2027, 11:32*) |
| End | We hope to see you at the hut another time. |

**Plain text:**

```
Hello Giulia Rossi,

Your booking QUOTA-00042 has been cancelled. The seats are free again for other guests.

Booking reference: QUOTA-00042
Name: Giulia Rossi
Date: 17 July 2027
Time: 13:00–14:00
Party size: 4
Cancelled on: 14 July 2027, 11:32

We hope to see you at the hut another time.
```

## 5. Hiker account (MH-07)

*Add hiker* in the *New hiker* dialog, with a full profile, sends this email ([reservation for a hiker mockup](../reservation-for-a-hiker/README.md), screen 5). It leaves when the account is created, before the reservation is saved; the booking confirmation (email 1) follows at *Save reservation*. If it cannot be sent, the account exists all the same, and the hiker can choose a password with *Forgot password?* (email 2).

The texts are those of `server/src/domain/hikerAccountEmail.js` in the MH-07 backend (PR #93).

**Subject:** `Your QUOTA account`

**HTML:**

| Part | Text |
|---|---|
| Title | Your account is ready |
| Text | Hello *first name last name*, the team of the hut has made a QUOTA account for you, so you can book your tables on the website. |
| Rows | Email · Password. The password is in a monospace font, so every character is easy to read and type. |
| Text | The first time you log in you will be asked to choose your own password. |
| Button | **Log in**: the same button as in email 2. It opens the login page. |
| Text | If you have lost this email, use **Forgot password?** on the login page to choose a new password. |
| End | See you at the hut! |

**Plain text:**

```
Hello Luca Bianchi,

The team of the hut has made a QUOTA account for you, so you can book your tables on the website.

Email: luca.bianchi@mail.it
Password: k7mp-x4wn-r9ht

The first time you log in you will be asked to choose your own password.
Log in: https://quota.example/login

If you have lost this email, use "Forgot password?" on the login page to choose a new password.

See you at the hut!
```

**The password** is generated by the server: 12 lowercase letters and digits in three groups of four, without the characters that look alike (0 and o, 1, l and i). The hiker must change it at the first login (login screen 15). Like the name, it is escaped in the HTML.

## 6. Hike registered (MH-20, MH-23)

*Register hike* in the *Check your hike* dialog sends this email when the hike is saved ([party members mockup](../party-members/README.md)). This is the existing [MH-20 hike registration confirmation](../register-a-hike/README.md), extended by MH-23. It has the same layout, sender and colours as the other emails. A refused registration (missing information, overlap with another hike) sends no email.

**Subject:** `Your hike is registered: Passo Alpe Lunga` (the destination)

**HTML:**

| Part | Text |
|---|---|
| Title | Your hike is registered |
| Text | Hello *first name last name*, here are the details of the hike you registered. |
| Rows | Name · **Party size** (*4 people*) · **Starting point** (*Rifugio Alpe Lunga*) · **Hike destination** · **Return to** (*Rifugio Alpe Lunga*) · **Route** · **Departure** (*17 July 2027, 07:30*) · **Expected return** (*17 July 2027, 17:00*) · **Registered on** (*14 July 2027, 11:20*) |
| Passage points | When the hike has passage points: the title **Passage points** (as **Dietary needs** in the confirmation, [Dietary needs](#dietary-needs-mh-05)), then one row *In order* with the points, each on its own line, in the order of the route. A hike without passage points has no such part. |
| End | Have a good hike! |

**Party size (MH-23):** the row is always present immediately below Name. It displays `1 person` for an explicitly specified solo hike, `N people` for a specified group (including the registering hiker), or `Not specified` if the total is unknown. The number of identified members does not replace the total. The email does not include additional members' names or phone numbers. This addition and the decision not to send a new email for a party-only update are team design choices. The email is a snapshot of the details at registration, not a live view of later edits.

**Plain text** (mockup with the MH-23 addition):

```
Hello Giulia Rossi,

Your hike is registered. These are the details:

Name: Giulia Rossi
Party size: 4 people
Starting point: Rifugio Alpe Lunga
Hike destination: Passo Alpe Lunga
Return to: Rifugio Alpe Lunga
Route: Ridge path, then down the south valley
Departure: 17 July 2027, 07:30
Expected return: 17 July 2027, 17:00
Registered on: 14 July 2027, 11:20

Passage points, in order:
- Colle Basso
- Pian dei Fiori

Have a good hike!
```

Both formats show the hut as **Starting point** and **Return to** when the saved start is null. A legacy hike shows its recorded **Starting point** and omits **Return to**. Its **Expected return** time is still shown. Escape the account name and the recorded start, destination, route and passage points in HTML.

The Figma exports preview the optional MH-23 **Party size** row after **Name**. Add that row in HTML and plain text when MH-23 supplies it. Keep party member names and phone numbers private.

## 7. Overdue hiker (MH-24)

It is sent to the warden 2 hours after the expected return time of a hike that has not been ended, then every hour until 6 hours: at most five emails for one hike. Each email leaves together with the pop-up of the web page ([overdue hikers mockup](../overdue-hikers/README.md)). Once the hike is ended (MH-22), no more emails are sent. It has the same layout, sender and colours as the other emails. Images 7 and 8 are the same email: image 8 is the last one, at 6 hours.

**Subject:** `Overdue hiker: Luca Bianchi (2 h late)`; at 6 hours `Last alert: Luca Bianchi (6 h late)`

**HTML:**

| Part | Text |
|---|---|
| Title | *first name last name* is *N* hours late |
| Text | The hike has not been marked as ended. |
| Rows | Hiker · **Starting point** (*Rifugio Alpe Lunga*) · **Hike destination** · **Return to** (*Rifugio Alpe Lunga*) · **Route** · **Departure** (*17 July 2027, 08:00*) · **Expected return** (*17 July 2027, 15:30*) |
| Passage points | As in the hike email (email 6): the title, then one row *In order*. A hike without passage points has no such part. |
| End | At 2, 3, 4 and 5 hours: "Next alert in 1 hour if the hike is still open." At 6 hours: "This is the last alert for this hike." |

**Plain text:**

```
Luca Bianchi is 2 hours late.

The hike has not been marked as ended.

Hiker: Luca Bianchi
Starting point: Rifugio Alpe Lunga
Hike destination: Lago Chiaretto
Return to: Rifugio Alpe Lunga
Route: Via the Chiaretto lake
Departure: 17 July 2027, 08:00
Expected return: 17 July 2027, 15:30

Passage points, in order:
- Colle Basso

Next alert in 1 hour if the hike is still open.
```

The name comes from the account and the other texts are typed by the hiker: they are escaped in the HTML, as in the hike email.

## 9. Hiker returned (MH-24)

It is sent to the warden when a hiker ends a hike (MH-22) after the alerts of email 7 started, so that the warden can stop any safety procedure. It leaves together with the pop-up *Hiker returned* ([overdue hikers mockup](../overdue-hikers/README.md), screen 5). It is sent once, and from then on no more overdue emails are sent for that hike. It has the same layout, sender and colours as the other emails. A hiker who ends the hike before the 2 hours have passed causes no email.

**Subject:** `Hiker returned: Luca Bianchi`

**HTML:**

| Part | Text |
|---|---|
| Title | *first name last name* is back safely |
| Text | The hiker has ended the hike. The emergency is solved: you can stop any safety procedure you have started. |
| Rows | Hiker · **Hike destination** · **Expected return** (*17 July 2027, 15:30*) · **Back on** (*17 July 2027, 19:20*, the time the hiker ended the hike) |
| End | No more alerts are sent for this hike. |

**Plain text:**

```
Luca Bianchi is back safely.

The hiker has ended the hike. The emergency is solved: you can stop any safety procedure you have started.

Hiker: Luca Bianchi
Hike destination: Lago Chiaretto
Expected return: 17 July 2027, 15:30
Back on: 17 July 2027, 19:20

No more alerts are sent for this hike.
```

The name comes from the account and the destination is typed by the hiker: they are escaped in the HTML.

When integrating MH-24, use the same detail rows in HTML and plain text. Use the shared overdue template for emails 7 and 8 and the existing four-row returned template for email 9. Preserve the subject, recipients, notification schedule and last-alert conditions.

## Left out on purpose

- Other emails, such as the waiting list (MH-16). They are added with their stories.
- An email to the staff when a booking is changed or cancelled. No story asks for it.
- An email to the hut when a hike is registered. No story asks for it.
- The emails of the late hikes (MH-26) and of a hike that is completed or updated (MH-22, MH-27). They are added with their stories.
- A separate email for a party-only update (MH-23): the registering hiker can see the current details in My hikes.

## Open questions

- **The address in the links** (`https://quota.example/...`) is a placeholder. The real one comes from the deployment settings.
- **The hike email** is a team decision: the MH-20 specifications do not ask for it. It is confirmed, or removed, with the answer of the product owner ([register a hike mockup](../register-a-hike/README.md), open questions).
- **The overdue hiker emails** (7, 8 and 9). The story does not say what they contain, nor whether several overdue hikers get one email each or a single summary ([overdue hikers mockup](../overdue-hikers/README.md), open questions).

Sample data (names, emails, reference, date, password) is invented for the mockup.
