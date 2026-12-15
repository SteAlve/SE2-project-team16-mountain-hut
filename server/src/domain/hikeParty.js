/**
 * The party of a hike (MH-23, mockup docs/mockups/party-members): the number of people who take part in it and the
 * details of those that are known.
 *
 * Rules (story MH-23 and the product owner's answers #58, #70 and #71):
 * - the party size is optional: null means "not specified", which is not the same as a solo hike (1);
 * - the registering hiker is the party contact and counts in the party size;
 * - the details of the other members are optional and can be partial: none, some or all of them, each with a first
 *   and a last name and an optional phone (#70);
 * - when the party size is known, the people identified (the hiker and the other members given) cannot be more than
 *   it (#58: at most party size − 1 other members). With an unknown size there is nothing to compare them with;
 * - the party can be provided and updated until the hike starts (#71), so only while the hike is planned;
 * - the registering hiker is not one of the other members: the same person is not counted twice within a party
 *   (mockup, #296), so a member with the hiker's own first and last name is refused.
 *
 * Pure functions: `now` is handed in.
 */
import { ValidationError } from './errors.js';
import { HIKE_STATUS, hikeStatus } from './hike.js';

// The people identified in a party: the registering hiker (always known) and the other members given.
export const identifiedPeople = (partyMembers) => 1 + partyMembers.length;

// Refuses a party whose known size is smaller than the people identified (400). An unknown size is fine with any
// number of members.
export const checkPartyFits = ({ partySize, partyMembers }) => {
  const identified = identifiedPeople(partyMembers);
  if (partySize !== null && partySize < identified) {
    const others = partyMembers.length === 1 ? '1 other member' : `${partyMembers.length} other members`;
    throw new ValidationError(`partySize must be at least ${identified}: you and the ${others} whose details are given`);
  }
};

// A name as people compare it: no case, no spaces around or doubled.
const comparableName = (value) => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

// Refuses a party that lists the registering hiker again among the other members (400, #296): the hiker is already
// the party contact and counted in the party size. A hiker without a full name cannot match.
export const checkHikerNotMember = ({ partyMembers }, hiker) => {
  const first = comparableName(hiker?.firstName);
  const last = comparableName(hiker?.lastName);
  if (first === '' || last === '') return;
  const index = partyMembers.findIndex((member) => comparableName(member.firstName) === first
    && comparableName(member.lastName) === last);
  if (index !== -1) {
    throw new ValidationError(
      `partyMembers[${index}] is you: the registering hiker is already the party contact and counted in the party size`,
    );
  }
};

// Whether the party of a hike can still be changed at `now`: only a planned hike, that is not finished and has not
// reached its departure (#71; a hike starts at its departure, the instant included, #53).
export const canUpdateParty = (hike, now) => hikeStatus(hike, now) === HIKE_STATUS.PLANNED;

// The party size as the email of a registered hike writes it (emails mockup, email 6): `1 person`, `N people` or
// `Not specified`. An unknown size stays not specified, also when some members are known.
export const partySizeLabel = (partySize) => {
  if (partySize === null || partySize === undefined) return 'Not specified';
  return partySize === 1 ? '1 person' : `${partySize} people`;
};
