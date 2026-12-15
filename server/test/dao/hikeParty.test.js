import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { close, get, run } from '../../src/dao/db.js';
import * as hikes from '../../src/dao/hikes.js';
import pg from 'pg';
import { config } from '../../src/config.js';
import { clock as realClock } from '../../src/clock.js';
import { makeUpdateHikeParty } from '../../src/usecases/updateHikeParty.js';

const pattern = 'mh23-dao-%@example.com';
const now = new Date('2090-07-18T07:00:00Z');
const departureAt = new Date('2090-07-18T08:00:00Z');
const ada = { firstName: 'Ada', lastName: 'Rossi', phone: null };
const ben = { firstName: 'Ben', lastName: 'Verdi', phone: '+39 3331234567' };
const clean = async () => {
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [pattern]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [pattern]);
};
async function fixture() {
  const user = await get(`INSERT INTO app_user (first_name,last_name,email,role,password_hash,phone)
    VALUES ('Contact','Hiker','mh23-dao-owner@example.com','HIKER','x','+393331234567') RETURNING id`);
  const hike = await hikes.insert({
    hikerId: user.id, start: null, destination: 'Lake', route: 'Ridge', passagePoints: [],
    departureAt, returnAt: new Date('2090-07-18T18:00:00Z'), partySize: 4, partyMembers: [ada, ben],
  });
  const edit = (party, extra = {}) => hikes.updateParty({ hikeId: hike.id, hikerId: user.id, now, ...party, ...extra });
  return { user, hike, edit };
}
beforeEach(clean);
afterAll(async () => { await clean(); await close(); });

async function waitForBlockedUpdate(blockerPid) {
  for (let attempt = 0; attempt < 2000; attempt += 1) {
    const { blocked } = await get(
      'SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE $1::integer = ANY(pg_blocking_pids(pid))) AS blocked',
      [blockerPid],
    );
    if (blocked) return;
  }
  throw new Error('Party update did not reach the row lock');
}

describe('MH-23 departure while an update waits', () => {
  let outcome;
  let original;
  let ownerId;

  beforeEach(async () => {
    const { user, hike } = await fixture();
    original = hike;
    ownerId = user.id;
    const blocker = new pg.Client({ connectionString: config.databaseUrl });
    let instant = new Date(departureAt.getTime() - 1);
    const update = makeUpdateHikeParty({
      hikes, clock: { ...realClock, now: () => instant }, hutTimeZone: 'Europe/Rome',
    });
    let pending;
    await blocker.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query('SELECT id FROM hike WHERE id = $1 FOR UPDATE', [hike.id]);
      const { rows } = await blocker.query('SELECT pg_backend_pid() AS pid');
      pending = update({ user: { id: user.id, role: 'HIKER' }, hikeId: hike.id, partySize: 1, partyMembers: [] })
        .then((value) => ({ value }), (error) => ({ error }));
      await waitForBlockedUpdate(rows[0].pid);
      instant = new Date(departureAt.getTime() + 1);
      await blocker.query('COMMIT');
    } finally {
      await blocker.end();
      if (pending) await pending;
    }
    outcome = await pending;
    // An unrelated database error must not count as reproducing the deadline defect.
    if (outcome.error && outcome.error.code !== 'HIKE_STARTED') throw outcome.error;
  });

  it('rejects the late edit and preserves the original party', async () => {
    expect(outcome.error).toMatchObject({ code: 'HIKE_STARTED', details: { hike: { status: 'IN_PROGRESS' } } });
    expect(await hikes.findOfHiker({ hikeId: original.id, hikerId: ownerId })).toEqual(original);
  });
});

