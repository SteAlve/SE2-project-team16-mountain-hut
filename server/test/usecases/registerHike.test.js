import { afterEach, describe, expect, it, vi } from 'vitest';
import { clock as realClock } from '../../src/clock.js';
import { ForbiddenError, ValidationError } from '../../src/domain/errors.js';
import { makeRegisterHike } from '../../src/usecases/registerHike.js';
import { makeRegisterHikeAndNotify } from '../../src/usecases/registerHikeAndNotify.js';

const zone = 'Europe/Rome';
const hiker = { id: 7, role: 'HIKER', firstName: 'Mara', lastName: 'Rossi', email: 'mara@example.com' };
const input = {
  user: hiker,
  start: null,
  destination: 'Passo Alpe Lunga',
  route: 'Via the Chiaretto lake',
  passagePoints: ['Viso Mozzo'],
  departureAt: '2090-07-18T07:30',
  returnAt: '2090-07-18T17:00',
};
const now = realClock.at('2090-07-17', '12:00', zone);

const departure = realClock.at('2090-07-18', '07:30', zone);
const back = realClock.at('2090-07-18', '17:00', zone);
const savedHike = {
  id: 12,
  start: null,
  destination: input.destination,
  route: input.route,
  passagePoints: input.passagePoints,
  departureAt: departure,
  returnAt: back,
  createdAt: realClock.at('2090-07-17', '12:01', zone),
};

// `inserted: null` is the answer of the DAO when the database refuses an overlap.
const setup = ({ inserted = savedHike, overlapping = null, current = now } = {}) => {
  const hikes = {
    insert: vi.fn().mockResolvedValue(inserted),
    findOverlapping: vi.fn().mockResolvedValue(overlapping),
  };
  const clock = {
    at: vi.fn(realClock.at),
    now: vi.fn(() => current),
    localDateTime: vi.fn(realClock.localDateTime),
  };
  return { hikes, clock, register: makeRegisterHike({ hikes, clock, hutTimeZone: zone }) };
};

afterEach(() => vi.restoreAllMocks());

describe('registerHike', () => {
  it('saves known companions with an unknown total', async () => {
    const partyMembers = [{ firstName: 'Ada', lastName: 'Rossi', phone: null }];
    const test = setup({ inserted: { ...savedHike, partySize: null, partyMembers } });
    await expect(test.register({ ...input, partyMembers })).resolves.toMatchObject({ partySize: null, partyMembers });
    expect(test.hikes.insert).toHaveBeenCalledWith(expect.objectContaining({ partySize: null, partyMembers }));
  });

  it('rejects a total that excludes an identified companion before saving', async () => {
    const test = setup();
    await expect(test.register({
      ...input, partySize: 1, partyMembers: [{ firstName: 'Ada', lastName: 'Rossi', phone: null }],
    })).rejects.toThrow(ValidationError);
    expect(test.hikes.insert).not.toHaveBeenCalled();
  });
  it('rejects the registering hiker as one of the other members before saving (#296)', async () => {
    const test = setup();
    await expect(test.register({
      ...input, partyMembers: [{ firstName: hiker.firstName, lastName: hiker.lastName.toUpperCase(), phone: null }],
    })).rejects.toThrow(ValidationError);
    expect(test.hikes.insert).not.toHaveBeenCalled();
  });
  it('converts local times, saves the hike and returns local times', async () => {
    const test = setup();

    await expect(test.register(input)).resolves.toMatchObject({
      id: 12,
      destination: input.destination,
      passagePoints: ['Viso Mozzo'],
      departureAt: input.departureAt,
      returnAt: input.returnAt,
      registeredAt: '2090-07-17T12:01',
    });
    expect(test.hikes.insert).toHaveBeenCalledWith({
      hikerId: hiker.id,
      start: null,
      destination: input.destination,
      route: input.route,
      passagePoints: ['Viso Mozzo'],
      departureAt: departure,
      returnAt: back,
      partySize: null,
      partyMembers: [],
    });
  });

  it('rejects a custom starting point before writing a hike', async () => {
    const test = setup();

    await expect(test.register({ ...input, start: 'Pian del Re' })).rejects.toThrow(ValidationError);
    expect(test.hikes.insert).not.toHaveBeenCalled();
  });

  it('accepts a departure in the current minute but rejects one in the past', async () => {
    // 45 seconds into the minute: the times of a hike have no seconds (#172).
    const current = realClock.at('2090-07-18', '07:30:45', zone);
    const test = setup({ current });
    await expect(test.register({ ...input, departureAt: '2090-07-18T07:30' })).resolves.toMatchObject({ id: 12 });
    expect(test.hikes.insert).toHaveBeenCalledOnce();

    const past = setup({ current });
    await expect(past.register({ ...input, departureAt: '2090-07-18T07:29' })).rejects.toThrow(ValidationError);
    expect(past.hikes.insert).not.toHaveBeenCalled();
  });

  it('requires the return to be later than departure', async () => {
    const test = setup();

    await expect(test.register({ ...input, returnAt: input.departureAt })).rejects.toThrow(ValidationError);
    await expect(test.register({ ...input, returnAt: '2090-07-18T07:00' })).rejects.toThrow(ValidationError);
    expect(test.hikes.insert).not.toHaveBeenCalled();
  });

  it('rejects an overlapping hike and says which one is in the way', async () => {
    const other = {
      ...savedHike,
      id: 3,
      destination: 'Lago Chiaretto',
      departureAt: realClock.at('2090-07-18', '06:00', zone),
      returnAt: realClock.at('2090-07-18', '08:00', zone),
    };
    const test = setup({ inserted: null, overlapping: other });

    await expect(test.register(input)).rejects.toMatchObject({
      code: 'HIKE_OVERLAP',
      message: 'The times overlap your hike to Lago Chiaretto, from 2090-07-18T06:00 to 2090-07-18T08:00',
      details: {
        hike: { destination: 'Lago Chiaretto', departureAt: '2090-07-18T06:00', returnAt: '2090-07-18T08:00' },
      },
    });
    expect(test.hikes.findOverlapping).toHaveBeenCalledExactlyOnceWith({
      hikerId: hiker.id, departureAt: departure, returnAt: back,
    });
  });

  it('rejects an overlapping hike also when the one in the way is no longer there', async () => {
    const test = setup({ inserted: null, overlapping: null });

    await expect(test.register(input)).rejects.toMatchObject({ code: 'HIKE_OVERLAP' });
  });

  it.each(['EMPLOYEE', 'WARDEN'])('refuses the role %s', async (role) => {
    const test = setup();

    await expect(test.register({ ...input, user: { id: 8, role } })).rejects.toThrow(ForbiddenError);
    expect(test.clock.at).not.toHaveBeenCalled();
    expect(test.hikes.insert).not.toHaveBeenCalled();
  });
});

