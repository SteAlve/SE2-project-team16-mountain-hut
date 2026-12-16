/**
 * LIB: MH-23 party rules, display labels, request data and update errors.
 * A null total is unspecified. The registering hiker counts as an identified person and stays outside partyMembers.
 */
import { GENERIC, sentence } from './changeBooking.js';
import { isValidPhone } from './hikers.js';

export const MAX_PARTY_SIZE = 100;
export const MAX_MEMBER_NAME = 100;
export const MAX_MEMBER_PHONE = 30;

export const identifiedCount = ({ partyMembers = [] }) => 1 + partyMembers.length;
export const peopleLabel = (count) => `${count} ${count === 1 ? 'person' : 'people'}`;
export const isPartySizeKnown = ({ partySize = null }) => partySize !== null;

export function partySizeLabel(party) {
  return isPartySizeKnown(party) ? peopleLabel(party.partySize) : `At least ${peopleLabel(identifiedCount(party))}`;
}

export function partyCounter(party, withMembers = false) {
  const count = identifiedCount(party);
  if (!isPartySizeKnown(party)) return `${count} identified`;
  const members = party.partySize === 1 ? ' member' : ' members';
  return `${count} of ${party.partySize}${withMembers ? members : ''}`;
}

export function partyDetailsNote(party) {
  if (!isPartySizeKnown(party)) return 'Total party size not specified.';
  const remaining = party.partySize - identifiedCount(party);
  return remaining > 0 ? `${remaining} additional ${remaining === 1 ? 'member' : 'members'} — details not provided.` : null;
}

export const canAddMember = (party) => identifiedCount(party) < (party.partySize ?? MAX_PARTY_SIZE);

export const canEditParty = (hike, hutTime) => hike.status === 'PLANNED' && !hike.finishedAt && hutTime < hike.departureAt;

export const setPartySize = (party, partySize) => {
  if (partySize !== null && (!Number.isInteger(partySize) || partySize < identifiedCount(party) || partySize > MAX_PARTY_SIZE)) {
    return party;
  }
  return { ...party, partySize };
};

// Replacements keep their original position. Adding and removing details leave the total alone.
export function changePartyMember(party, index, member) {
  const { partyMembers } = party;
  if (index < 0 || index > partyMembers.length) return party;
  if (index === partyMembers.length && (!member || !canAddMember(party))) return party;
  const members = [...partyMembers];
  members.splice(index, 1, ...(member ? [member] : []));
  return { ...party, partyMembers: members };
}

export const partyMemberFields = ({ firstName = '', lastName = '', phone } = {}) => ({
  firstName, lastName, phone: phone ?? '',
});

// An untouched editor can stay open after an addition. Only changed fields need an explicit decision.
export function hasUnfinishedPartyMember(party, editor) {
  if (!editor) return false;
  const confirmed = partyMemberFields(party.partyMembers[editor.index]);
  return Object.keys(confirmed).some((field) => confirmed[field] !== editor.values[field]);
}

// A name as people compare it: no case, no spaces around or doubled (#296). A missing name compares as ''.
// The dev mock (api/mockHikeParty.js) keeps its own copy, as lib/ and api/ import nothing of each other: edit both.
const comparableName = (value) => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

// Whether member details name the registering hiker, who is already the party contact and counted in the total (#296).
export const isPartyContact = (member, contact) => comparableName(contact?.firstName) !== ''
  && comparableName(contact?.lastName) !== ''
  && comparableName(member.firstName) === comparableName(contact.firstName)
  && comparableName(member.lastName) === comparableName(contact.lastName);

export const PARTY_CONTACT_AS_MEMBER = 'You are already in the party as its contact. Specify the details of a companion.';

// `contact` is the registering hiker: their own name is refused, so the same person is not counted twice (#296).
export function validatePartyMember({ firstName, lastName, phone }, contact = null) {
  const errors = {};
  for (const [field, label, value] of [['firstName', 'first name', firstName], ['lastName', 'last name', lastName]]) {
    const name = value.trim();
    if (!name) errors[field] = `Enter the ${label}.`;
    else if (/[\r\n]/.test(value)) errors[field] = `Enter the ${label} on one line.`;
    else if (name.length > MAX_MEMBER_NAME) errors[field] = `Enter at most ${MAX_MEMBER_NAME} characters.`;
  }
  if (!errors.firstName && !errors.lastName && isPartyContact({ firstName, lastName }, contact)) {
    errors.firstName = PARTY_CONTACT_AS_MEMBER;
  }
  if (phone?.trim()) {
    if (!isValidPhone(phone)) errors.phone = 'Enter a valid phone number.';
    else if (phone.trim().length > MAX_MEMBER_PHONE) errors.phone = `Enter at most ${MAX_MEMBER_PHONE} characters.`;
  }
  return errors;
}

export const partyMemberBody = ({ firstName, lastName, phone }) => ({
  firstName: firstName.trim(),
  lastName: lastName.trim(),
  phone: phone?.trim() || null,
});

export const buildPartyRequest = ({ partySize = null, partyMembers = [] } = {}) => ({
  partySize,
  partyMembers: partyMembers.map(partyMemberBody),
});

const sameMember = (a, b) => a.firstName === b.firstName && a.lastName === b.lastName && a.phone === b.phone;

// Whether two parties would send the same request: an edit that changes nothing has nothing to save (#295).
export function isSameParty(a, b) {
  const left = buildPartyRequest(a);
  const right = buildPartyRequest(b);
  return left.partySize === right.partySize
    && left.partyMembers.length === right.partyMembers.length
    && left.partyMembers.every((member, index) => sameMember(member, right.partyMembers[index]));
}

export const PARTY_READ_ONLY = 'Your saved party information is now read-only. Your changes were not saved.';

export function partyUpdateFailure(error) {
  const { status, code, details } = error;
  if (status === 422 && code === 'HIKE_STARTED') {
    return {
      kind: 'locked', hike: details?.hike,
      message: 'This hike has already started. Party details can no longer be updated.',
    };
  }
  if (status === 409 && code === 'HIKE_ALREADY_FINISHED') {
    return {
      kind: 'locked', hike: details?.hike,
      message: 'This hike has already been finished. Party details can no longer be updated.',
    };
  }
  if (status === 404) return { kind: 'missing', message: 'This hike is no longer available. Your changes were not saved.' };
  if (status === 401) return { kind: 'loggedOut' };
  const message = (status === 400 || status === 403) && error.message ? sentence(error.message) : GENERIC;
  return { kind: 'failed', message: `${message} Nothing has been saved.` };
}