describe('MH-23 party persistence', () => {
  it('round-trips members in order through owner and staff reads', async () => {
    const { user, hike } = await fixture();
    const expected = { partySize: 4, partyMembers: [ada, ben] };
    expect(hike).toMatchObject(expected);
    expect(await hikes.findOfHiker({ hikeId: hike.id, hikerId: user.id })).toMatchObject(expected);
    expect(await hikes.findByHiker(user.id)).toEqual([hike]);
    expect((await hikes.findActive(departureAt)).find(({ id }) => id === hike.id)).toMatchObject({
      ...expected, phone: '+393331234567',
    });
  });
  it('replaces, reorders, removes and clears members without inferring an unknown total', async () => {
    const { edit } = await fixture();
    for (const party of [
      { partySize: null, partyMembers: [ben, ada] },
      { partySize: 4, partyMembers: [ben] },
      { partySize: null, partyMembers: [] },
    ]) expect(await edit(party)).toMatchObject(party);
  });
  it.each([0, 1])('refuses edits at or after departure (%s ms)', async (offset) => {
    const { user, hike, edit } = await fixture();
    expect(await edit({ partySize: 1, partyMembers: [] }, { now: new Date(departureAt.getTime() + offset) })).toBeNull();
    expect(await hikes.findOfHiker({ hikeId: hike.id, hikerId: user.id })).toEqual(hike);
  });
  it('refuses cancelled, unowned and missing hikes without changing members', async () => {
    const { user, hike, edit } = await fixture();
    const party = { partySize: 1, partyMembers: [] };
    expect(await edit(party, { hikerId: 0 })).toBeNull();
    expect(await edit(party, { hikeId: 2147483648 })).toBeNull();
    await hikes.finish({ hikeId: hike.id, hikerId: user.id, finishedAt: now });
    expect(await edit(party)).toBeNull();
    expect(await hikes.findOfHiker({ hikeId: hike.id, hikerId: user.id })).toMatchObject({ partySize: 4, partyMembers: [ada, ben] });
  });
  it('rolls back the total and deleted members if replacement insertion fails', async () => {
    const { user, hike, edit } = await fixture();
    await expect(edit({ partySize: 3, partyMembers: [{ ...ada, firstName: '' }] })).rejects.toMatchObject({ code: '23514' });
    expect(await hikes.findOfHiker({ hikeId: hike.id, hikerId: user.id })).toEqual(hike);
  });
  it('rolls back a newly inserted hike if its members cannot be saved', async () => {
    const { user } = await fixture();
    const before = await hikes.findByHiker(user.id);
    await expect(hikes.insert({
      hikerId: user.id, start: null, destination: 'Other', route: 'Trail', passagePoints: [],
      departureAt: new Date('2090-07-19T08:00:00Z'), returnAt: new Date('2090-07-19T18:00:00Z'),
      partySize: 2, partyMembers: [{ ...ada, lastName: '' }],
    })).rejects.toMatchObject({ code: '23514' });
    expect(await hikes.findByHiker(user.id)).toEqual(before);
  });
  it('serializes competing replacements without mixing their members', async () => {
    const { user, hike, edit } = await fixture();
    const first = { partySize: 2, partyMembers: [ada] };
    const second = { partySize: null, partyMembers: [ben, ada] };
    const results = await Promise.all([edit(first), edit(second)]);
    expect(results[0]).toMatchObject(first);
    expect(results[1]).toMatchObject(second);
    const saved = await hikes.findOfHiker({ hikeId: hike.id, hikerId: user.id });
    expect([first, second]).toContainEqual({ partySize: saved.partySize, partyMembers: saved.partyMembers });
  });
  it('refuses a party edit when a finish commits while the edit waits for the row', async () => {
    const { user, hike, edit } = await fixture();
    const blocker = new pg.Client({ connectionString: config.databaseUrl });
    let pending;
    await blocker.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query('UPDATE hike SET finished_at = $2 WHERE id = $1', [hike.id, now]);
      const { rows } = await blocker.query('SELECT pg_backend_pid() AS pid');
      pending = edit({ partySize: 1, partyMembers: [] })
        .then((value) => ({ value }), (error) => ({ error }));
      await waitForBlockedUpdate(rows[0].pid);
      await blocker.query('COMMIT');
    } finally {
      await blocker.end();
      if (pending) await pending;
    }
    expect(await pending).toEqual({ value: null });
    expect(await hikes.findOfHiker({ hikeId: hike.id, hikerId: user.id })).toEqual({ ...hike, finishedAt: now });
  });
  it('cascades member deletion with the hike', async () => {
    const { hike } = await fixture();
    await run('DELETE FROM hike WHERE id = $1', [hike.id]);
    expect(await get('SELECT count(*)::integer AS count FROM hike_party_member WHERE hike_id = $1', [hike.id])).toEqual({ count: 0 });
  });
});
