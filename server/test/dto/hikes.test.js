import { describe, expect, it } from 'vitest';
import { parseRegisterHike, toActiveHikeDto, toHikeDto } from '../../src/dto/hikes.js';
import { ValidationError } from '../../src/domain/errors.js';

const valid = {
  start: 'Rifugio Quintino Sella',
  destination: 'Passo Alpe Lunga',
  route: 'Via the Chiaretto lake',
  passagePoints: ['Viso Mozzo', 'Lago Chiaretto'],
  departureAt: '2090-07-18T07:30',
  returnAt: '2090-07-18T17:00',
};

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
    ['start', { ...valid, start: 12 }],
  ])('rejects invalid %s', (_field, body) => {
    expect(() => parseRegisterHike(body)).toThrow(ValidationError);
  });

  it.each(['start', 'destination'])('rejects a %s on more than one line', (field) => {
    expect(() => parseRegisterHike({ ...valid, [field]: 'Viso Mozzo\nLago Chiaretto' })).toThrow(ValidationError);
  });

  it('accepts a route on more than one line', () => {
    const route = 'Via the Chiaretto lake\nthen the ridge';
    expect(parseRegisterHike({ ...valid, route }).route).toBe(route);
  });

  it.each(['', '   '])('rejects a blank start (%j), which is different from no start', (start) => {
    expect(() => parseRegisterHike({ ...valid, start })).toThrow(ValidationError);
  });

  it.each([
    ['start', 100],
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
