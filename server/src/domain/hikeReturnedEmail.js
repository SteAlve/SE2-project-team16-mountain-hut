/**
 * The email to the warden when a hiker ends a hike after the alerts started (MH-24, product owner #69): the
 * emergency is solved, and no more alerts are sent for the hike. Same layout, sender and colours as the
 * other emails (domain/emailLayout.js, mockup docs/mockups/emails, email 9). A pure function: sending it is
 * the job of the mailer.
 *
 * The name and the destination are typed by the hiker, so they are escaped in the HTML. The times are the
 * local time of the hut: 'YYYY-MM-DDTHH:MM'.
 */
import {
  closing, detailRow, emailPage, escapeHtml, linesHtml, moment, paragraph,
} from './emailLayout.js';

const END = 'No more alerts are sent for this hike.';
const TEXT = 'The hiker has ended the hike. The emergency is solved: you can stop any safety procedure you have started.';

export const hikeReturnedEmail = ({ to, firstName, lastName, destination, returnAt, finishedAt }) => {
  const name = `${firstName} ${lastName}`;
  const rows = [
    ['Hiker', name],
    ['Hike destination', destination],
    ['Expected return', moment(returnAt)],
    ['Back on', moment(finishedAt)],
  ];

  return {
    to,
    subject: `Hiker returned: ${name}`,
    text: [
      `${name} is back safely`,
      TEXT,
      '',
      ...rows.map(([label, value]) => `${label}: ${value}`),
      '',
      END,
    ].join('\n'),
    html: emailPage({
      heading: `${escapeHtml(name)} is back safely`,
      bodyHtml: `${paragraph(TEXT)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
                ${rows.map(([label, value]) => detailRow(label, linesHtml(value))).join('')}
              </table>${closing(END)}`,
    }),
  };
};
