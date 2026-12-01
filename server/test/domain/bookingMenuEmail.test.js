// MH-11 View meal details: the menu of the time in the emails of a booking (pure functions).
import { describe, expect, it } from 'vitest';
import {
  bookingCancelledEmail, bookingChangedEmail, bookingConfirmationEmail,
} from '../../src/domain/bookingConfirmation.js';

const booking = {
  email: 'mara.rossi@example.com',
  bookingId: 45,
  firstName: 'Mara',
  lastName: 'Rossi',
  date: '2090-11-04',
  startsAt: '12:00:00',
  endsAt: '13:00:00',
  partySize: 2,
};
const menu = '**Lunch**\n- Polenta with\n  - mushrooms *(vegetarian)*\n\nBread & water';
const NOTE = 'The menu can still change: the latest one is in My bookings.';

const EMAILS = [
  ['confirmation', (menuText) => bookingConfirmationEmail({ ...booking, menu: menuText })],
  ['changed', (menuText) => bookingChangedEmail({ ...booking, changedAt: '2090-11-01T11:00', menu: menuText })],
];

describe.each(EMAILS)('the menu in the %s email', (_name, emailWith) => {
  it('follows the details in the plain text, without bold and italic', () => {
    expect(emailWith(menu).text.endsWith([
      '', 'Menu:', 'Lunch', '- Polenta with', '  - mushrooms (vegetarian)', '', 'Bread & water', '', NOTE, '', 'See you at the hut!',
    ].join('\n'))).toBe(true);
  });

  it('is formatted in the HTML', () => {
    const { html } = emailWith(menu);
    expect(html).toContain('>Menu</h2>');
    expect(html).toContain('<strong>Lunch</strong>');
    expect(html).toContain('mushrooms <em>(vegetarian)</em>');
    expect(html).toContain('&bull;');
    expect(html).toContain('&#9702;');
    expect(html).toContain('Bread &amp; water');
    expect(html).toContain(NOTE);
  });

  it('is never read as HTML', () => {
    const { html } = emailWith('- Soup <b onclick="x">bold</b>');
    expect(html).not.toContain('<b onclick');
    expect(html).toContain('&lt;b onclick=&quot;x&quot;&gt;');
  });

  it('has no part when the time has no menu', () => {
    const { text, html } = emailWith(null);
    expect(text).not.toContain('Menu');
    expect(html).not.toContain('Menu');
  });

  it('comes after the dietary needs', () => {
    const requirements = [{ diets: ['VEGAN'], otherDiet: null, allergies: [], otherAllergy: null, otherRequests: null }];
    const { text } = bookingConfirmationEmail({ ...booking, requirements, menu });
    expect(text.indexOf('Dietary needs:')).toBeGreaterThan(-1);
    expect(text.indexOf('Menu:')).toBeGreaterThan(text.indexOf('Dietary needs:'));
  });
});

it('the email of a cancelled booking has no menu', () => {
  const { text, html } = bookingCancelledEmail({ ...booking, cancelledAt: '2090-11-01T11:00', menu });
  expect(text).not.toContain('Menu');
  expect(html).not.toContain('Polenta');
});
