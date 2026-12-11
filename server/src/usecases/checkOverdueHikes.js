/**
 * Use case: the check of the hikes that are not back (MH-24). The server runs it every minute (index.js,
 * scheduler.js) and once at start-up. It does not remember anything between two runs: what it needs is in
 * the database, so a restart loses nothing.
 *
 * 1. Raises the overdue alerts. A hike that has started, is not finished and is 2 hours or more past its
 *    expected return gets the alert of the whole hours it is late now, from 2 to 6 (domain/overdueHike.js).
 *    Only the current level is raised, so after the server was down it raises one alert, not one for every
 *    missed hour (product owner, #52). After 6 hours there are no more.
 * 2. Raises the "hiker returned" alerts: a hike that had overdue alerts and was finished since (MH-22, the
 *    hiker ends it) gets one (product owner, #69). A hike finished before it was overdue gets nothing.
 * 3. Emails the warden the alerts not emailed yet: one email for each hike with the newest overdue alert, or
 *    the "hiker returned" one (domain/overdueHike.js, planAlertEmails). An email that fails is only logged and
 *    stays to send: the next run tries again. Nobody is written to when the hut has no warden, and the alert
 *    stays to send too, so it goes out as soon as there is one. An overdue email of a hike that is already
 *    finished is not sent.
 *
 * The pop-up of the staff does not depend on the emails: it reads the alerts (listHikeAlerts).
 *
 * Returns what it did: { overdueRaised, returnedRaised, emailsSent }.
 */
import { hikeOverdueEmail } from '../domain/hikeOverdueEmail.js';
import { hikeReturnedEmail } from '../domain/hikeReturnedEmail.js';
import {
  ALERT_KIND, alertHours, isLastAlert, overdueSinceMs, planAlertEmails,
} from '../domain/overdueHike.js';

export const makeCheckOverdueHikes = ({ hikes, hikeAlerts, users, clock, mailer, hutTimeZone }) => {
  const toLocal = (instant) => clock.localDateTime(instant.getTime(), hutTimeZone);

  const raiseOverdue = async (now) => {
    let raised = 0;
    const expectedBackBy = clock.instant(overdueSinceMs(now));
    const candidates = await hikes.findStartedUnfinished({ now, expectedBackBy });
    for (const hike of candidates) {
      const hoursLate = alertHours(hike.returnAt, now);
      if (hoursLate === null) continue;
      if (await hikeAlerts.insertOverdue({ hikeId: hike.id, hoursLate, createdAt: now })) raised += 1;
    }
    return raised;
  };

  const raiseReturned = async (now) => {
    let raised = 0;
    for (const { id } of await hikeAlerts.findFinishedWithoutReturnedAlert()) {
      if (await hikeAlerts.insertReturned({ hikeId: id, createdAt: now })) raised += 1;
    }
    return raised;
  };

  // The email of one alert to the wardens, in a single message.
  const emailOf = (alert, to) => {
    const common = {
      to,
      firstName: alert.firstName,
      lastName: alert.lastName,
      destination: alert.destination,
      returnAt: toLocal(alert.returnAt),
    };
    if (alert.kind === ALERT_KIND.RETURNED) {
      return hikeReturnedEmail({ ...common, finishedAt: toLocal(alert.finishedAt) });
    }
    return hikeOverdueEmail({
      ...common,
      hoursLate: alert.hoursLate,
      isLast: isLastAlert(alert.hoursLate),
      start: alert.start,
      route: alert.route,
      passagePoints: alert.passagePoints,
      departureAt: toLocal(alert.departureAt),
    });
  };

  const sendEmails = async (now) => {
    const toEmail = await hikeAlerts.findToEmail();
    if (toEmail.length === 0) return 0;

    const wardens = await users.findWardens();
    const to = wardens.map((warden) => warden.email).join(', ');
    let sent = 0;

    for (const { ids, send } of planAlertEmails(toEmail)) {
      if (send !== null && wardens.length === 0) {
        console.error(`The alert of hike ${send.hikeId} was not emailed: the hut has no warden.`);
        continue; // it stays to send: the next run tries again
      } else if (send !== null) {
        try {
          await mailer.send(emailOf(send, to));
          sent += 1;
        } catch (error) {
          console.error(`The email about the alert of hike ${send.hikeId} was not sent:`, error);
          continue; // it stays to send: the next run tries again
        }
      }
      if (ids.length > 0) await hikeAlerts.markEmailed({ ids, emailedAt: now });
    }
    return sent;
  };

  return async () => {
    const now = clock.now();
    const overdueRaised = await raiseOverdue(now);
    const returnedRaised = await raiseReturned(now);
    const emailsSent = await sendEmails(now);
    return { overdueRaised, returnedRaised, emailsSent };
  };
};
