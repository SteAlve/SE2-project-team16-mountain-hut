/**
 * DTO of the hikes (MH-20): validates the body of POST /api/hikes (wrong input throws a
 * ValidationError, 400), reads the id of POST /api/hikes/:hikeId/finish, validates the party of
 * PUT /api/hikes/:hikeId/party (MH-23) and shapes the hikes that go out.
 * The start is optional: without it the hike starts at the hut, and it goes out as null.
 *
 * The departure and the return are the local date and time of the hut: 'YYYY-MM-DDTHH:MM'. Whether
 * the return is after the departure and whether the hike overlaps another one are rules of the hut:
 * the use case decides. So is whether the party size is big enough for the members given (domain/hikeParty.js).
 */
import { ValidationError } from '../domain/errors.js';
import {
  optionalPhoneValue,
  rejectUnknownFields,
  requireDate,
  requireObject,
  requirePositiveInteger,
  requirePositiveIntegerText,
  requireTime,
} from './fields.js';

const MAX_START_LENGTH = 100;
const MAX_DESTINATION_LENGTH = 100;
const MAX_ROUTE_LENGTH = 500;
const MAX_POINT_LENGTH = 100;
// There is no limit for the hiker in the mockup: this one only keeps a request from being enormous.
const MAX_POINTS = 100;
const LOCAL_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/;
// MH-23. There is no maximum in the story or in the mockup: this one only keeps a request from being enormous,
// and it is not a rule of the hut. The members are the people other than the hiker, so at most one fewer.
const MAX_PARTY_SIZE = 100;
const MAX_PARTY_MEMBERS = MAX_PARTY_SIZE - 1;
const MAX_MEMBER_NAME_LENGTH = 100;
const MAX_MEMBER_PHONE_LENGTH = 30;

// A text that cannot be blank, without the spaces around it, at most `maxLength` characters. With
// `oneLine` it cannot have a line break either: the destination is the subject of the email and a
// passage point is a line of it.
const requireLimitedText = (value, field, maxLength, { oneLine = false } = {}) => {
  if (typeof value !== 'string' || value.trim() === '') throw new ValidationError(`${field} is required`);
  const text = value.trim();
  if (text.length > maxLength) throw new ValidationError(`${field} can be at most ${maxLength} characters`);
  if (oneLine && /[\r\n]/.test(text)) throw new ValidationError(`${field} must be on one line`);
  return text;
};

// An optional text of one line: null when it is not sent (or null), never blank when it is.
const optionalLine = (value, field, maxLength) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new ValidationError(`${field} must be a text`);
  if (value.trim() === '') throw new ValidationError(`${field} cannot be empty`);
  return requireLimitedText(value, field, maxLength, { oneLine: true });
};

// The passage points, in order. Optional: nothing, null or [] mean no passage points.
const requirePassagePoints = (value) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError('passagePoints must be an array of text');
  if (value.length > MAX_POINTS) throw new ValidationError(`passagePoints can have at most ${MAX_POINTS} points`);
  return value.map((point) => requireLimitedText(point, 'Each passage point', MAX_POINT_LENGTH, { oneLine: true }));
};

// 'YYYY-MM-DDTHH:MM', a day that exists and a time of the day.
const requireLocalDateTime = (value, field) => {
  const match = typeof value === 'string' ? LOCAL_DATE_TIME.exec(value) : null;
  if (match === null) throw new ValidationError(`${field} must be a date and a time (YYYY-MM-DDTHH:MM)`);
  requireDate(match[1], field);
  requireTime(match[2], field);
  return value;
};

// The party size (MH-23): the whole party, the hiker included. Null means not specified, which is not 1.
const optionalPartySize = (value) => {
  if (value === null) return null;
  const size = requirePositiveInteger(value, 'partySize');
  if (size > MAX_PARTY_SIZE) throw new ValidationError(`partySize can be at most ${MAX_PARTY_SIZE}`);
  return size;
};

// One of the other members of the party (MH-23, #70): a first and a last name, required, one line each, and an
// optional phone, written as the phone of a hiker (MH-07). A phone that is not sent, null or '' is null.
const requirePartyMember = (member, index) => {
  const where = `partyMembers[${index}]`;
  requireObject(member, `${where} must be an object`);
  rejectUnknownFields(member, ['firstName', 'lastName', 'phone'], ` in ${where}`);
  const phone = optionalPhoneValue(member.phone, `${where}.phone`);
  if (phone !== null && phone.length > MAX_MEMBER_PHONE_LENGTH) {
    throw new ValidationError(`${where}.phone can be at most ${MAX_MEMBER_PHONE_LENGTH} characters`);
  }
  return {
    firstName: requireLimitedText(member.firstName, `${where}.firstName`, MAX_MEMBER_NAME_LENGTH, { oneLine: true }),
    lastName: requireLimitedText(member.lastName, `${where}.lastName`, MAX_MEMBER_NAME_LENGTH, { oneLine: true }),
    phone,
  };
};

