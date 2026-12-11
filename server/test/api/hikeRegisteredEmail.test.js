// MH-20 email delivery: the API, database, use cases and nodemailer are real; only the external
// email service is replaced by the local inbox helper.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { startSmtpInbox } from '../helpers/smtpInbox.js';

const inbox = await startSmtpInbox();

// config.js reads these when it is first imported, so the files of src/ are imported after.
Object.assign(process.env, {
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(inbox.port),
  SMTP_USER: '',
  SMTP_PASSWORD: '',
  MAIL_FROM: 'QUOTA <no-reply@quota.example>',
});
const { app } = await import('../../src/app.js');
const { close, run } = await import('../../src/dao/db.js');

const EMAIL_PATTERN = 'mh20-email-%@example.com';
const clean = async () => {
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [EMAIL_PATTERN]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [EMAIL_PATTERN]);
};

const hikeBody = {
  destination: 'Passo Alpe Lunga',
  route: 'Via the Chiaretto lake',
  passagePoints: ['Viso Mozzo', 'Lago Chiaretto'],
  departureAt: '2090-07-18T07:30',
  returnAt: '2090-07-18T17:00',
};

const registerHiker = async (email) => {
  const agent = request.agent(app);
  await agent.post('/api/auth/register')
    .send({ firstName: 'Mara', lastName: 'Rossi', email, password: 'password123' })
    .expect(201);
  return agent;
};

beforeEach(async () => {
  await clean();
  inbox.clear();
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await clean();
  await close();
  await inbox.stop();
});

describe('MH-20 hike email delivery', () => {
  it('reaches the hiker who registered the hike, with its details', async () => {
    const hiker = await registerHiker('mh20-email-sent@example.com');

    await hiker.post('/api/hikes').send(hikeBody).expect(201);

    expect(inbox.emails).toHaveLength(1);
    const [email] = inbox.emails;
    expect(email.envelope).toEqual({ from: 'no-reply@quota.example', to: ['mh20-email-sent@example.com'] });
    expect(email.subject).toBe('Your hike is registered: Passo Alpe Lunga');
    for (const detail of [
      'Starting point: Rifugio Alpe Lunga',
      'Hike destination: Passo Alpe Lunga',
      'Return to: Rifugio Alpe Lunga',
      'Departure: 18 July 2090, 07:30',
      'Expected return: 18 July 2090, 17:00',
      '- Viso Mozzo\n- Lago Chiaretto',
    ]) {
      expect(email.text).toContain(detail);
    }
    expect(email.html).toContain('Viso Mozzo<br>Lago Chiaretto');
  });

  it('is not sent when the registration is refused', async () => {
    const hiker = await registerHiker('mh20-email-refused@example.com');
    await hiker.post('/api/hikes').send(hikeBody).expect(201);
    inbox.clear();

    await hiker.post('/api/hikes').send(hikeBody).expect(409);
    await hiker.post('/api/hikes').send({ ...hikeBody, destination: '' }).expect(400);
    await hiker.post('/api/hikes').send({
      ...hikeBody, start: 'Pian del Re', departureAt: '2090-07-19T07:30', returnAt: '2090-07-19T17:00',
    }).expect(400);

    expect(inbox.emails).toEqual([]);
  });

  it('when the email service refuses it, the hike stands', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const hiker = await registerHiker('mh20-email-failed@example.com');
    inbox.refuse = true;

    const saved = await hiker.post('/api/hikes').send(hikeBody).expect(201);

    expect((await hiker.get('/api/hikes')).body).toEqual([saved.body]);
    expect(inbox.emails).toEqual([]);
    expect(log).toHaveBeenCalledExactlyOnceWith(
      `The email about hike ${saved.body.id} was not sent:`,
      expect.objectContaining({ responseCode: 550 }),
    );
  });
});
