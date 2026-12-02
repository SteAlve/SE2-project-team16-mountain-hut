/**
 * The confirmation email of a booking (MH-03): who receives it and what it says. A pure function:
 * sending it is the job of the mailer.
 *
 * It has an HTML version and a plain text one, for the email apps that do not show HTML. The HTML
 * uses tables and inline styles because that is what email apps support; the colours are the
 * tokens of the client (client/src/index.css).
 *
 * What it contains comes from the product owner (issue #24 and MH-03): the reference, the date and
 * time, the party size, the name and the party requirements (MH-05). Table numbers are left out on
 * purpose. Guests with exactly the same needs are shown once, with how many they are, as on the
 * Table booked screen. The menu of the time (MH-11) follows, formatted as on the pages, when the hut has
 * written it: it is the one of the moment of the email, so a note says where the latest one is.
 */
import { day, moment } from './emailLayout.js';
import { menuLines, parseMenu } from './menuText.js';
import { toHourMinute } from './time.js';

const PINE = '#1d4a3a';
const INK = '#10201a';
const STONE = '#66736d';
const LINE = '#d8dfda';
const MIST = '#eef2ef';
const BLAZE = '#e0352b';
const FONT = "font-family:Helvetica,Arial,sans-serif;";

const reference = (bookingId) => `QUOTA-${String(bookingId).padStart(5, '0')}`;

// A name is typed by the hiker, so it must never be read as HTML.
const escapeHtml = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const row = (label, value) => `
  <tr>
    <td style="${FONT}padding:12px 0;border-top:1px solid ${LINE};color:${STONE};font-size:14px;">${label}</td>
    <td align="right" style="${FONT}padding:12px 0;border-top:1px solid ${LINE};color:${INK};font-size:15px;font-weight:bold;">${value}</td>
  </tr>`;

// The words of the preset diets and allergies (domain/dietaryNeeds.js).
const NEED_LABELS = {
  VEGETARIAN: 'Vegetarian',
  VEGAN: 'Vegan',
  PESCATARIAN: 'Pescatarian',
  LACTOSE_FREE: 'Lactose-free',
  GLUTEN: 'Gluten',
  MILK: 'Milk',
  EGGS: 'Eggs',
  PEANUTS: 'Peanuts',
  TREE_NUTS: 'Tree nuts',
  FISH: 'Fish',
  SHELLFISH: 'Shellfish',
};

// One entry per different line of needs, with how many guests have it, in the order of the lines.
const groupNeeds = (requirements) => {
  const groups = new Map();
  for (const line of requirements) {
    const key = JSON.stringify([
      // Diets and allergies are text keys: sort them as text (SonarQube S2871).
      [...line.diets].sort((a, b) => a.localeCompare(b)), line.otherDiet, [...line.allergies].sort((a, b) => a.localeCompare(b)), line.otherAllergy, line.otherRequests,
    ]);
    const group = groups.get(key) ?? { ...line, guests: 0 };
    group.guests += 1;
    groups.set(key, group);
  }
  return [...groups.values()];
};

// The parts of a line, in the words of the hiker: allergies first, as the kitchen reads them.
const needParts = ({ diets, otherDiet, allergies, otherAllergy, otherRequests }) => {
  const allergyWords = [...allergies.map((code) => NEED_LABELS[code]), ...(otherAllergy ? [otherAllergy] : [])];
  const dietWords = [...diets.map((code) => NEED_LABELS[code]), ...(otherDiet ? [otherDiet] : [])];
  return {
    allergies: allergyWords.length ? `Allergies: ${allergyWords.join(', ')}` : null,
    diets: dietWords.length ? `Diet: ${dietWords.join(', ')}` : null,
    request: otherRequests ? `"${otherRequests}"` : null,
  };
};

const guests = (count) => `${count} ${count === 1 ? 'guest' : 'guests'}`;

const needsText = (groups) => groups.map((group) => {
  const { allergies, diets, request } = needParts(group);
  return `- ${guests(group.guests)}: ${[allergies, diets, request].filter(Boolean).join(' · ')}`;
});

