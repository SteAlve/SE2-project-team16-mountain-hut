import { describe, expect, it } from 'vitest';
import { parseRegisterHike, parseUpdateParty, toActiveHikeDto, toHikeDto } from '../../src/dto/hikes.js';
import { ValidationError } from '../../src/domain/errors.js';

const valid = {
  start: null,
  destination: 'Passo Alpe Lunga',
  route: 'Via the Chiaretto lake',
  passagePoints: ['Viso Mozzo', 'Lago Chiaretto'],
  departureAt: '2090-07-18T07:30',
  returnAt: '2090-07-18T17:00',
};

describe('MH-23 party input', () => {
  const member = { firstName: 'Ada', lastName: 'Rossi', phone: null };
  const parse = (body) => parseUpdateParty({ hikeId: '12' }, body);
  it('accepts companions with an unknown total and normalizes their names and optional phone', () => {
    expect(parse({ partySize: null, partyMembers: [{ firstName: ' Ada ', lastName: ' Rossi ', phone: '' }] }))
      .toEqual({ hikeId: 12, partySize: null, partyMembers: [member] });
    expect(parseRegisterHike({ ...valid, partyMembers: [member] })).toMatchObject({ partySize: null, partyMembers: [member] });
  });
  it.each([undefined, null, ''])('normalizes absent phone %s', (phone) => {
    expect(parse({ partySize: 2, partyMembers: [{ ...member, phone }] }).partyMembers[0].phone).toBeNull();
  });
  it.each([{}, { partySize: null }, { partyMembers: [] }, { partySize: null, partyMembers: null }])(
    'requires an explicit whole-party replacement %j', (body) => expect(() => parse(body)).toThrow(ValidationError),
  );
  it.each([0, -1, 1.5, '2', true, 101])('refuses invalid total %s', (partySize) => {
    expect(() => parse({ partySize, partyMembers: [] })).toThrow(ValidationError);
  });
  it.each([
    null, 'Ada', {}, { ...member, firstName: '' }, { ...member, lastName: ' ' },
    { ...member, firstName: 'Ada\nAnna' }, { ...member, lastName: 'x'.repeat(101) },
    { ...member, phone: 'abc' }, { ...member, phone: '1'.repeat(31) }, { ...member, extra: true },
  ])('refuses invalid member %j', (value) => {
    expect(() => parse({ partySize: null, partyMembers: [value] })).toThrow(ValidationError);
  });
  it('accepts exact technical limits and rejects excess members', () => {
    const members = Array.from({ length: 99 }, () => ({ firstName: 'x'.repeat(100), lastName: 'y'.repeat(100), phone: '1'.repeat(30) }));
    expect(parse({ partySize: 100, partyMembers: members }).partyMembers).toEqual(members);
    expect(() => parse({ partySize: null, partyMembers: [...members, member] })).toThrow(ValidationError);
  });
  it('clears explicitly and refuses route changes or invalid ids', () => {
    expect(parse({ partySize: null, partyMembers: [] })).toEqual({ hikeId: 12, partySize: null, partyMembers: [] });
    expect(() => parse({ partySize: null, partyMembers: [], route: 'Changed' })).toThrow(ValidationError);
    expect(() => parseUpdateParty({ hikeId: '0' }, { partySize: null, partyMembers: [] })).toThrow(ValidationError);
  });
});

describe('hike DTOs', () => {
  it('parses and trims a complete hike request', () => {
    expect(parseRegisterHike({ ...valid, destination: '  Passo Alpe Lunga  ' })).toEqual({
      ...valid,
      destination: 'Passo Alpe Lunga',
      partySize: null,
      partyMembers: [],
    });
  });

  it('defaults start and passage points to the hut and an empty list', () => {
    expect(parseRegisterHike({ ...valid, start: undefined, passagePoints: undefined })).toMatchObject({
      start: null,
      passagePoints: [],
    });
  });

  it.each([
    ['destination', { ...valid, destination: '' }],
    ['route', { ...valid, route: '   ' }],
    ['departureAt', { ...valid, departureAt: '2090-07-18 07:30' }],
    ['departureAt', { ...valid, departureAt: '2090-07-18T25:00' }],
    ['returnAt', { ...valid, returnAt: '2090-02-30T17:00' }],
    ['returnAt', { ...valid, returnAt: '2090-07-18T17:60' }],
    ['passagePoints', { ...valid, passagePoints: ['Viso Mozzo\nLago Chiaretto'] }],
    ['passagePoints', { ...valid, passagePoints: ['   '] }],
  ])('rejects invalid %s', (_field, body) => {
    expect(() => parseRegisterHike(body)).toThrow(ValidationError);
  });

  it('rejects a destination on more than one line', () => {
    expect(() => parseRegisterHike({ ...valid, destination: 'Viso Mozzo\nLago Chiaretto' })).toThrow(ValidationError);
  });

  it('accepts a route on more than one line', () => {
    const route = 'Via the Chiaretto lake\nthen the ridge';
    expect(parseRegisterHike({ ...valid, route }).route).toBe(route);
  });

  it.each([
    ['destination', 100],
    ['route', 500],
  ])('accepts a %s of at most %i characters', (field, max) => {
    const longest = 'x'.repeat(max);
    expect(parseRegisterHike({ ...valid, [field]: longest })[field]).toBe(longest);
    expect(() => parseRegisterHike({ ...valid, [field]: `${longest}x` })).toThrow(ValidationError);
  });

  it('accepts passage points of at most 100 characters', () => {
    const longest = 'x'.repeat(100);
    expect(parseRegisterHike({ ...valid, passagePoints: [longest] }).passagePoints).toEqual([longest]);
    expect(() => parseRegisterHike({ ...valid, passagePoints: [`${longest}x`] })).toThrow(ValidationError);
  });

  it('accepts at most 100 passage points', () => {
    const most = Array.from({ length: 100 }, (_, index) => `Point ${index + 1}`);
    expect(parseRegisterHike({ ...valid, passagePoints: most }).passagePoints).toEqual(most);
    expect(() => parseRegisterHike({ ...valid, passagePoints: [...most, 'Point 101'] })).toThrow(ValidationError);
  });

  it('rejects unknown fields and an invalid passage-point collection', () => {
    expect(() => parseRegisterHike({ ...valid, popularHikeId: 1 })).toThrow(ValidationError);
    expect(() => parseRegisterHike({ ...valid, returnPoint: 'Rifugio Alpe Lunga' })).toThrow(ValidationError);
    expect(() => parseRegisterHike({ ...valid, passagePoints: 'Viso Mozzo' })).toThrow(ValidationError);
  });

  it('maps the saved hike to the API DTO, without the fields only the email needs', () => {
    const hike = { ...valid, id: 12, partySize: null, partyMembers: [] };
    expect(toHikeDto({ ...hike, registeredAt: '2090-07-17T12:01' })).toEqual(hike);
  });

  it('maps an active hike to the API DTO, with only the id and the name of the hiker (MH-21)', () => {
    const hike = { ...valid, id: 12, partySize: null, partyMembers: [] };
    const hiker = { id: 7, firstName: 'Anna', lastName: 'Rossi', phone: null };
    expect(toActiveHikeDto({
      ...hike,
      registeredAt: '2090-07-17T12:01',
      hiker: { ...hiker, email: 'anna@example.com', role: 'HIKER' },
    })).toEqual({ ...hike, hiker });
  });
});
