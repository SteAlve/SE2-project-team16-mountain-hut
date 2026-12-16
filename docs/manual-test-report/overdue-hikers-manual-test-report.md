# MH-24 - Identify overdue hikers frontend manual test report

## Scope and result

This report documents a **manual browser test session** of **MH-24 - Identify overdue hikers** in the QUOTA Mountain Hut application. The tester verified, as the staff, the pop-up **Overdue hikers** that opens at login, how it is closed and remembered by the browser, who can see it, the emails that the warden receives for the first alerts, the three states of **Active hikes** and the layout on a phone. It also covers an overdue hiker who ends the hike (the pop-up **Hiker returned** and the email to the warden) and records that a hike ended before it is 2 hours late raises no alert.

The checks follow the [MH-24 E2E scenarios](../e2e-definitions/MH-24-identify-overdue-hikers-e2e-scenarios.md), the [Overdue hikers mockup](../mockups/overdue-hikers/README.md), the product owner's clarifications (PO issues 52, 64 and 69) and the actual observable frontend behaviour.

**Result: 11 manual checks performed, 11 Pass, 0 Fail.** No defect was found.

| Run details | Value |
| --- | --- |
| Date | 15 December 2026; MH24-M06 was repeated on 16 December, after the review |
| Tester | Stefano Alverino |
| Branch / commit | `qa` / `26b0af8` |
| Environment | Local QUOTA deployment using Docker Compose, built from the source (`docker compose up --build`) |
| Application | `http://localhost:3001` (frontend and API) |
| Email capture | Mailpit, `http://localhost:8025` |
| Responsive viewports | **390 × 844** and 320 px wide |
| Database | PostgreSQL database of the Docker Compose application, seeded with `docker compose exec app node scripts/seed.js` on the test day. The seed creates five demo hikes: one on time, one late for 45 minutes, one late for 1 h 50, one overdue for 3 hours and one overdue for 7 hours |
| Test accounts | Seeded employee: James Taylor (`james.taylor@quota.example`); seeded warden: Emily Parker (`emily.parker@quota.example`); seeded hikers: Lucas Bennett (`lucas.bennett@quota.example`) and Luca Bianchi (`luca.bianchi@quota.example`), who ended their hikes in MH24-M10 and MH24-M11. The demo hikes of Paolo Greco, Marta Conti and Giulia Rossi were only read, as the staff |

`qa` does not have the frontend of MH-23 yet, so the cards of **Active hikes** have no **Show party members** button.

## Summary

### What worked

| Group | What was verified | Checks |
| --- | --- | --- |
| Pop-up | The dialog at login with two overdue hikers, **Close** remembered by the browser, **Escape**, **View active hikes** | M01, M04 - M06 |
| Emails | The two emails to the warden, their number and their content | M02, M03 |
| Access | A hiker and a visitor never see the pop-up; the answer of the API | M07 |
| Active hikes | The three states of the five demo hikes | M08 |
| Layout | The pop-up and **Active hikes** on a phone | M09 |
| Before the first alert | A hike ended before it is 2 hours late | M10 |
| Return of an overdue hiker | The pop-up **Hiker returned** and the email to the warden | M11 |

### Findings

No defect was found in the checks of this session.

## Checklist

Result: ✅ pass, ❌ fail. The table below uses the numbering of this report. Times are the local times of the hut.

### Overdue hikers of MH-24

