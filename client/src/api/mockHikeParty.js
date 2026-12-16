// Request validation for the dev-only hike mock, using the same limits and null semantics as the API.
export const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const PARTY_FIELDS = ['partySize', 'partyMembers'];
const MAX_PARTY_SIZE = 100;
const MAX_NAME = 100;
const MAX_PHONE = 30;

const validName = (value) => typeof value === 'string' && value.trim().length > 0
  && value.trim().length <= MAX_NAME && !/[\r\n]/.test(value.trim());

function parseMember(member) {
  if (!isObject(member) || Object.keys(member).some((key) => !['firstName', 'lastName', 'phone'].includes(key))) return null;
  const { firstName, lastName, phone } = member;
  if (!validName(firstName) || !validName(lastName)) return null;
  let number = null;
  if (phone !== undefined && phone !== null && phone !== '') {
    if (typeof phone !== 'string') return null;
    number = phone.trim();
    if (number.length > MAX_PHONE || !/^\+?[0-9 ]+$/.test(number) || !/\d/.test(number)) return null;
  }
  return { firstName: firstName.trim(), lastName: lastName.trim(), phone: number };
}

export function parseMockHikeParty(body, replacing = false) {
  if (!isObject(body)) return { error: 'Request body must be a JSON object' };
  if (replacing) {
    const unknown = Object.keys(body).find((key) => !PARTY_FIELDS.includes(key));
    if (unknown) return { error: `Unknown field: ${unknown}` };
    if (!Object.hasOwn(body, 'partySize')) return { error: 'partySize is required (null when not specified)' };
    if (!Object.hasOwn(body, 'partyMembers')) return { error: 'partyMembers is required ([] when none)' };
  }
  const partySize = body.partySize ?? null;
  const members = replacing ? body.partyMembers : (body.partyMembers ?? []);
  if (partySize !== null && (!Number.isSafeInteger(partySize) || partySize < 1)) return { error: 'partySize must be a positive integer' };
  if (partySize > MAX_PARTY_SIZE) return { error: `partySize can be at most ${MAX_PARTY_SIZE}` };
  if (!Array.isArray(members)) return { error: 'partyMembers must be an array of party members' };
  if (members.length >= MAX_PARTY_SIZE) return { error: `partyMembers can have at most ${MAX_PARTY_SIZE - 1} members` };
  const partyMembers = members.map(parseMember);
  const invalid = partyMembers.indexOf(null);
  if (invalid !== -1) return { error: `partyMembers[${invalid}] contains invalid member details` };

  return { party: { partySize, partyMembers } };
}

export function mockPartyCapacityError({ partySize, partyMembers }) {
  const members = partyMembers.length;
  if (partySize === null || partySize > members) return null;
  return `partySize must be at least ${members + 1}: you and the ${members} other ${members === 1 ? 'member' : 'members'} whose details are given`;
}

// The registering hiker is the party contact, not one of the other members (#296), as the API refuses it.
// Same normalization as comparableName in lib/hikeParty.js: api/ may not import lib/ (eslint layer rules), so edit both.
const comparableName = (value) => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export function mockPartyHikerError({ partyMembers }, user) {
  const first = comparableName(user?.firstName);
  const last = comparableName(user?.lastName);
  if (first === '' || last === '') return null;
  const index = partyMembers.findIndex((member) => comparableName(member.firstName) === first
    && comparableName(member.lastName) === last);
  if (index === -1) return null;
  return `partyMembers[${index}] is you: the registering hiker is already the party contact and counted in the party size`;
}