const needsHtml = (groups) => {
  if (groups.length === 0) return '';
  const lines = groups.map((group) => {
    const { allergies, diets, request } = needParts(group);
    const parts = [
      allergies && `<span style="color:${BLAZE};font-weight:bold;">${escapeHtml(allergies)}</span>`,
      diets && escapeHtml(diets),
      request && `<span style="color:${STONE};font-style:italic;">${escapeHtml(request)}</span>`,
    ].filter(Boolean).join('<br>');
    return `
                <tr>
                  <td valign="top" style="${FONT}padding:10px 0;border-top:1px solid ${LINE};color:${STONE};font-size:14px;white-space:nowrap;">${guests(group.guests)}</td>
                  <td style="${FONT}padding:10px 0 10px 16px;border-top:1px solid ${LINE};color:${INK};font-size:14px;line-height:20px;">${parts}</td>
                </tr>`;
  }).join('');
  return `
              <h2 style="${FONT}margin:24px 0 8px;color:${INK};font-size:16px;">Dietary needs</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}
              </table>`;
};

const MENU_NOTE = 'The menu can still change: the latest one is in My bookings.';

const menuText = (menu) => (menu ? ['', 'Menu:', ...menuLines(menu), '', MENU_NOTE] : []);

// Email apps do not draw lists all in the same way: the marks are text, in a column of their own.
const BULLETS = { item: '&bull;', sub: '&#9702;' };
const BULLET_STYLE = { item: 'padding:0 8px 6px 0;', sub: 'padding:0 8px 6px 18px;' };

const runsHtml = (runs) => runs.map(({ text, bold, italic }) => {
  let html = escapeHtml(text);
  if (italic) html = `<em>${html}</em>`;
  if (bold) html = `<strong>${html}</strong>`;
  return html;
}).join('');

const menuRow = ({ kind, runs }) => {
  const text = `${FONT}color:${INK};font-size:14px;line-height:20px;`;
  if (kind === 'blank') return `
                <tr><td height="8" style="font-size:0;line-height:0;">&nbsp;</td></tr>`;
  if (kind === 'line') return `
                <tr><td style="${text}padding:0 0 6px;">${runsHtml(runs)}</td></tr>`;
  return `
                <tr><td><table role="presentation" cellpadding="0" cellspacing="0"><tr>
                  <td valign="top" style="${FONT}color:${STONE};font-size:14px;line-height:20px;${BULLET_STYLE[kind]}">${BULLETS[kind]}</td>
                  <td style="${text}padding:0 0 6px;">${runsHtml(runs)}</td>
                </tr></table></td></tr>`;
};

const menuHtml = (menu) => (menu ? `
              <h2 style="${FONT}margin:24px 0 8px;color:${INK};font-size:16px;">Menu</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${LINE};"><tr><td height="10" style="font-size:0;line-height:0;">&nbsp;</td></tr>${parseMenu(menu).map(menuRow).join('')}
              </table>
              <p style="${FONT}margin:4px 0 0;color:${STONE};font-size:13px;line-height:20px;">${MENU_NOTE}</p>` : '');

const blazeBar = (color) => `<td width="28" height="6" style="background:${color};font-size:0;line-height:0;">&nbsp;</td>`;

const SEE_YOU = 'See you at the hut!';

const toHtml = ({ title, intro, rows, needs, menu = null, end = SEE_YOU }) => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:${MIST};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${MIST};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background:${PINE};padding:28px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:12px;">
                <tr>${blazeBar(BLAZE)}${blazeBar('#ffffff')}${blazeBar(BLAZE)}</tr>
              </table>
              <div style="${FONT}color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:4px;">QUOTA</div>
              <div style="${FONT}color:#9db3a9;font-size:12px;letter-spacing:1px;margin-top:4px;">RIFUGIO ALPE LUNGA &middot; 2.450 M</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="${FONT}margin:0 0 8px;color:${INK};font-size:26px;">${title}</h1>
              <p style="${FONT}margin:0 0 24px;color:${STONE};font-size:15px;line-height:22px;">${intro}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${rows.map(([label, value]) => row(label, value)).join('')}
              </table>${needsHtml(needs)}${menuHtml(menu)}
              <p style="${FONT}margin:24px 0 0;color:${INK};font-size:15px;">${end}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