| ID | Manual check | Expected | Result | Observed behavior |
| --- | --- | --- | --- | --- |
| MH24-M01 | About one minute after the seed, log in as the employee James Taylor. | The dialog **Overdue hikers** opens with 2 rows: Luca Bianchi (`Lago Chiaretto · back by HH:MM`, `6 h · last alert`) first, then Giulia Rossi (`Passo Alpe Lunga · back by HH:MM`, `3 h late`). It has the text `Not back 2 hours or more after the expected time.` and the buttons **Close** and **View active hikes**. There is no row for Paolo Greco, Marta Conti or Lucas Bennett. | ✅ | |
| MH24-M02 | Open Mailpit after the first checks of the server and again after 3 or 4 minutes. | There are exactly two emails, both to Emily Parker: `Last alert: Luca Bianchi (6 h late)` and `Overdue hiker: Giulia Rossi (3 h late)`. Nothing is sent to James Taylor or to a hiker, and no email is added in the following minutes. | ✅ | Checked in Mailpit and in the database: two emails, one for each alert, and each alert emailed once. |
| MH24-M03 | Open the two emails. | The title reads `<name> is N hours late`. The rows show the starting point and the return point (*Rifugio Alpe Lunga*), the hike destination, the route, the departure, the expected return and the passage points in order. The email of Giulia Rossi ends with `Next alert in 1 hour if the hike is still open.` and the one of Luca Bianchi with `This is the last alert for this hike.` | ✅ | |
| MH24-M04 | Press **Close**. Reload the page, then log out and log in again as James Taylor, then log in as the warden in the same browser. | **Close** goes back to the page as it was. The dialog does not open again: the browser remembers it, not the user. | ✅ | |
| MH24-M05 | In a private window, log in as the warden Emily Parker. Press **Escape**, then reload. | The same dialog opens, as it is a new browser. **Escape** closes it like **Close** and it does not come back after the reload. | ✅ | |
| MH24-M06 | In the first browser, delete the keys `quota.dismissedHikeAlert.*` of the local storage and reload. Press **View active hikes**. Delete the keys again, because **View active hikes** closes the notifications too, and reload on **Active hikes**. | The dialog opens again. **View active hikes** closes it and opens **Active hikes**. After the second deletion, the dialog opens on **Active hikes** with only **Close**. | ✅ | Repeated after the review: with the keys kept, a reload did not open the dialog again; with the keys deleted a second time, the dialog on **Active hikes** had only **Close**. |
| MH24-M07 | As the hiker Lucas Bennett and as a visitor, browse the pages and request `/api/staff/hike-alerts`. | The dialog is never shown. The request is answered 403 for the hiker and 401 for the visitor. | ✅ | The request of the visitor was repeated from the command line after the session and answered 401. |
| MH24-M08 | As staff, open **Active hikes**. | There are 5 cards. Paolo Greco is green, `On time`. Marta Conti is yellow, `Late`. Lucas Bennett is yellow, `1 h late`. Giulia Rossi is red, `Overdue`, `3 h late`. Luca Bianchi is red, `Overdue`, `6 h late`. The times of return are the same as those of the dialog, and **Good to know** has the line on the colours. | ✅ | |
| MH24-M09 | Repeat the dialog (after deleting the keys as in M06) and **Active hikes** at 390 and 320 px wide. | No horizontal scroll. The dialog keeps 16 px on each side, the name and the badge go to a second line when they do not fit, and **Close** and **View active hikes** are visible. The cards are readable. | ✅ | |
| MH24-M10 | As the hiker Lucas Bennett, who is about 1 h 55 late, end the hike before it is 2 hours late. | No alert is created for that hike, so the staff gets no pop-up and the warden no email. The hike leaves **Active hikes**. | ✅ | Checked in the database: the hike was finished at 18:40:00 and has no alert. Mailpit holds only the two emails of M02, none about Lucas Bennett. |
| MH24-M11 | As the hiker Luca Bianchi, who is overdue for 6 hours and whose last alert was already emailed, open **My hikes**, press **End hike** and choose **I'm back safely**. As staff, wait for the next check, or reload. | The staff sees the dialog **Hiker returned** with Luca Bianchi (`Lago Chiaretto · back at HH:MM`, the time the hike was ended, and `Safe` in green), the text `The emergency is solved: you can stop any safety procedure you have started.` and only the button **Close**. The hike leaves **Active hikes**. The warden receives one email `Hiker returned: Luca Bianchi`; the hiker receives none. | ✅ | Checked in the database and in Mailpit: the hike was finished at 18:56:00 and the alert *returned* was created and emailed at 18:57:01. One email to Emily Parker only, with `Expected return: 15 December 2026, 11:35` and `Back on: 15 December 2026, 18:56`, and no other email was added. |

## Observations

| ID | Observation |
| --- | --- |
| O-01 | Ending a hike sends no email by itself (decision of the MH-22 mockup). The email **Hiker returned** is sent only when the warden had been told that the hiker was late (PO issue 69), so it is not expected for a hike like that of Lucas Bennett in MH24-M10, and it is sent for Luca Bianchi in MH24-M11. |
| O-02 | The browser remembers a closed notification with a key `quota.dismissedHikeAlert.<id>` in its local storage (`client/src/hooks/useStaffHikeAlerts.js`). This is what MH24-M04 to M06 rely on. |

## Sources

- [MH-24 - Identify overdue hikers](https://github.com/SE2-Polito/AY26-27-Mountain-Hut/blob/main/stories/MH-24.md)
- [MH-24 E2E scenarios](../e2e-definitions/MH-24-identify-overdue-hikers-e2e-scenarios.md)
- [Overdue hikers mockup](../mockups/overdue-hikers/README.md)
- [Emails mockup](../mockups/emails/README.md), emails 7, 8 and 9
- Product owner's clarifications, PO issues 52, 64 and 69
