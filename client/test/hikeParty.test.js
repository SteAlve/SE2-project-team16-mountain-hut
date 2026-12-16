import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHike, updateHikeParty } from '../src/api/hikes.js';
import {
  buildPartyRequest, canAddMember, canEditParty, changePartyMember, hasUnfinishedPartyMember, identifiedCount, isPartyContact,
  isSameParty, MAX_PARTY_SIZE, PARTY_CONTACT_AS_MEMBER, partyCounter, partyDetailsNote, partyMemberFields, partySizeLabel,
  partyUpdateFailure, setPartySize, validatePartyMember,
} from '../src/lib/hikeParty.js';
import { mockPartyHikerError } from '../src/api/mockHikeParty.js';

const marco = { firstName: 'Marco', lastName: 'Bianchi', phone: '+39 333 7654321' };
const luca = { firstName: 'Luca', lastName: 'Ferrari', phone: null };
const unknown = { partySize: null, partyMembers: [] };

test('party labels distinguish unknown, solo, partial and fully identified parties', () => {
  const cases = [
    [unknown, 1, 'At least 1 person', '1 identified', 'Total party size not specified.'],
    [{ ...unknown, partyMembers: [marco, luca] }, 3, 'At least 3 people', '3 identified', 'Total party size not specified.'],
    [{ ...unknown, partySize: 1 }, 1, '1 person', '1 of 1', null],
    [{ partySize: 4, partyMembers: [] }, 1, '4 people', '1 of 4', '3 additional members — details not provided.'],
    [{ partySize: 4, partyMembers: [marco, luca] }, 3, '4 people', '3 of 4', '1 additional member — details not provided.'],
    [{ partySize: 3, partyMembers: [marco, luca] }, 3, '3 people', '3 of 3', null],
  ];
  for (const [party, count, label, counter, note] of cases) {
    assert.equal(identifiedCount(party), count);
    assert.equal(partySizeLabel(party), label);
    assert.equal(partyCounter(party), counter);
    assert.equal(partyDetailsNote(party), note);
  }
  assert.equal(partyCounter({ partySize: 4, partyMembers: [marco, luca] }, true), '3 of 4 members');
});

test('adding, editing and removing details preserve order and leave the declared size alone', () => {
  const party = { partySize: 3, partyMembers: [] };
  const withMarco = changePartyMember(party, 0, marco);
  assert.equal(canAddMember(withMarco), true);
  const full = changePartyMember(withMarco, 1, luca);
  assert.deepEqual(full, { partySize: 3, partyMembers: [marco, luca] });
  assert.equal(canAddMember(full), false);
  assert.equal(changePartyMember(full, 2, marco), full);

  const edited = changePartyMember(full, 0, { ...marco, phone: null });
  assert.deepEqual(edited.partyMembers, [{ ...marco, phone: null }, luca]);
  const removed = changePartyMember(edited, 0, null);
  assert.deepEqual(removed, { partySize: 3, partyMembers: [luca] });
  assert.equal(canAddMember(removed), true);
  assert.deepEqual(party.partyMembers, []);
});

test('mode changes preserve confirmed companions and enforce the minimum and technical maximum', () => {
  const known = { partySize: 4, partyMembers: [marco] };
  const unspecified = setPartySize(known, null);
  const withDetails = changePartyMember(unspecified, 1, luca);
  assert.deepEqual(withDetails, { partySize: null, partyMembers: [marco, luca] });
  assert.equal(setPartySize(withDetails, 2), withDetails);
  const specified = setPartySize(withDetails, identifiedCount(withDetails));
  assert.deepEqual(specified, { partySize: 3, partyMembers: [marco, luca] });
  assert.equal(setPartySize(unknown, 0), unknown);
  assert.equal(setPartySize(unknown, 1.5), unknown);
  assert.equal(setPartySize(unknown, MAX_PARTY_SIZE + 1), unknown);
  assert.equal(setPartySize(unknown, MAX_PARTY_SIZE).partySize, 100);
  const limit = { partySize: null, partyMembers: Array(99).fill(marco) };
  assert.equal(canAddMember(limit), false);
  assert.equal(changePartyMember(limit, 99, luca), limit);
});