describe('registerHikeAndNotify', () => {
  const hike = {
    id: 12,
    start: null,
    destination: 'Passo Alpe Lunga',
    route: 'Via the lake',
    passagePoints: ['Viso Mozzo'],
    departureAt: '2090-07-18T07:30',
    returnAt: '2090-07-18T17:00',
    registeredAt: '2090-07-17T12:01',
  };
  const setupNotify = () => {
    const registerHike = vi.fn().mockResolvedValue(hike);
    const mailer = { send: vi.fn().mockResolvedValue(undefined) };
    return { registerHike, mailer, registerAndNotify: makeRegisterHikeAndNotify({ registerHike, mailer }) };
  };

  it('sends one email to the hiker with the details of the saved hike', async () => {
    const test = setupNotify();

    await expect(test.registerAndNotify(input)).resolves.toBe(hike);

    expect(test.registerHike).toHaveBeenCalledExactlyOnceWith(input);
    expect(test.mailer.send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      to: hiker.email,
      subject: 'Your hike is registered: Passo Alpe Lunga',
      html: expect.any(String),
    }));
    const [email] = test.mailer.send.mock.calls[0];
    for (const line of [
      'Name: Mara Rossi',
      'Route: Via the lake',
      'Departure: 18 July 2090, 07:30',
      'Expected return: 18 July 2090, 17:00',
      'Registered on: 17 July 2090, 12:01',
      '- Viso Mozzo',
    ]) {
      expect(email.text).toContain(line);
    }
  });

  it('does not send an email when the registration is refused', async () => {
    const test = setupNotify();
    const failure = new ValidationError('The departure cannot be in the past');
    test.registerHike.mockRejectedValue(failure);

    await expect(test.registerAndNotify(input)).rejects.toBe(failure);

    expect(test.mailer.send).not.toHaveBeenCalled();
  });

  it('keeps the hike and logs the error when the email fails', async () => {
    const test = setupNotify();
    const failure = new Error('SMTP unavailable');
    test.mailer.send.mockRejectedValue(failure);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(test.registerAndNotify(input)).resolves.toBe(hike);

    expect(test.mailer.send).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledExactlyOnceWith('The email about hike 12 was not sent:', failure);
  });
});
