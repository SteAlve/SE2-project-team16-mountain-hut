/**
 * The email to the warden when a hike is overdue (MH-24): one for each alert, at 2, 3, 4, 5 and 6 hours past
 * the expected return. The one at 6 hours says that it is the last alert. Same layout, sender and colours as
 * the other emails (domain/emailLayout.js, mockup docs/mockups/emails, emails 7 and 8). A pure function:
 * sending it is the job of the mailer.
 *
 * The names, the destination, the route and the passage points are typed by the hiker, so they are escaped
 * in the HTML. The times are the local time of the hut: 'YYYY-MM-DDTHH:MM'. A hike without a start (a legacy
 * hike) starts at the hut, and the email names it and adds the "Return to" row with the hut (#242, PR #261).
 */
import {
  closing, detailRow, emailPage, escapeHtml, FONT, HUT_NAME, INK, linesHtml, moment, paragraph,
} from './emailLayout.js';

const NEXT = 'Next alert in 1 hour if the hike is still open.';
const LAST = 'This is the last alert for this hike.';

export const hikeOverdueEmail = ({
  to, firstName, lastName, hoursLate, isLast, start, destination, route, passagePoints, departureAt, returnAt,
}) => {
  const name = `${firstName} ${lastName}`;
  const rows = [
    ['Hiker', name],
    ['Starting point', start ?? HUT_NAME],
    ['Hike destination', destination],
    ...(start === null ? [['Return to', HUT_NAME]] : []),
    ['Route', route],
    ['Departure', moment(departureAt)],
    ['Expected return', moment(returnAt)],
  ];
  const end = isLast ? LAST : NEXT;

  const pointsHtml = passagePoints.length === 0 ? '' : `
              <h2 style="${FONT}margin:24px 0 8px;color:${INK};font-size:16px;">Passage points</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${detailRow('In order', passagePoints.map(escapeHtml).join('<br>'))}
              </table>`;

  return {
    to,
    subject: isLast ? `Last alert: ${name} (${hoursLate} h late)` : `Overdue hiker: ${name} (${hoursLate} h late)`,
    text: [
      `${name} is ${hoursLate} hours late`,
      'The hike has not been marked as ended.',
      '',
      ...rows.map(([label, value]) => `${label}: ${value}`),
      ...(passagePoints.length === 0 ? [] : ['', 'Passage points, in order:', ...passagePoints.map((point) => `- ${point}`)]),
      '',
      end,
    ].join('\n'),
    html: emailPage({
      heading: `${escapeHtml(name)} is ${hoursLate} hours late`,
      bodyHtml: `${paragraph('The hike has not been marked as ended.')}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
                ${rows.map(([label, value]) => detailRow(label, linesHtml(value))).join('')}
              </table>${pointsHtml}${closing(end)}`,
    }),
  };
};