test('only changed inline fields block leaving an editor, and discarding them preserves the confirmed party', () => {
  const party = { partySize: 4, partyMembers: [marco, luca] };
  const editing = { index: 1, values: partyMemberFields(luca) };
  const adding = { index: 2, values: partyMemberFields() };
  assert.equal(hasUnfinishedPartyMember(party, editing), false);
  assert.equal(hasUnfinishedPartyMember(party, adding), false);

  const changed = { ...editing, values: { ...editing.values, lastName: '' } };
  const partial = { ...adding, values: { ...adding.values, firstName: 'Elena' } };
  assert.equal(hasUnfinishedPartyMember(party, changed), true);
  assert.equal(hasUnfinishedPartyMember(party, partial), true);
  assert.equal(hasUnfinishedPartyMember(party, null), false);
  assert.deepEqual(buildPartyRequest(party), { partySize: 4, partyMembers: [marco, luca] });
  assert.deepEqual(buildPartyRequest(setPartySize(party, null)), { partySize: null, partyMembers: [marco, luca] });
});

test('member names are trimmed, required and single-line, and phone is optional', () => {
  assert.deepEqual(validatePartyMember({ firstName: '  ', lastName: '', phone: '' }), {
    firstName: 'Enter the first name.', lastName: 'Enter the last name.',
  });
  assert.deepEqual(validatePartyMember({ ...marco, firstName: 'Marco\nLuca', phone: '++39' }), {
    firstName: 'Enter the first name on one line.', phone: 'Enter a valid phone number.',
  });
  assert.deepEqual(validatePartyMember({ firstName: 'x'.repeat(100), lastName: 'y'.repeat(100), phone: '1'.repeat(30) }), {});
  assert.deepEqual(Object.keys(validatePartyMember({ firstName: 'x'.repeat(101), lastName: 'y'.repeat(101), phone: '1'.repeat(31) })),
    ['firstName', 'lastName', 'phone']);
  assert.deepEqual(validatePartyMember(luca), {});
  assert.deepEqual(buildPartyRequest({ id: 8, partySize: null, partyMembers: [
    { rowId: 1, firstName: ' Marco ', lastName: ' Bianchi ', phone: ' +39 333 7654321 ' },
    { firstName: 'Luca', lastName: ' Ferrari ', phone: ' ' },
  ] }), { partySize: null, partyMembers: [marco, luca] });
});

test('the registering hiker cannot be specified again as a party member (#296)', () => {
  const contact = { firstName: 'Ben', lastName: 'Gallo', email: 'ben@example.com' };
  for (const name of [{ firstName: 'Ben', lastName: 'Gallo' }, { firstName: ' ben ', lastName: 'GALLO' }, { firstName: 'Ben', lastName: 'Gallo  ' }]) {
    assert.equal(isPartyContact(name, contact), true);
    assert.deepEqual(validatePartyMember({ ...name, phone: '' }, contact), { firstName: PARTY_CONTACT_AS_MEMBER });
  }
  assert.equal(isPartyContact({ firstName: 'Ben', lastName: 'Galli' }, contact), false);
  assert.equal(isPartyContact({ firstName: 'Ben', lastName: 'Gallo' }, null), false);
  assert.equal(isPartyContact({ firstName: 'Ben', lastName: 'Gallo' }, { firstName: ' ', lastName: 'Gallo' }), false);
  assert.equal(isPartyContact({ firstName: null, lastName: 'Gallo' }, contact), false);
  assert.deepEqual(validatePartyMember({ ...marco }, contact), {});
  assert.deepEqual(validatePartyMember({ firstName: '', lastName: 'Gallo', phone: '' }, contact), { firstName: 'Enter the first name.' });
  assert.equal(mockPartyHikerError({ partyMembers: [marco] }, contact), null);
  assert.match(mockPartyHikerError({ partyMembers: [marco, { firstName: 'ben', lastName: 'gallo' }] }, contact), /^partyMembers\[1\] is you/);
  assert.equal(mockPartyHikerError({ partyMembers: [{ firstName: 'Ben', lastName: 'Gallo' }] }, null), null);
});

