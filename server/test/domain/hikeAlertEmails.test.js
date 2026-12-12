// MH-24 Identify overdue hikers: the emails to the warden, overdue (emails 7 and 8 of the mockup) and hiker
// returned (email 9).
import { describe, expect, it } from 'vitest';
import { hikeOverdueEmail } from '../../src/domain/hikeOverdueEmail.js';
import { hikeReturnedEmail } from '../../src/domain/hikeReturnedEmail.js';

const row = (label, value) => new RegExp(`>${label}</td>\\s*<td\\b[^>]*>${value}</td>`);

const overdue = {
  to: 'warden@quota.example',
  firstName: 'Mara',
  lastName: 'Rossi',
  hoursLate: 3,
  isLast: false,
  start: 'Pian del Re',
  destination: 'Passo Alpe Lunga',
  route: 'Via the Chiaretto lake',
  passagePoints: ['Viso Mozzo', 'Lago Chiaretto'],
  departureAt: '2090-07-17T07:30',
  returnAt: '2090-07-17T17:00',
};

describe('hikeOverdueEmail (MH-24, emails 7 and 8)', () => {
  it('has the recipient, the subject and the complete plain text', () => {
    const email = hikeOverdueEmail(overdue);

    expect(email.to).toBe('warden@quota.example');
    expect(email.subject).toBe('Overdue hiker: Mara Rossi (3 h late)');
    expect(email.text).toBe([
      'Mara Rossi is 3 hours late',
      'The hike has not been marked as ended.', '',
      'Hiker: Mara Rossi', 'Starting point: Pian del Re', 'Hike destination: Passo Alpe Lunga',
      'Route: Via the Chiaretto lake', 'Departure: 17 July 2090, 07:30', 'Expected return: 17 July 2090, 17:00', '',
      'Passage points, in order:', '- Viso Mozzo', '- Lago Chiaretto', '',
      'Next alert in 1 hour if the hike is still open.',
    ].join('\n'));
  });

  it('has the same details in the HTML, with the passage points in order', () => {
    const { html } = hikeOverdueEmail(overdue);

    expect(html).toMatch(/<h1\b[^>]*>Mara Rossi is 3 hours late<\/h1>/);
    expect(html).toContain('The hike has not been marked as ended.');
    for (const [label, value] of [
      ['Hiker', 'Mara Rossi'], ['Starting point', 'Pian del Re'], ['Hike destination', 'Passo Alpe Lunga'],
      ['Route', 'Via the Chiaretto lake'], ['Departure', '17 July 2090, 07:30'], ['Expected return', '17 July 2090, 17:00'],
      ['In order', 'Viso Mozzo<br>Lago Chiaretto'],
    ]) {
      expect(html).toMatch(row(label, value));
    }
    expect(html).toContain('Next alert in 1 hour if the hike is still open.');
    expect(html).not.toContain('Return to');
  });

  it('says at 6 hours that it is the last alert', () => {
    const { subject, text, html } = hikeOverdueEmail({ ...overdue, hoursLate: 6, isLast: true });

    expect(subject).toBe('Last alert: Mara Rossi (6 h late)');
    expect(text.startsWith('Mara Rossi is 6 hours late\n')).toBe(true);
    expect(text.endsWith('\nThis is the last alert for this hike.')).toBe(true);
    expect(text).not.toContain('Next alert');
    expect(html).toContain('This is the last alert for this hike.');
    expect(html).not.toContain('Next alert');
  });

  it('names the hut as the start and the end of a hike without a start', () => {
    const { text, html } = hikeOverdueEmail({ ...overdue, start: null });

    expect(text).toContain('Starting point: Rifugio Alpe Lunga\nHike destination: Passo Alpe Lunga\nReturn to: Rifugio Alpe Lunga\nRoute:');
    expect(html).toMatch(row('Starting point', 'Rifugio Alpe Lunga'));
    expect(html).toMatch(row('Return to', 'Rifugio Alpe Lunga'));
  });

  it('leaves the passage points out when there are none', () => {
    const { text, html } = hikeOverdueEmail({ ...overdue, passagePoints: [] });

    expect(text).not.toContain('Passage points');
    expect(text).toContain('Expected return: 17 July 2090, 17:00\n\nNext alert in 1 hour if the hike is still open.');
    expect(html).not.toContain('Passage points');
  });

  it('keeps the lines of the route in the HTML', () => {
    const { html } = hikeOverdueEmail({ ...overdue, route: 'First line\nSecond line' });

    expect(html).toMatch(row('Route', 'First line<br>Second line'));
  });

  it('escapes in the HTML everything the hiker typed', () => {
    const typed = (name) => `<b>${name}</b>`;
    const { text, html } = hikeOverdueEmail({
      ...overdue,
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

const returned = {
  to: 'warden@quota.example',
  firstName: 'Mara',
  lastName: 'Rossi',
  destination: 'Passo Alpe Lunga',
  returnAt: '2090-07-17T17:00',
  finishedAt: '2090-07-17T19:20',
};

describe('hikeReturnedEmail (MH-24, email 9, product owner #69)', () => {
  it('has the recipient, the subject and the complete plain text', () => {
    const email = hikeReturnedEmail(returned);

    expect(email.to).toBe('warden@quota.example');
    expect(email.subject).toBe('Hiker returned: Mara Rossi');
    expect(email.text).toBe([
      'Mara Rossi is back safely',
      'The hiker has ended the hike. The emergency is solved: you can stop any safety procedure you have started.', '',
      'Hiker: Mara Rossi', 'Hike destination: Passo Alpe Lunga',
      'Expected return: 17 July 2090, 17:00', 'Back on: 17 July 2090, 19:20', '',
      'No more alerts are sent for this hike.',
    ].join('\n'));
  });

  it('has the same details in the HTML', () => {
    const { html } = hikeReturnedEmail(returned);

    expect(html).toMatch(/<h1\b[^>]*>Mara Rossi is back safely<\/h1>/);
    expect(html).toContain('The emergency is solved: you can stop any safety procedure you have started.');
    for (const [label, value] of [
      ['Hiker', 'Mara Rossi'], ['Hike destination', 'Passo Alpe Lunga'],
      ['Expected return', '17 July 2090, 17:00'], ['Back on', '17 July 2090, 19:20'],
    ]) {
      expect(html).toMatch(row(label, value));
    }
    expect(html).toContain('No more alerts are sent for this hike.');
  });

  it('escapes in the HTML the names and the destination', () => {
    const typed = (name) => `<b>${name}</b>`;
    const { text, html } = hikeReturnedEmail({
      ...returned, firstName: typed('first'), lastName: typed('last'), destination: typed('destination'),
    });

    expect(html).not.toContain('<b>');
    for (const name of ['first', 'last', 'destination']) {
      expect(html).toContain(`&lt;b&gt;${name}&lt;/b&gt;`);
      expect(text).toContain(`<b>${name}</b>`);
    }
  });
});