// The parts the emails share: the rows of the booking and the dietary needs.
const bookingParts = ({ bookingId, firstName, lastName, date, startsAt, endsAt, partySize, requirements = [] }) => {
  const name = `${firstName} ${lastName}`;
  const ref = reference(bookingId);
  const slotTime = `${toHourMinute(startsAt)}–${toHourMinute(endsAt)}`;
  return {
    name,
    ref,
    needs: groupNeeds(requirements),
    rows: [
      ['Booking reference', ref],
      ['Name', name],
      ['Date', day(date)],
      ['Time', slotTime],
      ['Party size', partySize],
    ],
  };
};

const toText = ({ hello, lead, rows, needs, menu = null, end = SEE_YOU }) => [
  hello,
  '',
  lead,
  '',
  ...rows.map(([label, value]) => `${label}: ${value}`),
  ...(needs.length ? ['', 'Dietary needs:', ...needsText(needs)] : []),
  ...menuText(menu),
  '',
  end,
].join('\n');

const htmlRows = (rows) => rows.map(([label, value]) => [label, escapeHtml(String(value))]);

export const bookingConfirmationEmail = ({ email, menu = null, ...booking }) => {
  const { name, ref, needs, rows } = bookingParts(booking);

  return {
    to: email,
    subject: `Your table is booked (${ref})`,
    text: toText({ hello: `Hello ${name},`, lead: 'Your table is booked. These are the details:', rows, needs, menu }),
    html: toHtml({
      title: 'Your table is booked',
      intro: `Hello ${escapeHtml(name)}, here are the details of your booking.`,
      rows: htmlRows(rows),
      needs,
      menu,
    }),
  };
};

/**
 * The email after a hiker changed a booking (MH-06). It keeps the booking reference, so it says
 * clearly that the booking changed, when, and that these details replace the ones of the earlier
 * emails with the same reference. changedAt is the local time of the hut: 'YYYY-MM-DDTHH:MM'.
 */
export const bookingChangedEmail = ({ email, changedAt, menu = null, ...booking }) => {
  const { name, ref, needs, rows } = bookingParts(booking);
  const changedRows = [...rows, ['Changed on', moment(changedAt)]];
  const replaces = `These details replace the ones of the earlier emails for booking ${ref}.`;

  return {
    to: email,
    subject: `Your booking has changed (${ref})`,
    text: toText({
      hello: `Hello ${name},`,
      lead: `Your booking has changed. ${replaces} The new details:`,
      rows: changedRows,
      needs,
      menu,
    }),
    html: toHtml({
      title: 'Your booking has changed',
      intro: `Hello ${escapeHtml(name)}, here are the new details of your booking. ${replaces}`,
      rows: htmlRows(changedRows),
      needs,
      menu,
    }),
  };
};

/**
 * The email after a hiker cancelled a booking (MH-08): the details of the booking that was
 * cancelled and when. It has no dietary needs and no menu: the booking no longer exists. cancelledAt is the local
 * time of the hut: 'YYYY-MM-DDTHH:MM'.
 */
export const bookingCancelledEmail = ({ email, cancelledAt, ...booking }) => {
  const { name, ref, rows } = bookingParts({ ...booking, requirements: [] });
  const cancelledRows = [...rows, ['Cancelled on', moment(cancelledAt)]];
  const lead = `has been cancelled. The seats are free again for other guests.`;
  const end = 'We hope to see you at the hut another time.';

  return {
    to: email,
    subject: `Your booking has been cancelled (${ref})`,
    text: toText({
      hello: `Hello ${name},`,
      lead: `Your booking ${ref} ${lead}`,
      rows: cancelledRows,
      needs: [],
      end,
    }),
    html: toHtml({
      title: 'Your booking has been cancelled',
      intro: `Hello ${escapeHtml(name)}, your booking ${ref} ${lead}`,
      rows: htmlRows(cancelledRows),
      needs: [],
      end,
    }),
  };
};
