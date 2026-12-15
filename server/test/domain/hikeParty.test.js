import { describe, expect, it } from 'vitest';
import {
  canUpdateParty, checkHikerNotMember, checkPartyFits, identifiedPeople, partySizeLabel,
} from '../../src/domain/hikeParty.js';
import { describeHike, describeActiveHike } from '../../src/domain/hike.js';
import { hikeRegisteredEmail } from '../../src/domain/hikeRegisteredEmail.js';
import { ValidationError } from '../../src/domain/errors.js';

const member = { firstName: 'Ada', lastName: 'Rossi', phone: null };
const departureAt = new Date('2090-07-18T08:00:00Z');

describe('MH-23 party rules', () => {
  it.each([[null, []], [null, [member]], [1, []], [4, []], [4, [member]], [2, [member]]])(
    'accepts total %s with partial or complete details %j', (partySize, partyMembers) => {
      expect(() => checkPartyFits({ partySize, partyMembers })).not.toThrow();
      expect(identifiedPeople(partyMembers)).toBe(partyMembers.length + 1);
    },
  );
  it('counts the contact when refusing an undersized total', () => {
    expect(() => checkPartyFits({ partySize: 1, partyMembers: [member] })).toThrow(ValidationError);
  });
  it.each([
    [{ firstName: 'Mara', lastName: 'Bianchi' }],
    [{ firstName: ' mara ', lastName: 'BIANCHI ' }],
    [{ firstName: 'Mara', lastName: 'Bianchi  ' }],
  ])('refuses the registering hiker as one of the other members (#296): %j', (hikerAsMember) => {
    const hiker = { firstName: 'Mara', lastName: 'Bianchi' };
    expect(() => checkHikerNotMember({ partyMembers: [member, { ...hikerAsMember, phone: null }] }, hiker))
      .toThrow(new ValidationError('partyMembers[1] is you: the registering hiker is already the party contact and counted in the party size'));
  });
  it.each([
    [{ firstName: 'Mara', lastName: 'Bianchi' }, [member, { firstName: 'Mara', lastName: 'Rossi', phone: null }]],
    [{ firstName: 'Mara', lastName: 'Bianchi' }, []],
    [{}, [member]],
  ])('accepts members other than the hiker %j', (hiker, partyMembers) => {
    expect(() => checkHikerNotMember({ partyMembers }, hiker)).not.toThrow();
  });
  it.each([
    [-1, null, true], [0, null, false], [1, null, false],
    [-1, new Date('2090-07-17T08:00:00Z'), false],
    [1, new Date('2090-07-18T08:00:00Z'), false],
  ])('checks departure and finished status (%s ms, %s)', (offset, finishedAt, allowed) => {
    expect(canUpdateParty({ departureAt, finishedAt }, new Date(departureAt.getTime() + offset))).toBe(allowed);
  });
  it.each([[null, 'Not specified'], [undefined, 'Not specified'], [1, '1 person'], [4, '4 people']])(
    'formats total %s', (size, label) => expect(partySizeLabel(size)).toBe(label),
  );
  it('maps legacy hikes and copies member details without inventing an unknown total', () => {
    const hike = { departureAt, returnAt: departureAt };
    const local = () => '2090-07-18T10:00';
    expect(describeHike(hike, local)).toMatchObject({ partySize: null, partyMembers: [] });
    const mapped = describeActiveHike({ ...hike, partySize: null, partyMembers: [member], phone: '+39 3331234567' }, local, departureAt);
    expect(mapped).toMatchObject({ partySize: null, partyMembers: [member], hiker: { phone: '+39 3331234567' } });
    expect(mapped.partyMembers[0]).not.toBe(member);
  });
  it.each([[null, 'Not specified'], [1, '1 person'], [4, '4 people']])(
    'emails only the party total %s', (partySize, label) => {
      const email = hikeRegisteredEmail({
        email: 'contact@example.com', firstName: 'Contact', lastName: 'Hiker',
        start: null, destination: 'Lake', route: 'Ridge', passagePoints: [],
        departureAt: '2090-07-18T10:00', returnAt: '2090-07-18T18:00',
        registeredAt: '2090-07-17T10:00', partySize,
        partyMembers: [{ firstName: 'PrivateCompanion', lastName: 'PrivateSurname', phone: '+393331234567' }],
      });
      expect(email.text).toContain(`Party size: ${label}`);
      expect(email.html).toContain(label);
      for (const privateValue of ['PrivateCompanion', 'PrivateSurname', '+393331234567']) {
        expect(email.text).not.toContain(privateValue);
        expect(email.html).not.toContain(privateValue);
      }
    },
  );
});
