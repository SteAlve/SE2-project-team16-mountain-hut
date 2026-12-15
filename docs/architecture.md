# Mountain Hut — Architecture

This document explains how the system is built: what runs where, how the code is organised, how a user logs in, and how Docker and the CI/CD pipelines fit.

The diagrams follow the [C4 model](https://c4model.com) and are made with [Structurizr](https://structurizr.com). The source is [`diagrams/workspace.dsl`](diagrams/workspace.dsl); every diagram is saved next to it as a PNG and as an SVG with the same name (`diagrams/structurizr-<view>.png` and `.svg`).

Each level zooms into the previous one and keeps what surrounds it, like the layers of an onion: the people, the external system and the other containers stay in every diagram, so nothing is seen out of context. The deployment diagram shows the infrastructure instead of the people: the devices they use stand for them.

## 1. System context (C4 level 1)

![System context](diagrams/structurizr-Context.png)

Four kinds of people use one system:

- **User:** anyone who opens the public pages: the hut, the menus, the availability of tables. No login.
- **Hiker:** a registered user. Books, changes and cancels table bookings, gives the dietary requirements of the party, joins the waiting list. A party is not a role: one hiker is its contact point.
- **Employee:** a member of the hut team. Defines slots, tables and menus (the tables and the slots are in [section 3](#the-tables-and-the-slots-of-the-hut-staff)), reserves for a hiker who phones or arrives at the hut, monitors the occupancy, changes reservations.
- **Warden:** manages the hut. Does everything an employee does, and also cancels reservations and closes slots.

The system has **one external dependency**, the **email service**. It delivers the confirmation of a booking, the news about a changed reservation, the offers made from the waiting list and the alerts to the warden about a hiker who is not back.

## 2. Containers (C4 level 2)

![Containers](diagrams/structurizr-Containers.png)

- **Web client:** a React single-page application, built with Vite.
- **API application:** Node.js and Express. It holds all the business rules and the REST API under `/api`. In Docker it also serves the built web client (see [section 6](#6-docker)). Once a minute it also checks the hikes that are not back (see *Overdue hikes*, MH-24).
- **Database:** PostgreSQL. Users, sessions, the links of the password reset, slots, tables, bookings and waiting lists.

The browser talks only to the API, in JSON over HTTP. Only the API talks to the database and to the email service.

## 3. Backend

![Backend components](diagrams/structurizr-BackendComponents.png)

### Layers and the one rule

The code is in `server/src`.

| Folder | Role | May import |
|---|---|---|
| `domain/` | The business rules as pure functions, and the domain errors | nothing |
| `usecases/` | One function per operation: orchestrates dao, domain, clock and mailer | `domain/` only |
| `dao/` | All the SQL; `db.js` is the only file that knows the database driver | `db.js` only |
| `dto/` | Validates the input, shapes the output | `domain/errors.js` only |
| `controllers/` | HTTP adapter: reads the request, calls one use case, chooses the status code | `dto/` only |
| `routes/` | Maps URLs to controllers, and puts the middleware in front of the protected ones | `express` only |
| `middleware/` | Code that runs before the controllers: finding out who is calling | nothing: what it needs is handed over |
| `app.js` | Builds every piece and wires them together | everything |
| `config.js`, `clock.js`, `index.js` | The only reader of the environment; the only reader of the date; the start of the server and of its repeating job | nothing; nothing; `app.js` and `scheduler.js` |
| `scheduler.js` | The only place that sets a timer: it repeats a task every minute, one run at a time (the check of the overdue hikes, MH-24) | nothing |
| `passwordHasher.js`, `passwordGenerator.js`, `sessionTokens.js` | The only place that hashes passwords; the only place that generates the first password of an account made by the staff; the only place that makes and hashes session ids and the tokens of the password reset links | nothing |
| `mailer.js` | The only place that send emails. | nothing |

**The rule: source-code dependencies point inward, towards the core.** A use case does not import the dao: `app.js` hands it over as a parameter, and likewise for the clock, the mailer, the password hasher, the controllers, the middleware and the routers. ESLint fails on any other import (`server/eslint.config.js`). The diagram above shows who *calls* whom at runtime; the table shows who may *import* whom.

`config.js` is the only module that reads the environment. It first loads `server/.env` if the file exists (a variable already set in the real environment wins, so Docker, CI and the IDE are not overridden) and then exports one frozen object. A wrong value stops the server at start-up, not at the first request. `server/.env.example` lists the variables.

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | — (required) | The database of the server |
| `TEST_DATABASE_URL` | — | The database of the tests; used instead of `DATABASE_URL` when `NODE_ENV=test`, which vitest sets by itself |
| `PORT` | `3001` | The port of the server |
| `HUT_TIME_ZONE` | `Europe/Rome` | The time zone of the hut (an IANA name, checked at start-up) |
| `SESSION_TTL_HOURS` | `24` | How long a login lasts |
| `COOKIE_SECURE` | `false` | Sets `Secure` on the session cookie; `true` when the site is served over HTTPS |
| `SMTP_HOST` | — | The email service. Without it no email is sent: `mailer.js` only writes it to the log |
| `SMTP_PORT` | `587` | The port of the email service |
| `SMTP_USER`, `SMTP_PASSWORD` | — | The login of the email service, if it asks for one |
| `MAIL_FROM` | `QUOTA <no-reply@quota.example>` | The sender of the emails |
| `APP_URL` | `http://localhost:5173` | The address of the website, where the links of the emails lead (log in, choose a new password). Docker sets `http://localhost:3001`, because there the server serves the client |
| `CLIENT_DIR` | — | The folder of the built client, which the server then serves too; set in the Docker image |

`dao/db.js` is the only module that imports the PostgreSQL driver. It takes the database URL from `config.js` and exports async `get`, `all`, `run` and `inTransaction` helpers. `get` returns one row or `null`, `all` returns an array, and `run` returns `{ rows, rowCount }`. Queries made by DAO functions inside `inTransaction` use the same connection; nested transactions use savepoints.

The server uses `DATABASE_URL`; tests use the separate `TEST_DATABASE_URL`, because the tests delete data. The driver would read a `DATE` column as midnight of the *server's* time zone, which is the previous day on a server east of UTC; `db.js` therefore returns `DATE` as plain text (`'2026-11-02'`), and so the date of a slot never moves.

### Database and scripts

The schema is defined by the numbered migrations in `server/migrations/`: `000_users_and_sessions.sql` (users and sessions), `001_booking_schema.sql` (slots, tables, bookings), `002_booking_requirements.sql` (dietary needs of a booking), `003_hiker_accounts_and_password_reset.sql` (temporary hikers, the obligation to change a generated password, the links of the password reset), `004_slot_no_overlap.sql` (slots of a day cannot overlap), `005_slot_menu.sql` (the menu of each slot), `006_hike.sql` (the hikes of the hikers, MH-20), `007_hike_start.sql` (where a hike starts, MH-20), `008_hike_finished.sql` (the moment a hike was finished, MH-22), `009_hike_alert.sql` (the alerts about the hikes that are not back, MH-24) and `010_hike_party.sql` (the party of a hike, MH-23). The scripts in `server/scripts/` are run with npm:

| Command | What it does |
|---|---|
| `npm run db:create` | Creates the database named in the URL (connecting through the `postgres` maintenance database). With `NODE_ENV=test`, the test database |
| `npm run db:migrate` | Applies the migrations not yet applied |
| `npm run db:seed` | Adds the demo data (among them a few employees and a warden, and five hikers with a hike each, in the states of MH-24: on time, late, about to be overdue, overdue, last alert) |
| `npm run db:drop` | Drops the `public` schema; it refuses to run in production |
| `npm run db:reset` | `db:drop` and then `db:migrate` |

Vitest applies the migrations to the test database by itself before the tests (`globalSetup`), and runs the test files one at a time, because they share that database.

### Booking persistence

A `slot` represents a concrete date and time of the hut (a local `DATE` and a `TIME`, without time zone) and can reference a reusable `table_set`; each set contains its tables in `hut_table`, each with a `table_number` (unique inside the set) and a capacity. A slot with no assigned table set has no bookable seats. `booking` stores the hiker (`hiker_id`, a foreign key to the user), the party size and the table set used, while `booking_table` stores the number of seats assigned to each table in that set. A table can therefore hold multiple bookings as long as their assigned seats do not exceed its capacity: tables are shared between parties. There is no row per seat and no "hold" on seats: only counts.

A unique partial index (`booking_one_active_per_hiker_slot_idx` on `hiker_id, slot_id` where `cancelled_at IS NULL`) guarantees that a hiker has at most one active booking per slot, even if two requests arrive together.

The slots DAO calculates free seats by subtracting active `booking_table.seat_count` allocations from the capacities of the slot's tables, lists the slots from a date on (with their free seats, `0` when a slot has no tables) and the tables with free seats of a slot. Cancelled bookings are excluded. The booking DAO locks the slot row (`FOR UPDATE`), checks that the hiker has no active booking for it and that the requested seats are still free, then inserts the booking and its table assignments in the same transaction. When a check fails it throws an error with a `code` (`SEATS_UNAVAILABLE`, `DUPLICATE_BOOKING`) that the use case understands.

Layer folders may have an `example.js` while they have no real implementation; those placeholders are removed as the real files are added.

### The rules of a booking

- **Time zone.** The time of a slot is the local time of the hut (`HUT_TIME_ZONE`). `clock.js` turns a local date and time into an instant (`clock.at`), the other way round (`clock.localDateTime`) and gives the current day of the hut (`clock.today`); it handles the daylight-saving change. The server's own time zone does not matter.
- **Booking window.** A booking is open until **2 hours before** the start of the slot, the limit included (`domain/bookingWindow.js`). There is no limit on how far ahead a hiker can book.
- **One booking per hiker per slot.** Cancelled bookings do not count.
- **Seating** (`domain/seating.js`, pure functions). The whole party goes to **one table** when one has enough free seats: the one with the fewest free seats that is enough (a tie goes to the lowest table number). Otherwise the party is split over **as few tables as possible**, choosing the group of tables that leaves the fewest seats free. The proposal is made by `GET /api/slots/:slotId/seating`; the hiker does not pick tables.

### The tables and the slots of the hut (staff)

The employees and the warden define what can be booked (`/api/staff/...`, every route behind `requireAuth`; the use cases refuse a hiker with `403`, through `usecases/requireStaff.js` and `isStaff` in `domain/roles.js`):

- `POST` and `GET /api/staff/table-sets`: a **table set** is a list of tables, each with its number and its capacity (`capacity`, the seats of the table), and a unique name. It is created once and given to any number of slots, so it is never typed twice. `dao/tableSets.js` creates the set and its tables in one transaction; the unique name decides a duplicate (`409`).
- `POST /api/staff/slots`: a slot has a day, a start and an end (`HH:MM`), with no fixed duration, and a day can have more than one. The table set is optional: a slot without one has no seats and cannot be booked. A set that does not exist gives `404`; a second slot starting at the same time on the same day gives `409` (the unique constraint `slot_unique_start` decides).
- `GET /api/staff/slots?from=&to=`: the slots between two days, both included, with their table set. Unlike the public list, it also shows the slots without tables.
- `PUT /api/staff/slots/:slotId/table-set`: gives a set to a slot that has none. Giving the set it has already answers `200` again; another one gives `409`, because changing the tables of a slot is its modification (story MH-19). The `UPDATE` carries the condition `table_set_id IS NULL`, so two requests cannot both win.

An id that does not exist gives `404` everywhere, in the path or in the body. The staff endpoints use `capacity` for the seats of a table; `seats` is only used in a booking and in the seating preview, where it is the seats of the party at that table.

The slots of a day cannot overlap in time: the database refuses an overlap (migration `004_slot_no_overlap.sql`) and the API answers `409`; one slot after the other (12:00-13:00 and 13:00-14:00) is fine. Without this rule the same tables could be booked twice in two overlapping slots. The product owner confirmed this rule (SE2-Polito/AY26-27-Mountain-Hut#31).

Not decided yet (question for the product owners): whether a slot can be created, or given tables, in the past.

### The menus of the slots (MH-10)

Each slot can have a **menu**, free text with a small subset of Markdown (`**bold**`, `*italic*`, `- ` for an item and two spaces before `- ` for a sub-item; any other text, also one that looks like other Markdown such as `1. Soup`, is kept and shown as plain text), as in the [menus mockup](mockups/menus/README.md) and the product owner's answer in SE2-Polito/AY26-27-Mountain-Hut#39. It is stored in the `slot` row (`menu`, `menu_saved_at`, migration `005_slot_menu.sql`).

- `PUT /api/staff/slots/:slotId/menu` (staff): writes or changes the menu; the last save wins, and it changes only this slot, also when other slots have the same text. `domain/menu.js` cleans the text (line ends, spaces at the end of a line, empty lines at the start and at the end) and checks it: `400` with `MENU_EMPTY` (no visible text), `MENU_TOO_LONG` (more than 2000 characters after the cleanup, counted in Unicode code points like `char_length` in the database: most emojis count as one, a flag as two, an emoji made of several, such as a family, as more; the counter of the page must count the same way, `[...text].length`) or `MENU_FORMAT` (a heading, a link, an image, an HTML tag such as `<b>` or `<script>`, or a sub-item not under an item; `Soup <with bread>` is plain text). A `menu` that is missing or not a text is a `400` without a code. The database keeps the 2000 limit too.
- `DELETE /api/staff/slots/:slotId/menu` (staff): deletes the menu, `204`; the slot is left with no menu. Deleting when there is none is not an error.
- A menu can be written, changed or deleted only **before its slot starts** (`isMenuOpen` in `domain/slotMenu.js`, checked by `usecases/requireMenuOpen.js`): from the start on, `PUT` and `DELETE` answer `422` with the code `MENU_LOCKED`, and the menu stays as the hikers had it (product owner, PO issue 59 of the requirements repository). The menus mockup has no *Delete menu* button yet: the page that adds it uses this endpoint.
- `GET /api/staff/menus?exceptSlotId=&search=&limit=&offset=` (staff): the menus already written, to start a new one from ("Start from a previous menu"). Newest first; the same text once, with the last slot it was saved for (with `search`, the last one that matches it). `exceptSlotId` leaves out the slot being edited; the same text saved on another slot is still listed, with that slot. `search` finds a dish or a day. Starting from one copies its text, so changing it never changes the slot it came from.
- `GET /api/slots/:slotId/menu` (public, like the availability): the menu of one slot, `null` when it has none. It is what hikers read on *Book a table*, *Check availability*, *Check your booking* and *Table booked* (MH-11). *My bookings* gets the menu of each booking with it (`GET /api/bookings`).
- `GET /api/staff/slots` gives the menu of each slot too.

The menu is always shown escaped by the client: the format rules keep the text the editor can open again; they are not what keeps the page safe.

### Reservations for a hiker and passwords (MH-07)

An employee or the warden can enter a reservation for a hiker who phones or arrives at the hut. The contract is in [`openapi.json`](openapi.json); these are the rules behind it.

- **The endpoints.** Under `/api/staff`, behind `requireAuth` (the use cases refuse a hiker with `403`): `GET /staff/hikers?q=` (find a regular account), `POST /staff/hikers` (create a regular account or a temporary hiker), `GET /staff/slots/:slotId/seating?partySize=` (the seating preview with the time limit of the staff) and `POST /staff/bookings` (book the tables of that preview for a hiker). Under `/api/auth`: `POST /auth/change-password` (needs a login), and the two steps of the password reset, `POST /auth/password-reset-requests` and `POST /auth/password-resets`, which are open because the hiker who forgot the password cannot log in. In `app.js` the staff booking is the same `bookTable` as the hiker's, wrapped around `createStaffBooking`, with `makeCheckSlotOpenForStaff`; the controllers and the DTOs are those of the staff (`controllers/staff.js`, `dto/staff.js`), and the body of the booking is the one of `POST /api/bookings` plus `hikerId` (`dto/bookings.js`).

- **Two kinds of hiker.** A *regular account* has an email: it can log in and use the website. A *temporary hiker* is a name and, at most, a phone number: no email, no password, no login (the check `app_user_kind` of the database keeps the two apart). The search (`searchHikers`) lists regular accounts only, so each quick entry makes a new temporary hiker.
- **The booking is the same as the hiker's** (`usecases/reserveTables.js`, used by `createBooking` and by `createStaffBooking`): the same seating, the same `409` codes `NO_SEATS` and `TABLES_CHANGED`, the dietary needs of MH-05, one booking per hiker per slot. What changes is who books and until when: the staff can reserve until the meal starts (`domain/bookingWindow.js`, `isOpenForStaff`; the 2-hour rule does not apply), through `makeCheckSlotOpenForStaff`. A user who is not a hiker counts as a hiker that does not exist (`404`). A temporary hiker has no email, so `bookTable` sends no confirmation for them.
- **The first password.** For a regular account, `createHiker` generates a password (`passwordGenerator.js`: 12 characters in three groups of four, without look-alike characters), stores only its hash with `mustChangePassword` true, sends the password to the hiker by email (`domain/hikerAccountEmail.js`) and returns it once to the creating staff member for the account-created confirmation. If the email fails the account still exists and the hiker can use the password reset.
- **Change it at the first login.** While `mustChangePassword` is true, `domain/passwordChange.js` (`requirePasswordChanged`) refuses every request with `403` and the code `PASSWORD_CHANGE_REQUIRED`, except who-am-I, the change of the password and the logout. In `app.js` there are two guards: `requireLogin` only finds who is calling (`middleware/session.js`, `makeRequireAuth`) and is in front of who-am-I and the change of the password; `requireAuth` is `requireLogin` followed by `makeRequirePasswordChanged` and is in front of every other protected path, so a new endpoint is protected unless somebody chooses the other guard. The public paths (the slots, the seating preview, sign up, login, logout and the password reset) do not look at the session, so they are not stopped. `changePassword` asks for the current password and refuses a new one that is the same (`422`); `updatePassword` clears the flag.
- **Password reset by email.** `requestPasswordReset` stores a link for the account of the email (a new one replaces the previous) and sends it (`domain/passwordResetEmail.js`). It always answers the same, and does not wait for the email, so nobody can tell which emails are registered. Only the hash of the token is stored; the link works **once** and for **24 hours** (`domain/passwordReset.js`: the product owner's answer in issue #44 of the course repository; the reset email says it too, from the same number, as in the [emails mockup](mockups/emails/README.md)). `resetPassword` uses the link, changes the password and clears `mustChangePassword` in one transaction; a link that expired, was used, was replaced or never existed is always `422` with the code `RESET_LINK_NOT_VALID`. It does not log the user in.

### Hikes (MH-20, MH-22, MH-23)

A hiker registers a planned hike before leaving, so that the hut has the information if the hiker does not come back as expected (mockup [register a hike](mockups/register-a-hike/README.md), product owner's answers in issues #49, #51 and #53 of the course repository). The contract is in [`openapi.json`](openapi.json); these are the rules behind it.

- **The endpoints.** `POST /api/hikes` registers a hike (`201` with the saved hike), `GET /api/hikes` lists the hikes of the hiker in order of departure, all of them (the past ones too) and `POST /api/hikes/:hikeId/finish` finishes one (MH-22, below). Every hike goes out with its `status` and `finishedAt`. All three are behind `requireAuth` and the use cases refuse anyone who is not a hiker with `403`.
- **What a hike is.** A start (a name, one line), a destination (a name, one line), a route (a text), the passage points in order (none or more, one line each) and a planned departure and expected return, all required but the start and the passage points. Without a start the hike starts at the hut: the column `start_point` is null and the API answers `start: null`, while the email names the hut. The product owner lists only the destination, the route and the passage points (#49): the start is a team decision, so the hiker can say where a hike begins when it is not the hut. The limits (100 characters for the start and the destination, 500 for the route, 100 for a point, at most 100 points) are in the DTO and in the migrations.
- **The times.** The API speaks in the local time of the hut (`YYYY-MM-DDTHH:MM`, like the rest of the API); the table `hike` stores instants (`TIMESTAMPTZ`), so the later stories (the overdue hikes, MH-24) compare them with the clock. `clock.at` and `clock.localDateTime` do the conversion in the use cases. The departure cannot be in the past (`400` with the code `DEPARTURE_IN_PAST`): the story registers a hike before leaving (#172). The times have no seconds, so a departure in the current minute is accepted. The return must be after the departure (`400`; the migration checks it too).
- **No overlap.** Two hikes of the same hiker cannot overlap in time; one that starts when the other ends is fine (product owner, issue #62). The database decides, as for the slots: the exclusion constraint `hike_no_overlap` (it needs the `btree_gist` extension, which comes with PostgreSQL and which the migration creates), so two requests at the same time cannot both be saved. The API answers `409` with the code `HIKE_OVERLAP` and the hike in the way in `details.hike`, so the page can name it. The time a hike takes is counted up to the moment it was finished when that came first, and a cancelled hike takes none (see MH-22 below). The email below is a team decision that the product owner has not confirmed yet.
- **The email.** A saved hike is emailed to the hiker (`domain/hikeRegisteredEmail.js`, [emails mockup](mockups/emails/README.md), email 6), by `usecases/registerHikeAndNotify.js`: like a booking, a failed email is only written to the log and the hike stands, and a refused registration sends nothing.
- **Left out.** The popular hikes of the form are a fixed list in the client, not an endpoint. The alerts about the hikes that are not back are in *Overdue hikes* (MH-24), below.

**Finishing a hike (MH-22).** A hiker confirms the safe arrival, or says they did not leave (mockup [confirm safe arrival](mockups/confirm-safe-arrival/README.md); product owner, issue #53: a hike is considered started at its planned departure time, and a hiker who decides not to leave can declare it finished, even before it starts).

- **One action.** `POST /api/hikes/:hikeId/finish`, with no body: "I'm back safely", "I didn't leave" and "Cancel hike" all call it. `usecases/finishHike.js` saves the minute of the request, rounded down like the times of a hike, in `hike.finished_at` (migration `008_hike_finished.sql`); the answer is the hike with its status. Rounding keeps a hike finished at 15:12:40 from blocking a new hike that leaves at 15:12, and it means a finished hike never stands in the way of a registration: a hike cannot leave before the current minute, and the time of a finished hike ends at most there. Finishing cannot be undone: nothing writes the column twice, and the UPDATE itself requires `finished_at IS NULL`, so two requests at the same time cannot both finish the hike.
- **The status is worked out, not stored** (`hikeStatus` in `domain/hike.js`, at the moment of the request): *Planned* (the departure has not been reached and the hike is not finished), *In progress* (the departure has been reached, the departure instant included, and the hike is not finished, also past its expected return), *Completed* (finished at or after its departure) and *Cancelled* (finished before its departure). The server decides between the last two from the clock, not from the button: a hike finished after its departure is *Completed* also when the hiker never left. The API names them `PLANNED`, `IN_PROGRESS`, `COMPLETED` and `CANCELLED`.
- **Who.** Only the hiker who registered the hike: another hiker's hike is `404`, like a hike that does not exist, and the staff gets `403` (finishing a hike for a hiker is MH-30). A hike that was already finished is `409` with the code `HIKE_ALREADY_FINISHED` and `details.hike` with its `status` and `finishedAt`, so the page can say when. Nothing is emailed.
- **What a finished hike changes.** It leaves the active hikes (`hikes.findActive` asks for `finished_at IS NULL`), so a cancelled hike never shows there and the alerts of MH-24 and MH-26 do not raise for it. It also stops taking time: the constraint `hike_no_overlap` now counts a hike from its departure to its expected return, or to the moment it was finished when that came first; a cancelled hike takes none. So a hiker who changes plans, or who is back early, can register a new hike for that time. This follows the product owner's answers (#53, #62: overlapping hikes are refused, and a hiker whose hike is over can register a new one), and the exact rule is a team decision that the product owner has not confirmed yet.

**The party of a hike (MH-23).** A hiker says how many people take part in the hike and who the ones they know are (mockup [register party members](mockups/party-members/README.md); product owner, issues #58, #70 and #71 of the course repository).

- **What a party is.** `partySize`, the number of people with the registering hiker included (#58), and `partyMembers`, the other members whose details are known, in order: a first and a last name (required, one line, at most 100 characters) and an optional phone, checked as the phone of a hiker (MH-07) and at most 30 characters (#70). Both are optional: `partySize` null means *not specified*, which is not a solo hike (1) and is never replaced by the number of people identified; the members can be none, some or all of the others, also with an unknown size (#58). The registering hiker is the party contact: name and phone come from the account, they are not stored again, and no account is created for the other members. The limit of 100 people (99 members) only keeps a request from being enormous: it is not a rule of the hut, the story and the mockup have none.
- **Where it is stored.** Migration `010_hike_party.sql`: the column `hike.party_size` (null or at least 1) and the table `hike_party_member` (one row per member, `position` keeps the order, `ON DELETE CASCADE` with the hike). The DAO reads the members of each hike as a JSON array in the same query as the hike (`PARTY_MEMBERS` in `dao/hikes.js`), so every list of hikes is still one query.
- **The rule between the two.** With a known size, the people identified (the hiker and the members given) cannot be more than it: `checkPartyFits` in `domain/hikeParty.js`, `400`. With an unknown size there is nothing to compare them with. The database cannot check it (it spans two tables), so the use cases do, before writing.
- **Registering with a party.** `POST /api/hikes` takes the two optional fields; `hikes.insert` saves the hike and its members in one transaction, so a refused hike (overlap) leaves no member behind. The hike email (MH-20, email 6 of the [emails mockup](mockups/emails/README.md)) has the row *Party size* right below *Name*: `1 person`, `N people` or `Not specified` (`partySizeLabel`), never the names or the phones of the other members.
- **Updating the party.** `PUT /api/hikes/:hikeId/party` (`usecases/updateHikeParty.js`) replaces the whole party with the one sent: both fields are required (`null` and `[]` to clear them), so a request that forgets one cannot delete the saved party. The route and the times do not change here (MH-27). It is allowed until the hike starts (#71), so only while the hike is *Planned*: not finished and before its departure by the clock of the server, the departure instant excluded (#53). The DAO locks the hike row for its owner with `SELECT ... FOR UPDATE`, then reads the server clock and checks `finished_at IS NULL AND departure_at > now` in the `UPDATE`. The lock stays held until the members are rewritten in the same transaction: a hike that starts, or is finished (MH-22, which updates the same row), while the hiker is editing cannot get the new party, and two updates at the same time are saved one after the other, never mixed. When nothing is updated the use case reads the hike to say why: `404` (no such hike, or another hiker's), `409` `HIKE_ALREADY_FINISHED` (completed or cancelled) or `422` `HIKE_STARTED` (in progress; `422` as the other "it has started" answers, `MENU_LOCKED` and `WEEK_STARTED`). Both codes carry the hike as it is saved, its party included, in `details.hike`, so the page can show the saved party read-only, as the mockup asks. Only the hiker who registered the hike (`403` for the staff), and nothing is emailed (team decision).
- **Who sees it.** `GET /api/hikes` and every answer with a hike carry `partySize` and `partyMembers`. `GET /api/staff/hikes/active` carries them too, read-only, and the hiker of each hike now has `phone`, as the party contact. How many people the page header counts (`at least` when a size is unknown) is worked out by the page from these fields.

### Active hikes (MH-21)

The staff follows the hikes in progress of all hikers (mockup [active hikes](mockups/active-hikes/README.md)).

- **The endpoint.** `GET /api/staff/hikes/active`, behind `requireAuth` like the other staff routes; the use case refuses anyone who is not an employee or the warden with `403`. It answers the hikes with the hiker who registered them (`hiker`: id, first and last name, and the phone as the party contact, MH-23) and their party, the soonest expected return first.
- **What active means.** A hike is active from its planned departure time, the departure instant included: the product owner says a hike is considered started at its planned departure (issue #53 of the course repository). The DAO compares `departure_at` with the clock (`hikes.findActive`). It stays active also past its expected return, until its hiker finishes it (MH-22): the query also asks for `finished_at IS NULL`, so a hike finished as completed or cancelled is not listed.
- **State and delay (MH-24).** Each hike goes out with `state` and `minutesLate`, worked out by the server at the moment of the request (`lateness` in `domain/overdueHike.js`): `ON_TIME` until the expected return, `LATE` from then for less than 2 hours, `OVERDUE` from 2 hours on, also after the 6 hours of the alerts. `minutesLate` is 0 when on time and at least 1 as soon as the hike is late. The page does not use the clock of the browser.

### Overdue hikes (MH-24)

The staff is alerted when a hiker has not ended a hike 2 hours after its expected return (mockup [overdue hikers](mockups/overdue-hikes/README.md), emails 7, 8 and 9 of the [emails mockup](mockups/emails/README.md); product owner's answers in issues #52, #64 and #69 of the course repository). The contract is in [`openapi.json`](openapi.json); these are the rules behind it.

- **The rule.** A hike that has started and is not finished is overdue from 2 hours after its expected return. There is an alert at each whole hour late: **+2, +3, +4, +5 and +6 hours**, and none after the last. Each alert is a pop-up for the staff on any page and an email to the warden. The 6 hours are counted from the expected return (team decision, not confirmed by the product owner).
- **Who notices: a job, not a timer for each hike.** The server cannot know in advance when each hike becomes overdue, and a timer in memory would be lost at every restart. `usecases/checkOverdueHikes.js` looks at the hikes **every minute** and once at start-up: `index.js` starts it with `scheduler.js`, which runs it at second 1 of each minute, one run at a time (a run still going makes the next one skip), and reports a failure without stopping. Tests import `app.js`, never `index.js`, so no timer starts in them. The job keeps nothing in memory: what it needs is in the table `hike_alert` (migration `009_hike_alert.sql`).
- **What an alert is.** A row of `hike_alert`: the hike, the `kind` (`OVERDUE` with `hours_late` from 2 to 6, or `RETURNED`), when it was raised and when its email was dealt with (`emailed_at`). The unique index on `(hike_id, kind, hours_late)` makes it impossible to raise the same alert twice, also when two checks run at the same time (`INSERT ... ON CONFLICT DO NOTHING`).
- **One alert after a stop.** The check works out the level of a hike *now* (`alertHours` in `domain/overdueHike.js`: the whole hours late, at most 6) and raises only that one. If the server was down for 3 hours, it raises one alert when it is back, not three (product owner, #52). A hike more than 6 hours late has its last alert and no more.
- **The returned alert.** When the hiker finishes a hike that had overdue alerts (MH-22), the next check raises one `RETURNED` alert (product owner, #69): the staff gets the pop-up "Hiker returned" and the warden an email; the alerts of that hike stop. A hike finished before it was overdue causes nothing. MH-24 reads only `hike.finished_at`: MH-22 does not know about the alerts.
- **The emails.** For each alert not emailed yet, one email to the wardens (all the users with the role warden, in one message): `domain/hikeOverdueEmail.js` (emails 7 and 8: the one at 6 hours says it is the last alert) and `domain/hikeReturnedEmail.js` (email 9). The mailer is handed to the use case; a failed email is only written to the log and **stays to send**: the next check, a minute later, tries again, and `emailed_at` is set only after it is sent. If several alerts of a hike are waiting (the email service was down), `planAlertEmails` sends only the newest; if the hike was ended in the meantime, only "hiker returned", and only if the warden had been told the hiker was late. Without a warden nothing is sent, the alert is logged and **stays to send** until there is one. A hike that is already finished but has no "hiker returned" alert yet gets no overdue email: its alerts wait for the next check. The check of the overdue alerts skips the hikes that already have the 6-hour alert, so a hike that is never ended is not checked again every minute.
- **The pop-up: the browser asks.** `GET /api/staff/hike-alerts` (staff only: `403` for anyone else) answers, from the table, `overdue` (for each hike not finished that has alerts, its latest alert, with `hoursLate` and `isLast`, the longest delay first) and `returned` (the "hiker returned" alerts of the last 6 hours, the newest first; a team decision). The server does not know who has seen what: each alert has an `alertId`, and the browser keeps in its storage the ids it has shown, so that **Close** affects only that browser, the same alert is not shown twice and the next hour (a new `alertId`) shows it again. Someone who logs in later gets the open alerts too, once. The page asks at login and every 5 minutes on the clock (:00, :05, :10 ...) a few seconds after the mark, and when the user comes back to the tab; the check of the server runs at second 1 of each minute, so the alert is already saved. Push (server-sent events, WebSocket) was left out: the alerts come once an hour, a delay of a few minutes does not matter, and the endpoint would be needed anyway for who logs in later.
- **Hours and minutes.** Everything is worked out with instants (`domain/overdueHike.js` is pure and never reads the clock; the moments it works out come out as milliseconds and the use case turns them into instants with `clock.instant`); the API and the emails speak in the local time of the hut.
- **Left out.** Stopping or acknowledging the alerts, notifications outside the web page, the emergency details of a party (MH-23, MH-25), ending a hike for the hiker (MH-30), the late hikers of MH-26.

### Example: a request, start to finish: `POST /api/bookings`

This shows how the layers work together. The endpoints, with their requests, answers and errors, are in [`docs/openapi.json`](openapi.json).

A booking takes two calls. First the client asks `GET /api/slots/:slotId/seating?partySize=N`: the server answers where the party *would* sit, with the rules above, and books nothing. Then the client sends `POST /api/bookings` with **those same tables** in the body. The server works out the proposal again and books the request only if it is exactly that; otherwise it books nothing and answers `409`. A hiker never gets other tables than the ones shown.

1. The route puts `requireAuth` in front of the controller (a booking needs a logged-in user).
2. The controller validates the body `{ slotId, partySize, tables: [{ tableNumber, seats }] }` (the slot already says the day and the time, so there is no date) with the DTO and calls the use case with the user and the data. Invalid input gives `400`: a missing or empty `tables`, a table twice, or seats that do not add up to `partySize`.
3. The `createBooking` use case checks that the user is a hiker (`403`), then:
   - it reads the slot (a missing slot gives `404`, like the preview) and asks `checkSlotOpen` (the domain, with the time from the clock) whether it can still be booked; a slot without tables or less than 2 hours to the meal give `422`;
   - it checks that the hiker has no active booking for the slot (`422`);
   - it reads the tables of the slot that have free seats and asks the domain where the party would sit now (the same function as the preview); if the party does not fit any more the answer is `409` with the code `NO_SEATS`; if it fits but the tables of the request are not exactly the proposal (other tables or other seats) the answer is `409` with the code `TABLES_CHANGED`;
   - it asks the dao to insert the booking. The dao, in one transaction, locks the slot row and checks the seats and the duplicate again, so two hikers booking the last seats take turns. If another booking took the seats in between, nothing is booked and the answer is `409` with the code `TABLES_CHANGED`.
   After `TABLES_CHANGED` the client asks for a new preview; after `NO_SEATS` the hiker chooses another slot.
4. The `bookTable` use case sends the confirmation email (MH-03) after the commit, with the menu of the slot when it has one (MH-11): `domain/menuText.js` reads its formatting, and every text of it is escaped. The email of a changed booking has the menu too, the one of a cancelled booking does not. A failed email never undoes the booking: the failure is written to the log and the hiker gets the same answer.
5. The controller shapes the answer: `201` with the booking and the numbers of the tables.

Nothing is held between the preview and the booking: if someone books in between and the proposal changes, the booking fails instead of seating the party somewhere else.

### Errors

The domain throws errors, never HTTP status codes. One middleware in `app.js` turns them into responses with the shape `{ "error": "<ErrorName>", "message": "..." }`. An error can also carry a `code`, a stable word the client can switch on when the status is not enough; it is added to the answer: the reasons of a `409` of a booking (`NO_SEATS` and `TABLES_CHANGED`, and `BOOKING_CHANGED` when the change of a booking meets another change, MH-06), the `409` of a slot that overlaps another slot of the day (`SLOT_OVERLAP`, MH-02), the `400` of a menu that breaks a rule (`MENU_EMPTY`, `MENU_TOO_LONG`, `MENU_FORMAT`, MH-10), the `403` of a hiker who has to change the password first (`PASSWORD_CHANGE_REQUIRED`) and the `422` of a password reset link that does not work (`RESET_LINK_NOT_VALID`). It can also carry `details`, data the client can show, added to the answer too: the times of the slot in the way of a `SLOT_OVERLAP`.

| Error | Status | Meaning |
|---|---|---|
| `ValidationError` (and malformed JSON) | `400` | the input is wrong |
| `UnauthorizedError` | `401` | nobody is logged in |
| `ForbiddenError` | `403` | logged in, but not allowed (or a generated password still to change, `PASSWORD_CHANGE_REQUIRED`) |
| `NotFoundError` (and an unknown path under `/api`) | `404` | the thing asked for is not there (an unknown slot, in the preview and in the booking) |
| `ConflictError` | `409` | not possible in the current state (the party does not fit, `NO_SEATS`, or the tables are not the ones now proposed, `TABLES_CHANGED`; the email is already registered) |
| `UnprocessableError` | `422` | a rule of the hut fails (booking closed less than 2 hours before the meal, or for the staff once the meal has started; slot not bookable; a second booking for the same slot; a wrong current password; a password reset link that does not work, `RESET_LINK_NOT_VALID`) |
| anything else | `500` | unexpected |

### Why it is built this way

- **The rules are the risk, so they are the easiest thing to test.** `domain/` has plain functions: "booking closes 2 hours before the slot" is a one-line test.
- **Time is injected.** Only `clock.js` reads the date, so a test can fix the instant. ESLint forbids `Date` in `domain/` and `usecases/`.
- **The database is replaceable in one place.** Only `db.js` imports the driver.
- **Emails leave after the commit.** The mailer is handed to the use case like the clock, so a test passes a fake and checks who was told what.
- **A repeating job keeps its state in the database.** The check of the overdue hikes can be stopped and started at any time: the table `hike_alert` says what was raised and emailed, and the unique index makes running it twice harmless.
- **People can work in parallel.** A new feature adds files in its own resource; `app.js` is the only shared file.

## 4. Frontend

![Frontend components](diagrams/structurizr-FrontendComponents.png)

The code is in `client/src`.

| Folder | Role | May import |
|---|---|---|
| `pages/` | One screen per route: the home page, the availability, the bookings of a hiker (book a table, My bookings), the hikes of a hiker (My hikes), the pages of the staff and of the warden | `hooks/`, `components/` |
| `hooks/` | State, loading and errors, the steps behind a button (and `useMediaQuery`, a media query that follows the window) | `api/`, `lib/` |
| `components/` | Reusable pieces that draw their props | `lib/` |
| `api/` | The only place that calls the server: one function per endpoint, on top of `request.js` | nothing |
| `lib/` | Pure formatting helpers (the time of a slot as `12:00–13:00`) | nothing |
| `App.jsx`, `main.jsx` | The router with one route per page; the mount of the app | everything |

As in the backend, ESLint enforces the table (`client/eslint.config.js`). It also forbids `fetch` anywhere but `api/`.

**An address that is not a page (issue #284).** The last route of `App.jsx` (`*`, under the navbar) is `NotFoundPage` ([page not found mockup](mockups/page-not-found/README.md)): it stays at the address that was typed and shows it. Its button goes to the closest page (`closestPage` in `lib/pageNotFound.js`): the navbar page of the role that the address is under (`/hikes/999` gives *My hikes* to a hiker), otherwise the start page of the role, or *The hut* for a visitor. Before, any such address silently opened the home page. In Docker the server answers these addresses with `404` (section 6).

**A screen, start to finish: the availability (MH-04).** The home page uses `useAvailabilityDays` to load the days with slots through `GET /api/slots`. A search passes the date, people and From/To range to `/book`. `useBookTable` keeps the choices and identifies slot intervals with a positive overlap with the search range (touching boundaries are excluded); all times of the chosen day remain visible. `usePublicAvailability` calls `GET /api/slots/:slotId/seating?partySize=N` for the selected time, 300 ms after the last change of the party, the time or a retry (#153), and refreshes the slot list, so the answer and the free-seat labels follow current server data. Until the answer for the current choices arrives the old one is marked refreshing and Review booking is off. The answer belongs to the search: Book a table opened directly (MH-01) asks for no seating before Review booking, as its mockup, so its summary says *Tables: chosen for you* and a time that can be picked can be reviewed. `AvailabilityAnswer` displays available/not available and the seat allocation, without creating or holding a booking. These calls go through `api/`; the pages need no login or route guard. Only Review booking asks a visitor to authenticate, preserving the choices and reopening the review afterward.

The server's `bookingOpen` and `bookingClosesAt` decide availability and the deadline in the hut's time zone; a visitor's browser time zone does not override them. While the form is open, one 30-second timer updates the displayed clock and refreshes slots. Capacity changes revalidate seating in the background without replacing the last answer with a skeleton; Review booking is disabled until revalidation ends. Background seating checks reuse the polled slot metadata instead of fetching the list again. URL choices are validated, including ignoring past dates and their stale slot IDs. Restoring a distant future day starts with a bounded calendar window that can extend back to today or forward, without imposing a booking horizon. Client-side history remounts the form for changed choices in the restored URL, but consuming the one-shot `review=1` flag preserves the mounted review.

**The menus of the times (MH-11).** On `/book` each time is a `TimeSlotWithMenu`: the whole card chooses the time, and under the seats it shows the first words of its menu (`menuSummary`, three lines). *Show menu* is there only when the words are really cut, which the card measures, because it depends on its width; it is a button next to the one of the time, not inside it, so it also works on a time that cannot be chosen. `ReadMenuDialog` shows the whole menu and, when the party can book the time, *Choose this time*. The whole menu of the chosen time is in the summary (`MenuCard`), in *Check your booking* and in *Table booked*; on a phone it is under the times, or closed in the bar on *Check availability* (`BookingMenu`). Each booking of *My bookings* has the same closed menu at the bottom (`BookingMenu` with `inCard`): the menu comes with the booking, so nothing more is asked to the server. `useSlotMenus` asks `GET /api/slots/:slotId/menu` for each time of the chosen day, keeps what it has loaded while the day changes, and tries again after 30 seconds what failed: a menu that could not be loaded is never shown as "No menu yet".

**A screen, start to finish: My bookings, Change your booking (MH-06) and Cancel booking (MH-08).** `/bookings` is for hikers only (`RequireRole`; the staff goes back to its start page; a `401` while using it sends the visitor to the login, which returns here). `useMyBookings` loads `GET /api/bookings` (only the last load counts, so an older answer that arrives late does not bring back a booking that was just cancelled) and keeps the booking being edited. Each `BookingCard` shows the day, time, reference (`QUOTA-` and the id on five digits), people, tables and the dietary needs as chips (5 on a computer, 2 on a phone, then `+N`). Edit is faded when the server says `canChange` is false, and the line under it says when the changes closed; the client never works out the deadline of a booking, it shows `changeableUntil`. Next to Edit, every card has **Cancel booking** (story MH-08), always open: a hiker can cancel at any time, also when Edit is faded (see below).

Edit opens `ChangeBookingDialog` (a dialog on a computer, a sheet on a phone), mounted only while a booking is edited, so each opening starts from the saved booking. `useChangeBooking` keeps the new choices (day, people, time, dietary needs) and sends nothing until Save changes. It reuses the steps of Book a table (`DayStrip`, `PeopleStepper`, `TimeSlot`) and the editor of MH-05 (`DietaryNeeds`, filled with the saved needs through `requirementsToLines`). `PATCH /api/bookings/:id` carries **only what differs** from the saved booking (`lib/changeBooking.js`, `buildChanges`): a change of the dietary needs alone sends neither `slotId` nor `partySize`, so the server does not check the seats and the tables stay. There is no preview for a change: the answer decides, and every refusal leaves the booking as it was (`409 NO_SEATS`, `409 BOOKING_CHANGED`, `422`), with the note of the mockup. After a saved change the list is loaded again, so the day, tables and deadline are the server's. Details that are only display:

- **The 48 hours.** The server decides and checks them again (`422`). The client only hides the times that start less than 48 hours from now, so the hiker does not choose what cannot be saved; the exact 48 hours is still listed. The hours are counted at the hut, in the time zone the server uses (`HUT_TIME_ZONE`, `Europe/Rome`; the client reads `VITE_HUT_TIME_ZONE` if set), not in the one of the browser; the clock itself is the one of the browser, because the slot list has no field for the change window. The time of the booking itself is always listed.
- **Seats of the booking.** In the slot of the booking, its own seats count as free, as they do when the server seats the party again. A time with some free seats stays pickable even if the party does not fit: Save changes answers. A full time is disabled.
- **Day change.** Changing the day keeps the time of day when the new day has it; otherwise no time is chosen and Save changes stays disabled.
- **Nothing changed.** Save changes is disabled.
- **Dietary needs only.** They are saved even if the times did not load; a change of day, time or people needs the times (the dialog says so and offers Try again).
- **Editing a guest's needs.** As in Check your booking (MH-05), "+ Add a guest's needs" and Edit on a line open a popup over the dialog with only that line (`GuestNeedsDialog`). Done keeps the change (or marks what is wrong and stays open); Cancel or Esc leaves the line as it was, and a line just added goes away. The steps and every choice already made stay as they are behind the popup.
- **Saving.** All the steps are disabled while the change is sent.
- **The booking changed or was cancelled meanwhile** (`409 BOOKING_CHANGED`, `404`, or the `422` "This booking was cancelled", for example from another tab): the dialog closes, the list is loaded again and a note says nothing was saved; for a change the hiker opens the booking again from its new details.
- **Text-only requests** (`otherRequests`) are shown on the card as "Other requests: …", so a booking with only a request does not read "No dietary needs".

**Cancel booking (MH-08).** Cancel booking is a red outline button (`Button`, variant `danger`) under Edit, on a computer and on a phone. It is never faded and the client applies no time limit: the server decides. It opens `CancelBookingDialog`, the same dialog as Log out (own styles, same look): "Cancel this booking?", the line "Your table for N on *day*, *time* will be cancelled." (`lib/cancelBooking.js`) and the buttons *Keep booking* and *Cancel booking*. Keep booking, Esc or a click outside close it; while the request runs both buttons are disabled, Esc does nothing (a second Esc, which the browser does not let the page stop, only closes the dialog and it is shown again) and the main button reads "Cancelling…". Like the change dialog, it is mounted only while a booking is being cancelled (`MyBookingsPage` mounts `CancelBooking`, which uses `useCancelBooking`; `useMyBookings` keeps `cancelling`). The only call is `DELETE /api/bookings/:id` (`api/bookings.js`, `cancelBooking`), and what the page does with each answer is:

| Answer | What the hiker sees |
|---|---|
| `204` | The dialog closes, the booking leaves the list at once, and a blue note says "Booking QUOTA-00001 cancelled. We emailed you a confirmation."; the list is then loaded again, so it is the server's. The seats are free for other guests and the email is sent by the server |
| `401` | The login, which returns to `/bookings` |
| `422` (already cancelled, also when two cancellations arrive together) or `404` (not found, or not of this hiker) | The dialog closes, the list is loaded again and a red note says it ("This booking was already cancelled." for a `422`, "This booking is no longer in your list." for a `404`) |
| `403`, a network error, `5xx` | The dialog stays open with a red note (the server's message for a `403`, otherwise "Something went wrong on our side. Try again in a minute."); *Cancel booking* tries again and the booking is still there |


**A screen, start to finish: My hikes and Register a hike (MH-20).** `/hikes` is for hikers only (`RequireRole`; the staff goes back to its start page; a `401` while using it sends the visitor to the login, which returns here). It is reached from the navbar link **My hikes**, after *My bookings* (`PAGES.hikes` in `lib/roles.js`). `useMyHikes` loads `GET /api/hikes` (all the hikes, the past ones too, as the server sends them, in order of departure; only the last load counts) and keeps whether the dialog is open. Each `HikeCard` shows the day of the departure, the destination, the route, the departure and the return, and the *planned route*: the start (*Rifugio Alpe Lunga*, or the `start` of the hike when it is not null), the destination and, between them, *Show N passage points*, which opens the passage points in order (*Hide N passage points* closes them). A hike without passage points has no such line. The hike just registered is shown with its passage points open (screen 8). The times are the local time of the hut as the API speaks them (`YYYY-MM-DDTHH:MM`): the client converts no time zone. A hike has no buttons: completing it (MH-22) and updating it (MH-27) are other stories. **Register a hike** is in the header (above the list on a phone); a hiker with no hikes sees the message of the mockup with its own button.

`RegisterHikeDialog` (a dialog on a computer, a sheet on a phone) is mounted only while it is open (`MyHikesPage` mounts `RegisterHike`, which uses `useRegisterHike`), so each opening starts empty. `useRegisterHike` keeps every choice and sends nothing until Register hike. Details that are only display:

- **Popular hikes.** `POPULAR_HIKES` in `lib/hikes.js` is a fixed list written by the team, not an endpoint. Choosing one fills the route, the passage points and the destination; the times stay empty and everything can still be changed. The card stays marked.
- **When.** `DateTimeField` draws the two boxes of the mockup (calendar and clock). The day is a native date input made invisible under the box, so the browser's calendar, the keyboard and the screen readers work as in any form. The time is the time picker of the home page (`TimeField`, `variant="box"`): the box opens a small dialog with the hour and the minutes (every 5) and *Done*. Not a time input: Safari and Firefox have no picker for it, only a field to type in, which would not be seen. The day shows its year when it is not the current one. A departure in the past is refused (screen 10): `validateHike` compares it with the current minute at the hut (`hutMoment` in `lib/changeBooking.js`, so the time zone of the browser does not count), as the server does; the current minute is not past. If the server still answers `400` with `DEPARTURE_IN_PAST` (the clock moved on), the dialog shows the same message under the departure, not as a red note.
- **Your route.** `RouteEditor` draws the start (a required field, filled with the hut, so the hiker can start from another place), the passage points, *Add a passage point* and the destination (required) as a line of points. `useRouteDrag` moves a point by its handle with pointer events, so a mouse, a finger and a pen all work: a line shows where it lands, and the list scrolls by itself near its top or bottom edge. The handle also moves the point with the up and down arrow keys. The list grows up to about four points and then scrolls inside *Your route*, with the start, *Add a passage point* and the destination in view; on a phone it has no scroll of its own. *Add a passage point* and the **+** next to it do the same, and the new point is ready to be typed. Add stops silently at 100 points, the limit of the server (the page does not say it). A passage point left empty is not sent.
- **The start.** `start` is optional in `POST /api/hikes`: not sent (or `null`) means the hut. The field of the form starts with the hut of the app (*Rifugio Alpe Lunga · 2.450 m*), so `buildHikeRequest` sends `start` **only when the hiker changed it**: the server would save the text of the hut as any other place. A hike from the hut comes back with `start: null`, and `HikeCard` names the hut for it. A start that is blank, longer than 100 characters or on more than one line is a `400` (the field is one line and stops at 100 characters).
- **What is checked.** `validateHike` (`lib/hikes.js`) only says what is wrong before sending, with the messages of the mockup: *Enter a starting point.*, *Enter a destination.*, *Describe your route.*, *Choose the departure day and time.*, *The departure cannot be in the past.*, *Choose the return day and time.* and *The return must be after the departure.* (the same moment is not after). Once a save is tried the messages follow the form and go away as each field is fixed; the dialog brings the first field to fix, or the red note, into view. The server decides and checks again. `buildHikeRequest` trims the text and builds the body of `POST /api/hikes`. The fields stop at the limits of the server (start, destination and passage point 100 characters, route 500); only the route shows a counter (`TextArea`, *318 / 500*), in the style of the menu editor.
- **Saving.** All the controls are disabled while the hike is sent. What the dialog does with each answer:

| Answer | What the hiker sees |
|---|---|
| `201` | The dialog closes, the new hike takes its place in the list at once, and a blue note says "Your hike to *Passo Alpe Lunga* is registered. We emailed the confirmation to *giulia.rossi@example.com*."; the list is then loaded again, so it is the server's. The email is sent by the server |
| `401` | The login, which returns to `/hikes` |
| `409` with `HIKE_OVERLAP` | A red note in the dialog names the hike in the way, from `details.hike`: "These times overlap your hike to *Lago Chiaretto* (*Thu 15 Jul, 08:00 – 16:30*). Choose other times. Nothing has been saved." Every choice is kept |
| `400` with `DEPARTURE_IN_PAST` | The message under the departure, as when the client sees it, and "Nothing has been saved." under the form |
| another `400`, `403`, another `409` or `422` | A red note with the message of the server and "Nothing has been saved."; the dialog stays open |
| a network error, `5xx` | A red note: "Something went wrong on our side. Try again in a minute. Nothing has been saved." |

### Why it is built this way

- **The client has no business rules.** The server decides whether a party fits and where it sits; the client only shows it.
- **One place talks to the server.** If an endpoint changes, only `api/` changes.
- **The client knows who is logged in, but the server decides.** A page can hide a button or redirect a visitor, but that is only convenience: every protected endpoint checks the session again.

## 5. Authentication with server-side sessions

Only some endpoints need a login. The **public** ones stay open: the availability, the meals and menus, the content of the home page, and the login itself. Everything else needs a session. The login is a **server-side session**: a random id, kept in the database and sent to the browser in a cookie.

### The pieces

| Piece | Where | What it does |
|---|---|---|
| `UnauthorizedError` (`401`), `ForbiddenError` (`403`) | `domain/errors.js` | Already there; the middleware in `app.js` turns them into status codes |
| `login`, `logout`, `authenticate` | `usecases/` | Check the credentials and create or delete the session; given a session id, return the user or fail with `401`. Who may do what is checked here, on the user the controller hands over |
| `users`, `sessions`, `passwordResets` | `dao/` | Find a user by email; find and search the hikers (MH-07), create a hiker or a temporary hiker, change a password; create, find and delete a session; store the link of a password reset and use it once |
| `parseLogin`, `toUserDto` | `dto/` | Validate email and password; shape the user without the password hash |
| Login and logout controllers | `controllers/` | Call the use case, then set or clear the cookie. The cookie is an HTTP detail, so it never reaches a use case |
| `requireAuth` | `middleware/` | Reads the cookie, asks `authenticate` who is calling and puts the user in `req.user` |
| `POST /api/sessions`, `DELETE /api/sessions`, `GET /api/sessions/current` | `routes/` | Login, logout, and "who am I" for the client |
| `passwordHasher.js` | `src/` | `hash` and `verify`; the only file that knows the algorithm |

### Who can log in

Hikers, employees and the warden, with email and password. The role is stored with the user: `hiker`, `employee` or `warden`. A **temporary hiker** (the employee enters only a name and an optional phone) has no password, and the login refuses it.

### The session and the cookie

- At login the server creates a random id (32 random bytes) and stores in the `session` table the **hash** of the id, the user and the expiry. The id itself exists only in the cookie, so a copy of the database does not give access.
- The cookie is called `sid`. It is `HttpOnly` (JavaScript cannot read it), `SameSite=Lax`, `Secure` when the site is served over HTTPS, and it lasts as long as the session. The length of a session is a setting.
- Logout deletes the row and clears the cookie, so it really ends the login. A signed token could not be revoked.

### Login and a protected request

**Login.** The controller validates the body with the DTO. The `login` use case reads the user from the dao, asks the password hasher to check the password and creates the session. The controller sets the cookie and answers `201`. Wrong credentials or a user without a password give `401`, with the same message for both, so the answer does not tell which emails exist.

**A protected request.** The router puts `requireAuth` in front of the controller of that path. `requireAuth` reads the cookie and asks `authenticate`: an unknown or expired session gives `401` and the controller never runs. Otherwise `req.user` is set, the controller passes the user to the use case as a plain argument, and the use case answers `403` if the role is not allowed.

### Roles

`requireAuth` only answers "who is calling?". **Who may do what is a business rule**, so it stays in the use case and in `domain/` (for example, a warden can do everything an employee can, and only the warden closes a slot). The route says which endpoints need a login; the use case says which role.

### Attacks it takes into account

- **Cross-site requests (CSRF):** the cookie is `SameSite=Lax`, state is never changed by `GET`, and the API accepts only JSON bodies, which a form on another site cannot send.
- **Stealing the session from the page (XSS):** the cookie is `HttpOnly`, and React escapes what it draws.
- **Stolen database:** passwords are stored only as salted hashes and session ids only as hashes.
- **Guessing which emails exist:** the same answer and the same work for a wrong password and an unknown email. The request of a password reset (MH-07) also answers `204` whether the email has an account or not, and does not wait for the email.
- **A stolen password reset link:** only the hash of its token is stored, the link works once and for 24 hours, and a new request makes the previous link stop working.

Not designed yet, to be decided when it is needed: a limit on login attempts.

### Why sessions and not tokens

- **The server can end a session.** Logout and "this user can no longer log in" take effect at once.
- **Nothing to store in the browser.** The cookie is invisible to JavaScript.
- **One origin.** The client and the API share an origin (the Vite proxy in development, the same server in Docker), so cookies work without extra setup.
- The price is one indexed query per request, which is fine for a hut.

## 6. Docker

![Deployment](diagrams/structurizr-Deployment.png)

**Three containers**, started together with Docker Compose on one host:

- **`app`:** the API application. The image is built in two stages: the first builds the client with Vite, the second contains the server with its production dependencies and the built client. Express serves `/api` and the static client, and answers any other path with `index.html`, so the router of the client works. A path that is not a page of the client gets `index.html` too, so the client draws *Page not found*, but with status `404` (issue #284): `server/src/clientPages.js` lists the pages, and a test of the client (`client/test/pageNotFound.test.js`) fails if the router and that list differ. `isClientPage` reads a path as the router does: each part decoded (`/%68ikes` is `/hikes`), case and a final `/` ignored, and a path with a wrong encoding (`/hikes/%`) left as it is, so it is no page (`404`, not an error of the server).
- **`db`:** the official PostgreSQL image, with a named volume so the data survives when the container is replaced.
- **`mailpit`:** a test email service. It keeps every email and shows them on port `8025`, so no email leaves the machine. The end-to-end tests can read them through its API.

`docker-compose.yml` builds the image from the `Dockerfile`. For demos there is also a single image with the three in one container (`demo/Dockerfile`: the app image with PostgreSQL and Mailpit added, and `demo/entrypoint.sh` to start them), published to Docker Hub at the end of each sprint, so that someone with only Docker runs the whole app with one `docker run`.

The web client runs in the browser of each device: the visitor's, the employee's and the warden's. They all reach only the `app` container. With a real email service, the API reaches it outside the host with the SMTP settings given as environment variables.

**What the code offers to Docker**

| Need | How |
|---|---|
| The port | `PORT`, default `3001` |
| The database | `DATABASE_URL` |
| Time zone of the hut, session length, `Secure` cookie | `HUT_TIME_ZONE`, `SESSION_TTL_HOURS`, `COOKIE_SECURE` (set `COOKIE_SECURE=true` behind HTTPS) |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` |
| Serving the client | `CLIENT_DIR`, set in the image |
| Creating the tables | the container runs the migrations before it starts the server |
| Stopping | the server closes cleanly on `SIGTERM` |
| Knowing that it is ready | Compose waits for the database with `pg_isready` and for the API on its port |

**In development Docker is not needed.** Copy `server/.env.example` to `server/.env`, create the database with `npm run db:create`, apply the schema with `npm run db:migrate` (and `npm run db:seed` for the demo data). The server runs with `npm run dev` and the client with the Vite dev server, which forwards `/api` to the server.

The Docker files are `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `demo/Dockerfile`, `demo/entrypoint.sh` and the workflows `.github/workflows/docker.yml` and `.github/workflows/release.yml`. The commands, the demo accounts and the emails are in the [Docker demo guide](docker-demo.md).

## 7. CI/CD pipelines

The branches follow `feature/* → dev → qa → main`, and the pipelines follow the branches: each stage checks more than the one before.

```text
feature/* ──PR──▶ dev ──PR──▶ qa ──PR──▶ main
                   │           │          │
               integration     qa       deploy
```

| Workflow | When it runs | What it does |
|---|---|---|
| `branch-flow.yml` | every Pull Request into `dev`, `qa` or `main` | Checks the flow: who can merge into whom, that `qa` is promoted before a new batch, that the fixes of `qa` are back in `dev`, that a branch contains the current `dev` |
| `ci.yml` | every Pull Request into `dev`, `qa` or `main` | Installs, runs the lint and the tests of the server (against a PostgreSQL service, with `TEST_DATABASE_URL` set), the lint and the build of the client; for a Pull Request into `qa` or `main`, also the end-to-end tests with Playwright. When only Markdown files (`*.md`) or the mockups (everything in `docs/mockups/`) changed, a first job notices it and these checks are skipped; `sonarqube.yml` does not run either |
| `integration.yml` | push to `dev` | The checks of `ci.yml` again, on the merged `dev` |
| `qa.yml` | push to `qa` | The checks of `ci.yml`, end-to-end tests included, again on the merged `qa`; then the `qa` Docker image |
| `deploy.yml` | push to `main` | The checks of `ci.yml`, end-to-end tests included, one last time; then builds the client, keeps the build and delivers |
| `docker.yml` | called by `qa.yml`, `deploy.yml` and `release.yml`, after their checks | Builds the Docker image from the verified commit, for amd64, arm64, arm/v7, arm/v6 and s390x, and publishes it to GitHub, tagged `qa`, `latest` or the release; for a release, also the demo image (with the database inside) to Docker Hub, for amd64 and arm64 |
| `release.yml` | a Release published on GitHub, at the end of a sprint | Checks that the commit is in `main` and that the tag is a valid Docker tag, then calls `docker.yml` to publish the demo image to Docker Hub, tagged with the release (`sprint-2`) and `latest`, and updates the page of the image there with the [Docker demo guide](docker-demo.md) |
| `sonarqube.yml` | every Pull Request into `qa` and every push to `qa` | Runs the server tests with coverage and sends the analysis to SonarQube Cloud. No ruleset requires it. What it analyses, and why only `qa`, is in [SonarQube](sonarqube.md) |

**Branch protection.** The rules of `main`, `qa` and `dev` are in `.github/rulesets/`. The checks they require are the ones of `branch-flow.yml`: *Validate branch flow* on `main` and `qa`, *Qa is promoted to main* and *Dev has everything from qa* on `qa`, *Branch is up to date with dev* on `dev`. The checks of `ci.yml` are not required yet, so a red CI does not block a merge: the names to require are *Server: lint and tests* and *Client: lint and build* on every branch, and *E2E tests* on `qa` and `main` (see the [CI/CD test report](ci-cd-test-report.md)).

**Tests.** The tests are written on `qa`, by the people who test the batch. The pipelines of `dev` run the tests already merged. The end-to-end tests run on the Pull Requests into `qa` and `main`, so a new test runs before it merges into `qa`.

**How Docker fits.** The image is built and published by its own workflow, called on `qa` and `main` and only after the checks of that commit passed, so what is delivered is what was tested. The image of the app is published to GitHub's container registry (`ghcr.io`), as a public package: `qa` for the batch being tested, `latest` for the release. It is built for every architecture of its base image, so it runs on a PC and on a Mac with an Apple chip alike. The demo image, which has PostgreSQL and Mailpit inside, goes to Docker Hub only when the team publishes a Release at the end of a sprint (`release.yml`): a merge into `qa` or `main` never publishes there, so what is on Docker Hub changes only when the team decides. It needs the variable `DOCKERHUB_USERNAME` and the secret `DOCKERHUB_TOKEN` in the repository.
