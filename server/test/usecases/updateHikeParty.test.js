import { describe, expect, it, vi } from 'vitest';
import { makeUpdateHikeParty } from '../../src/usecases/updateHikeParty.js';
import { clock as realClock } from '../../src/clock.js';

const user = { id: 7, role: 'HIKER' };
const now = new Date('2090-07-18T07:00:00Z');
const member = { firstName: 'Ada', lastName: 'Rossi', phone: null };
const input = { user, hikeId: 12, partySize: null, partyMembers: [member] };
const saved = {
  id: 12, destination: 'Lake', start: null, route: 'Ridge', passagePoints: [],
  departureAt: new Date('2090-07-18T08:00:00Z'), returnAt: new Date('2090-07-18T18:00:00Z'),
  finishedAt: null, partySize: null, partyMembers: [member],
};
function setup(updated = saved, existing = null) {
  const hikes = { updateParty: vi.fn().mockResolvedValue(updated), findOfHiker: vi.fn().mockResolvedValue(existing) };
  const update = makeUpdateHikeParty({ hikes, clock: { ...realClock, now: () => now }, hutTimeZone: 'Europe/Rome' });
  return { hikes, update };
}
describe('MH-23 updateHikeParty', () => {
  it('passes the owner and server time and returns the saved unknown total', async () => {
    const { update, hikes } = setup();
    expect(await update(input)).toMatchObject({ id: 12, status: 'PLANNED', partySize: null, partyMembers: [member] });
    expect(hikes.updateParty).toHaveBeenCalledWith({
      hikeId: 12, hikerId: 7, partySize: null, partyMembers: [member], now: expect.any(Function),
    });
    expect(hikes.updateParty.mock.calls[0][0].now()).toEqual(now);
    expect(hikes.findOfHiker).not.toHaveBeenCalled();
  });
  it.each(['EMPLOYEE', 'WARDEN'])('refuses %s before reading or writing', async (role) => {
    const { update, hikes } = setup();
    await expect(update({ ...input, user: { ...user, role } })).rejects.toMatchObject({ name: 'ForbiddenError' });
    expect(hikes.updateParty).not.toHaveBeenCalled();
    expect(hikes.findOfHiker).not.toHaveBeenCalled();
  });
  it('refuses the hiker as one of the other members before writing (#296)', async () => {
    const { update, hikes } = setup();
    const hiker = { ...user, firstName: 'Mara', lastName: 'Bianchi' };
    await expect(update({ ...input, user: hiker, partyMembers: [{ firstName: 'mara', lastName: 'Bianchi', phone: null }] }))
      .rejects.toMatchObject({ name: 'ValidationError' });
    expect(hikes.updateParty).not.toHaveBeenCalled();
  });
  it('refuses an undersized total before writing', async () => {
    const { update, hikes } = setup();
    await expect(update({ ...input, partySize: 1 })).rejects.toMatchObject({ name: 'ValidationError' });
    expect(hikes.updateParty).not.toHaveBeenCalled();
  });
  it('returns 404 for a missing or unowned hike', async () => {
    const { update, hikes } = setup(null);
    await expect(update(input)).rejects.toMatchObject({ name: 'NotFoundError' });
    expect(hikes.findOfHiker).toHaveBeenCalledWith({ hikeId: 12, hikerId: 7 });
  });
  it.each([
    ['started', { departureAt: now }, 'UnprocessableError', 'HIKE_STARTED'],
    ['cancelled', { finishedAt: now }, 'ConflictError', 'HIKE_ALREADY_FINISHED'],
    ['completed', { departureAt: now, finishedAt: now }, 'ConflictError', 'HIKE_ALREADY_FINISHED'],
  ])('returns the saved party when %s', async (_label, fields, name, code) => {
    const { update } = setup(null, { ...saved, ...fields });
    await expect(update({ ...input, partyMembers: [] })).rejects.toMatchObject({
      name, code, details: { hike: { partySize: null, partyMembers: [member] } },
    });
  });
});