test('an edit is unchanged until it would send a different party (#295)', () => {
  const saved = { id: 8, status: 'PLANNED', partySize: 3, partyMembers: [{ rowId: 1, ...marco, phone: ` ${marco.phone} ` }] };
  const draft = buildPartyRequest(saved);
  assert.equal(isSameParty(draft, saved), true);
  assert.equal(isSameParty(setPartySize(draft, 4), saved), false);
  assert.equal(isSameParty(setPartySize(setPartySize(draft, 4), 3), saved), true);
  assert.equal(isSameParty(changePartyMember(draft, 1, luca), saved), false);
  assert.equal(isSameParty(changePartyMember(draft, 0, { ...marco, phone: null }), saved), false);
  assert.equal(isSameParty(setPartySize(draft, null), saved), false);
  assert.equal(isSameParty(buildPartyRequest(undefined), { partySize: null, partyMembers: [] }), true);
  assert.equal(isSameParty(draft, { ...saved, partyMembers: [...saved.partyMembers, luca] }), false);
  assert.equal(isSameParty({ partyMembers: draft.partyMembers, partySize: 3 }, saved), true);
});

test('registration sends the party with the route and updates send only the complete replacement', async (context) => {
  const sent = context.mock.method(globalThis, 'fetch', async () => Response.json({ id: 42, status: 'PLANNED' }));
  const route = { destination: 'Cima Rossa', route: 'Via the ridge', passagePoints: ['Colle Basso'],
    departureAt: '2027-07-17T08:00', returnAt: '2027-07-17T15:00' };
  const party = { partySize: null, partyMembers: [marco, luca] };
  assert.deepEqual(await registerHike({ ...route, ...party, start: 'Legacy starting point' }), { id: 42, status: 'PLANNED' });
  assert.deepEqual(await updateHikeParty(42, { ...route, ...party }), { id: 42, status: 'PLANNED' });
  assert.deepEqual(sent.mock.calls.map(({ arguments: [path, { method, body }] }) => [path, method, JSON.parse(body)]), [
    ['/api/hikes', 'POST', { ...route, ...party }],
    ['/api/hikes/42/party', 'PUT', party],
  ]);
});

test('only an unfinished planned hike can open party editing, strictly before departure', () => {
  const hike = { status: 'PLANNED', departureAt: '2027-07-17T08:00', finishedAt: null };
  assert.equal(canEditParty(hike, '2027-07-17T07:59'), true);
  assert.equal(canEditParty(hike, '2027-07-17T08:00'), false);
  assert.equal(canEditParty({ ...hike, status: 'CANCELLED', finishedAt: '2027-07-17T07:50' }, '2027-07-17T07:59'), false);
});

test('started and finished rejections keep the authoritative saved hike, with distinct feedback', async (context) => {
  for (const [status, code, hikeStatus, expectedMessage] of [
    [422, 'HIKE_STARTED', 'IN_PROGRESS', 'This hike has already started.'],
    [409, 'HIKE_ALREADY_FINISHED', 'COMPLETED', 'This hike has already been finished.'],
  ]) {
    const saved = { id: 42, partySize: null, partyMembers: [marco], status: hikeStatus };
    const pending = { partySize: 4, partyMembers: [luca] };
    const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({ code, details: { hike: saved } }, { status }));
    await assert.rejects(updateHikeParty(42, pending), (error) => {
      const failure = partyUpdateFailure(error);
      assert.equal(error.status, status);
      assert.equal(failure.kind, 'locked');
      assert.ok(failure.message.startsWith(expectedMessage));
      assert.deepEqual(failure.hike, saved);
      assert.deepEqual(buildPartyRequest(failure.hike), { partySize: null, partyMembers: [marco] });
      return true;
    });
    fetch.mock.restore();
  }
  assert.equal(partyUpdateFailure({ status: 404 }).kind, 'missing');
  assert.equal(partyUpdateFailure({ status: 401 }).kind, 'loggedOut');
  for (const status of [0, 400, 403, 500]) assert.equal(partyUpdateFailure({ status }).kind, 'failed');
});
