# Page not found mockup (issue #284)

Mockup for the enhancement [#284](https://github.com/SteAlve/SE2-project-team16-mountain-hut/issues/284) "Page not found page for unknown URLs". No story: it is for the whole app, for every role and when nobody is logged in.

> **What happened:** typing `/hikes/999`, or any path that does not exist, silently opens the home page, so a mistyped or old link gives no explanation.
>
> **What is expected:** a "Page not found" page with a link back to the home page or to **My hikes**.

It was found by the manual test of MH-22 (observation O-04 of the confirm safe arrival manual test report). Today every unknown path is sent to `/` (`<Route path="*" element={<Navigate to="/" replace />} />` in `client/src/App.jsx`). With this mockup it opens a page that says so, at the address that was typed.

**Figma (source of truth):** page *#284 Page not found* in [Mountain Hut – Mockups (Team 16)](https://www.figma.com/design/VlTombwHX1DQ7yB2x4U5Yx?node-id=1178-126). The page is built like *Staff only* ([login mockup](../login/README.md), screen 7 and phone screen 10): the big title, one line of text and the primary button, with an illustration in place of the trail blaze. The navbars, the button and the phone bars are instances from the *Components* page. This issue adds one component there:

- *Illustration / Page not found*: the mountains of the hut, and a trail that stops at a signpost. Its two plates are painted red-white-red like the CAI signs (the trail blaze of the brand) and read **404** and **? h**, the time to a destination that is not there. Light greens of the palette (`moss-soft`, `line`, `stone`); the edges fade into the `mist` page background. 320 × 200 px.

Same QUOTA brand, colours and fonts.

## Rules on these screens

| Source | Rule |
|---|---|
| Issue #284 | An address that does not exist opens a "Page not found" page, no longer the home page. |
| Issue #284 | The page has a way back to the home page (*The hut*) or to the page the user was looking for (**My hikes** for `/hikes/999`). |
| Team decision | The page is for every address that is not a page of the app, for hikers, employees, the warden and visitors who are not logged in. |
| Team decision | The address stays in the address bar as it was typed (no redirect), so the user can correct it. The text shows it. |
| Team decision | The button goes to the closest page of the role (see *The button* below). A link under it goes to The hut. |
| Team decision | Nothing is asked to the API: the page is drawn by the browser, from the routes of the client. In Docker the server answers these addresses with `index.html` and the status `404`, so they are a 404 for the browser too. |

## Screens

| # | Screen | Image |
|---|---|---|
| 1 | A hiker opens an old link (`/hikes/999`) | ![A hiker opens an old link](01-hiker-old-link.png) |
| 2 | The same address for an employee: no page of the staff is close to it | ![Staff: no page close to the address](02-staff-no-close-page.png) |
| 3 | Nobody logged in | ![Not logged in](03-not-logged-in.png) |

### On a phone

The same page in a phone browser, as *Staff only* on a phone: each sentence on its own line, and the title (44 px) and the illustration are smaller. The menu has no page highlighted.

| # | Screen | Image |
|---|---|---|
| 1 | A hiker opens an old link | ![A hiker opens an old link on a phone](phone/01-hiker-old-link.png) |
| 2 | Nobody logged in | ![Not logged in on a phone](phone/02-not-logged-in.png) |

## Fields and rules

### The page

| Part | Rule |
|---|---|
| Where | Under the navbar of the role (`AppLayout`), or the navbar of the visitor. No navbar link is highlighted, because the page is none of them. |
| Illustration | Above the title, 320 × 200 px (272 × 170 on a phone). It only decorates: an SVG in `client/src/assets/` with empty `alt` (or `aria-hidden`), so screen readers start from the title. The plate texts are drawn in the SVG, not page text. |
| Title | **Page not found**. Barlow Condensed Bold, 56 px (44 px on a phone). |
| Text | "There is no page at *address*. The link may be mistyped or out of date." The address is the path that was typed, query included, in IBM Plex Mono. On a phone the two sentences are on two lines. |
| Button | Primary, large: **Go to *page*** (see *The button*). |
| Link | "or go to **The hut**", to the home page `/`. Left out when the button already goes to The hut (a visitor on screen 3). |
| Address bar | Unchanged: the page is shown at the address that was typed. *Back* in the browser goes to the page before it. |

### The button

It goes to the page the user was most likely looking for:

1. The page of the navbar of the role whose address the wrong one starts with, at a `/`: `/hikes/999` is under `/hikes`, so a hiker gets **Go to My hikes** (screen 1); `/bookings/12` gives **Go to My bookings**. The hut (`/`) does not count here.
2. Otherwise the start page of the role, as after login (`START_PAGE` in `client/src/lib/roles.js`): **Go to Book a table** for a hiker, **Go to Slots & tables** for an employee or the warden (screen 2: `/hikes` is a page of the hikers, not of the staff).
3. Nobody logged in: the same with the public pages (`/book/...` gives **Go to Book a table**), otherwise **Go to The hut** (screen 3).

### What does not change

| Case | What the user sees |
|---|---|
| A page that exists, opened without login (`/hikes`, `/slots`…) | The login, with "Log in to *page*.", as before ([login mockup](../login/README.md), screen 4). |
| A hiker on a staff page (`/slots`, `/hikes/active`…) | *Staff only*, as before. |
| An employee or the warden on a hiker page (`/bookings`, `/hikes`) | Their start page, as before. |
| An employee or the warden with an overdue hiker ([MH-24](../overdue-hikers/README.md)) | The pop-up opens on this page too, as on any page. |
| A page that exists but whose data is missing (a booking cancelled meanwhile, a hike already finished) | The messages of that page. |
| An unknown address under `/api` | The JSON answer `404` of the server, unchanged. |

## Left out on purpose

- A search box, or a list of every page of the app.
- Telling the server or logging the wrong addresses.
- A different page for an address that existed in an older version of the app.

The names and the addresses of the screens are examples.