// The other members of the party whose details are known, in order: none, some or all of them (#58).
const requirePartyMembers = (value) => {
  if (!Array.isArray(value)) throw new ValidationError('partyMembers must be an array of party members');
  if (value.length > MAX_PARTY_MEMBERS) {
    throw new ValidationError(`partyMembers can have at most ${MAX_PARTY_MEMBERS} members`);
  }
  return value.map(requirePartyMember);
};

// POST /api/hikes: destination, route and the two times are required; the start (null: the hut), the
// passage points and the party (MH-23: not sent or null, the size is not specified; not sent or null, no
// members) are not.
export function parseRegisterHike(body) {
  requireObject(body);
  rejectUnknownFields(body, [
    'start', 'destination', 'route', 'passagePoints', 'departureAt', 'returnAt', 'partySize', 'partyMembers',
  ]);
  return {
    start: optionalLine(body.start, 'start', MAX_START_LENGTH),
    destination: requireLimitedText(body.destination, 'destination', MAX_DESTINATION_LENGTH, { oneLine: true }),
    route: requireLimitedText(body.route, 'route', MAX_ROUTE_LENGTH),
    passagePoints: requirePassagePoints(body.passagePoints),
    departureAt: requireLocalDateTime(body.departureAt, 'departureAt'),
    returnAt: requireLocalDateTime(body.returnAt, 'returnAt'),
    partySize: optionalPartySize(body.partySize ?? null),
    partyMembers: requirePartyMembers(body.partyMembers ?? []),
  };
}

// PUT /api/hikes/:hikeId/party (MH-23): the id of the hike is in the path, the whole party in the body. The
// party replaces the saved one, so both fields are required: partySize null says the size is not specified, and
// partyMembers [] that no member is known (sending nothing cannot delete a party by mistake).
export function parseUpdateParty(params, body) {
  const hikeId = requirePositiveIntegerText(params?.hikeId, 'hikeId');
  requireObject(body);
  rejectUnknownFields(body, ['partySize', 'partyMembers']);
  if (body.partySize === undefined) throw new ValidationError('partySize is required (null when not specified)');
  if (body.partyMembers === undefined) throw new ValidationError('partyMembers is required ([] when none)');
  return {
    hikeId,
    partySize: optionalPartySize(body.partySize),
    partyMembers: requirePartyMembers(body.partyMembers),
  };
}

// POST /api/hikes/:hikeId/finish: the id of the hike is in the path. The request has no body: nothing, null or
// an empty object are fine, any field is refused.
export function parseFinishHike(params, body) {
  const hikeId = requirePositiveIntegerText(params?.hikeId, 'hikeId');
  if (body !== undefined && body !== null) {
    requireObject(body);
    rejectUnknownFields(body, []);
  }
  return { hikeId };
}

// A hike as the API shows it (the use cases already wrote the times as the local time of the hut), with its
// party (MH-23): the size, null when not specified, and the other members whose details are known.
export const toHikeDto = ({
  id, start, destination, route, passagePoints, departureAt, returnAt, partySize, partyMembers,
}) => ({
  id,
  start,
  destination,
  route,
  passagePoints,
  departureAt,
  returnAt,
  partySize: partySize ?? null,
  partyMembers: (partyMembers ?? []).map(({ firstName, lastName, phone }) => ({ firstName, lastName, phone: phone ?? null })),
});

// A hike of the hiker as the API shows it (MH-20, MH-22): the hike, its status (PLANNED, IN_PROGRESS, COMPLETED
// or CANCELLED) and the moment it was finished, null while it is not.
export const toMyHikeDto = ({ status, finishedAt, ...hike }) => ({
  ...toHikeDto(hike),
  finishedAt,
  status,
});

// An active hike as the API shows it (MH-21): the hike, the hiker who registered it (with the phone: the contact
// of the party, MH-23), and its state (ON_TIME, LATE or OVERDUE) and the minutes it is late (MH-24).
export const toActiveHikeDto = ({ hiker, state, minutesLate, ...hike }) => ({
  ...toHikeDto(hike),
  hiker: { id: hiker.id, firstName: hiker.firstName, lastName: hiker.lastName, phone: hiker.phone ?? null },
  state,
  minutesLate,
});

const toAlertHikerDto = ({ id, firstName, lastName }) => ({ id, firstName, lastName });

// The alerts of the pop-up of the staff (MH-24): the hikes that are overdue, and the hikers who came back.
export const toHikeAlertsDto = ({ overdue, returned }) => ({
  overdue: overdue.map((alert) => ({
    alertId: alert.alertId,
    hikeId: alert.hikeId,
    hiker: toAlertHikerDto(alert.hiker),
    destination: alert.destination,
    returnAt: alert.returnAt,
    hoursLate: alert.hoursLate,
    isLast: alert.isLast,
  })),
  returned: returned.map((alert) => ({
    alertId: alert.alertId,
    hikeId: alert.hikeId,
    hiker: toAlertHikerDto(alert.hiker),
    destination: alert.destination,
    returnAt: alert.returnAt,
    finishedAt: alert.finishedAt,
  })),
});
