# Teaser video: script

Requirements: [TeaserVideo.md](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/HEAD/TeaserVideo.md).
At most 7 minutes, narrated by one or more team members, uploaded as unlisted to YouTube or PeerTube.
The link goes in the column "Teaser Video" of the repository worksheet by **15 January 2027**.

This script lasts about 6:20, so there is some margin.

## Before recording

Start a clean copy of the application from the repository root:

```bash
PORT=3911 MAILPIT_PORT=8935 APP_URL=http://localhost:3911 docker compose -p teaser up --build -d
```

```bash
docker compose -p teaser exec app node scripts/seedTeaser.js
```

- Application: <http://localhost:3911>
- Emails: <http://localhost:8935>

Before every new take, delete the data of the previous one, then run the two commands above again:

```bash
docker compose -p teaser down -v
```

The seed creates these accounts. All use the demo password of [docker-demo.md](docker-demo.md).
Leo and Priya need no account.

| Person | Role | Email |
|---|---|---|
| Giulia | Warden | `giulia@quota.example` |
| Marta | Reception (employee) | `marta@quota.example` |
| Enzo | Kitchen (employee) | `enzo@quota.example` |
| Maya | Hiker | `maya@quota.example` |
| Omar | Hiker | `omar@quota.example` |

Tips:

- Record **before 18 January**: the seed puts the week to copy on 18–24 January.
- Use one browser profile for each person, already logged in, except for Maya, who starts logged out.
  In this way no login or logout is in the video.
- The day strip starts from today. Cut the scrolling up to January when you edit.
- Do not open "My hikes" or "Active hikes": the hiking part is only mentioned by voice.
- Do not use the Docker Hub image: its overdue hikes open pop-ups on the staff pages.
- The login page says that the hut is open June – September. Cut it, or do not stay on it.

## Script

### 1. Opening (0:00 – 0:35)

**On screen:** the home page, logged out. Scroll down slowly.

> This is Rifugio Alpe Lunga, two thousand four hundred and fifty metres up.
> Here you do not find lunch by chance: you walk for hours to get to it.
> With QUOTA, hikers book their table before they set off, and the staff run the dining room
> without paper and phone calls.
> Let's follow four friends, Maya, Leo, Priya and Omar, and the team of the hut,
> as they get ready for lunch on Saturday, the thirtieth of January.

### 2. Giulia plans the week (0:35 – 1:45)

**On screen**, as Giulia, in **Slots & tables**:

1. Select **Mon 18 Jan**, then **Copy this week**.
2. Tick **Mon 25 Jan – Sun 31 Jan**, then **Copy to 1 period**.
3. **+ New table set**: name `Dining room + outdoor`, copy the tables of **Dining room**,
   add a sixth table with 10 seats, **Save table set**.
4. Select **Sat 30**, **+ Add a slot**, 12:00 – 13:00, set **Dining room + outdoor**, **Add slot**.
5. **Skip for now**: the menu is Enzo's job.

> Giulia, the warden, plans the last week of January.
> She does not build it slot by slot: she takes a week that already works and repeats it.
> Twenty slots, with their tables, in a few clicks.
> The forecast for Saturday says sun, so there is room for one more table outside.
> Giulia saves the dining room plus an outdoor table of ten as a new set,
> and opens the Saturday lunch at noon with it.
> Twenty-eight seats instead of eighteen, and the set is ready for the next sunny day.

### 3. Enzo writes the menu (1:45 – 2:30)

**On screen**, as Enzo:

1. Select **Sat 30**, then **Write the menu** on the 12:00 slot. Paste the text below, **Save menu**.
2. On the 13:00 slot: **Write the menu**, **Start from a previous menu**, **Choose a menu**,
   **Use this menu**, **Save menu**.

```text
Starters
- Affettati misti
Main courses
- Polenta with cheese and butter
- Polenta with meat stew
- Milanese-style breaded cutlet
- Cheese plate
Desserts
- Bunet
- Panna cotta
```

> Next, the kitchen. Enzo agrees the Saturday menu with Giulia and writes it once:
> cold cuts, polenta with cheese or with meat stew, breaded cutlet, cheese,
> bunet and panna cotta.
> For the one o'clock sitting he does not type it again, he reuses it.
> From now on, hikers see what they will eat before they choose when to come.

### 4. Marta books for Omar (2:30 – 3:10)

**On screen**, as Marta, in **Reservations**: search `Omar`, select Omar Haddad, **Sat 30**,
1 person, **12:00**, **Save reservation**, **Done**.

> Not everybody books online. Omar had lunch here last week and, expecting to come back alone,
> asks Marta at the desk.
> She finds him by name, picks the day and the time, and the booking is done:
> the table is assigned and the confirmation is emailed, as for an online booking.

### 5. Maya books for the group (3:10 – 4:40)

**On screen**, in Maya's browser, logged out:

1. On the home page: day 30/01/2027, 4 people, from 12:00, to 13:00, **Check availability**.
2. **Review booking**, then log in as Maya.
3. **+ Add a guest's needs**, **Vegetarian**, **Done**, **Confirm booking**.
4. In the mailbox, open **Your table is booked**.

> At home, Maya wants to know if there is room for four.
> She needs no account to check: day, people, time, and the answer is there, with the menu.
> QUOTA also chooses the table, and keeps the party together.
> Maya logs in only to book, and nothing she chose is lost.
> Priya is vegetarian, so Maya adds it to the booking.
> One last look, confirm, and the friends have their table.
> The confirmation arrives by email: reference, day, time, party size and dietary needs,
> all in one place.

### 6. Omar cancels (4:40 – 5:05)

**On screen**, as Omar: **My bookings**, **Cancel booking**, confirm with **Cancel booking**.

> After talking with Maya, Omar knows that he does not need his own table.
> He cancels it himself and gets an email. His seat is free for somebody else,
> and the group booking is untouched.

### 7. Maya changes the time (5:05 – 5:40)

**On screen**, as Maya: **My bookings**, **Edit**, **13:00 – 14:00**, **Save changes**.

> Then the friends decide to have lunch a bit later.
> Maya moves the booking to one o'clock. The table is assigned again,
> the vegetarian request comes with it, and the new details are emailed.
> A booking can be changed up to forty-eight hours before the meal.

### 8. Closing (5:40 – 6:20)

**On screen**, as Giulia: **Slots & tables**, **Sat 30**. Noon shows 0/28, one o'clock shows 4/18.
End on the home page.

> Back at the hut, Giulia does not have to ask anybody what changed:
> Saturday is up to date, table by table.
> QUOTA also lets hikers register their hikes, and warns the staff when somebody is overdue.
> Less paper for the hut, no surprises for the hikers.
> QUOTA: your seat at altitude.
