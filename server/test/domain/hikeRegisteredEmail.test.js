import { describe, expect, it } from 'vitest';
import { hikeRegisteredEmail } from '../../src/domain/hikeRegisteredEmail.js';

const details = {
  email: 'mara@example.com',
  firstName: 'Mara',
  lastName: 'Rossi',
  start: null,
  destination: 'Passo Alpe Lunga',
  route: 'Via the Chiaretto lake',
  passagePoints: ['Viso Mozzo', 'Lago Chiaretto'],
  departureAt: '2090-07-18T07:30',
  returnAt: '2090-07-19T17:00',
  registeredAt: '2090-07-17T12:01',
};

describe('hikeRegisteredEmail (MH-20, email mockup 6)', () => {
  it('has the recipient, the subject and the complete plain text', () => {
    const email = hikeRegisteredEmail(details);

    expect(email.to).toBe(details.email);
    expect(email.subject).toBe('Your hike is registered: Passo Alpe Lunga');
    expect(email.text).toBe([
      'Hello Mara Rossi,', '',
      'Your hike is registered. These are the details:', '',
      'Name: Mara Rossi', 'Party size: Not specified', 'Starting point: Rifugio Alpe Lunga',
      'Hike destination: Passo Alpe Lunga', 'Return to: Rifugio Alpe Lunga',
      'Route: Via the Chiaretto lake', 'Departure: 18 July 2090, 07:30',
      'Expected return: 19 July 2090, 17:00', 'Registered on: 17 July 2090, 12:01', '',
      'Passage points, in order:', '- Viso Mozzo', '- Lago Chiaretto', '',
      'Have a good hike!',
    ].join('\n'));
  });

  it('has the same details in the HTML, with the passage points in order', () => {
    const { html } = hikeRegisteredEmail(details);

    expect(html).toMatch(/<h1\b[^>]*>Your hike is registered<\/h1>/);
    for (const [label, value] of [
      ['Name', 'Mara Rossi'], ['Starting point', 'Rifugio Alpe Lunga'], ['Hike destination', 'Passo Alpe Lunga'],
      ['Return to', 'Rifugio Alpe Lunga'],
      ['Route', 'Via the Chiaretto lake'], ['Departure', '18 July 2090, 07:30'],
      ['Expected return', '19 July 2090, 17:00'], ['Registered on', '17 July 2090, 12:01'],
      ['In order', 'Viso Mozzo<br>Lago Chiaretto'],
    ]) {
      expect(html).toMatch(new RegExp(`>${label}</td>\\s*<td\\b[^>]*>${value}</td>`));
    }
    expect(html).toContain('Have a good hike!');
  });

  it('shows the recorded legacy start and omits the return location in both formats', () => {
    const { text, html } = hikeRegisteredEmail({ ...details, start: 'Pian del Re' });

    expect(text).toContain('Starting point: Pian del Re\nHike destination: Passo Alpe Lunga');
    expect(text).not.toContain('Return to:');
    expect(text).toContain('Expected return: 19 July 2090, 17:00');
    expect(html).toMatch(/>Starting point<\/td>\s*<td\b[^>]*>Pian del Re<\/td>/);
    expect(html).not.toContain('>Return to</td>');
    expect(html).toMatch(/>Expected return<\/td>\s*<td\b[^>]*>19 July 2090, 17:00<\/td>/);
  });

  it('leaves the passage points out when there are none', () => {
    const { text, html } = hikeRegisteredEmail({ ...details, passagePoints: [] });

    expect(text).not.toContain('Passage points');
    expect(html).not.toContain('Passage points');
  });

  it('keeps the lines of the route in the HTML', () => {
    const { html } = hikeRegisteredEmail({ ...details, route: 'First line\nSecond line' });

    expect(html).toContain('>First line<br>Second line</td>');
  });

  it('escapes in the HTML everything the hiker typed', () => {
    const typed = (name) => `<b>${name}</b>`;
    const { text, html } = hikeRegisteredEmail({
      ...details,
      firstName: typed('first'),
      lastName: typed('last'),
      start: typed('start'),
      destination: typed('destination'),
      route: typed('route'),
      passagePoints: [typed('point')],
    });

    expect(html).not.toContain('<b>');
    for (const name of ['first', 'last', 'start', 'destination', 'route', 'point']) {
      expect(html).toContain(`&lt;b&gt;${name}&lt;/b&gt;`);
      expect(text).toContain(`<b>${name}</b>`);
    }
  });
});
