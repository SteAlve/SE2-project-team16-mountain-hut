// MH-12 Monitor occupancy: what the staff sees of the seats booked on a slot and on each of its tables,
// through the real app, the real database and the local SMTP inbox. The bookings are made through the
// API, by the hikers and by the staff. The dates are in 2090 and the table sets are named "test-".
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startSmtpInbox } from '../helpers/smtpInbox.js';

const inbox = await startSmtpInbox();
// These must be set before app.js and its mailer are imported.
Object.assign(process.env, {
  SMTP_HOST: '127.0.0.1', SMTP_PORT: String(inbox.port), SMTP_USER: '', SMTP_PASSWORD: '',
  MAIL_FROM: 'QUOTA <no-reply@quota.example>',
});
const { app } = await import('../../src/app.js');
const { close, get, run } = await import('../../src/dao/db.js');
const { config } = await import('../../src/config.js');
const users = await import('../../src/dao/users.js');
const { hash } = await import('../../src/passwordHasher.js');
const { cleanBookingData, createHiker, createSlot } = await import('../helpers/bookingFixtures.js');

const PASSWORD = 'password123';
const DAY = '2090-10-12';

const clean = async () => {
  await cleanBookingData();
  await run("DELETE FROM app_user WHERE email LIKE 'mh12.%@example.com'");
};

beforeEach(async () => {
  await clean();
  inbox.clear();
});
afterAll(async () => {
  try {
    await clean();
  } finally {
    await close();
    await inbox.stop();
  }
});

const email = (name) => `mh12.${name}.${randomUUID()}@example.com`;
// Stays under the 35-character table set name limit.
const setName = () => `test-${randomUUID().slice(0, 30)}`;

async function staff(role = 'EMPLOYEE') {
  const address = email(role.toLowerCase());
  await users.insert({ firstName: 'Test', lastName: 'Staff', email: address, phone: null, role, passwordHash: await hash(PASSWORD) });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: address, password: PASSWORD }).expect(200);
  return agent;
}

async function hiker() {
  const address = email('hiker');
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ firstName: 'Giulia', lastName: 'Rossi', email: address, password: PASSWORD }).expect(201);
  return { agent, id: (await users.findByEmail(address)).id };
}

// A booking of a party, as the app does it: the server proposes the tables of the party (the seating
// preview) and the booking takes them. The answer has the tables the party got.
async function book(agent, slot, partySize) {
  const preview = await request(app).get(`/api/slots/${slot.slotId}/seating`).query({ partySize }).expect(200);
  return (await agent.post('/api/bookings').send({ slotId: slot.slotId, partySize, tables: preview.body.tables }).expect(201)).body;
}

const staffSlots = async (agent, from = DAY, to = DAY) => (await agent.get('/api/staff/slots').query({ from, to }).expect(200)).body;
const staffSlot = async (agent, slot) => (await staffSlots(agent)).find(({ slotId }) => slotId === slot.slotId);
const hikerSlot = async (slot) => (await request(app).get('/api/slots').expect(200)).body.find(({ slotId }) => slotId === slot.slotId);
const tablesOf = (slot) => slot.tableSet.tables.map(({ tableNumber, bookedSeats }) => [tableNumber, bookedSeats]);
// The seats a booking has on tables 1 and 2, in the shape of tablesOf.
const seatsOf = (booking) => [1, 2].map((number) => [number, booking.tables.find(({ tableNumber }) => tableNumber === number)?.seats ?? 0]);

describe('GET /api/staff/slots, the occupancy of the slots', () => {
  it('has every seat free and no booked seat on any table for a slot nobody booked', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [6, 4] });

    const listed = await staffSlot(employee, slot);
    expect(listed).toMatchObject({ totalSeats: 10, bookedSeats: 0, freeSeats: 10 });
    expect(listed.tableSet.tables).toEqual([
      { tableNumber: 1, capacity: 6, bookedSeats: 0 },
      { tableNumber: 2, capacity: 4, bookedSeats: 0 },
    ]);
  });

  it('shows the seats a hiker booked, on the slot and on the table the party got', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [6, 4] });
    await book((await hiker()).agent, slot, 5);

    const listed = await staffSlot(employee, slot);
    expect(listed).toMatchObject({ totalSeats: 10, bookedSeats: 5, freeSeats: 5 });
    expect(listed.tableSet.tables).toEqual([
      { tableNumber: 1, capacity: 6, bookedSeats: 5 },
      { tableNumber: 2, capacity: 4, bookedSeats: 0 },
    ]);
  });

  it('shows a party split on two tables with the seats it has on each', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [6, 4] });
    const booking = await book((await hiker()).agent, slot, 8);
    expect(booking.tables).toHaveLength(2);

    const listed = await staffSlot(employee, slot);
    expect(listed).toMatchObject({ totalSeats: 10, bookedSeats: 8, freeSeats: 2 });
    expect(tablesOf(listed)).toEqual(seatsOf(booking));
  });

  it('is the same for the warden as for an employee', async () => {
    const slot = await createSlot({ date: DAY, seats: [4] });
    await book((await hiker()).agent, slot, 3);
    expect(await staffSlot(await staff('WARDEN'), slot)).toMatchObject({ bookedSeats: 3, freeSeats: 1 });
    expect(await staffSlot(await staff('EMPLOYEE'), slot)).toMatchObject({ bookedSeats: 3, freeSeats: 1 });
  });

  it('adds up the bookings of different hikers, until the slot is full', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [4, 2] });
    await book((await hiker()).agent, slot, 3);
    expect(await staffSlot(employee, slot)).toMatchObject({ bookedSeats: 3, freeSeats: 3 });

    await book((await hiker()).agent, slot, 2);
    const almost = await staffSlot(employee, slot);
    expect(almost).toMatchObject({ bookedSeats: 5, freeSeats: 1 });
    expect(tablesOf(almost)).toEqual([[1, 3], [2, 2]]);

    await book((await hiker()).agent, slot, 1);
    const full = await staffSlot(employee, slot);
    expect(full).toMatchObject({ totalSeats: 6, bookedSeats: 6, freeSeats: 0 });
    expect(tablesOf(full)).toEqual([[1, 4], [2, 2]]);
  });

  it('counts the booking that the staff makes for a hiker', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [4, 4] });
    const guest = await hiker();
    const preview = await employee.get(`/api/staff/slots/${slot.slotId}/seating`).query({ partySize: 5 }).expect(200);
    await employee.post('/api/staff/bookings').send({
      hikerId: guest.id, slotId: slot.slotId, partySize: 5, tables: preview.body.tables,
    }).expect(201);

    const listed = await staffSlot(employee, slot);
    expect(listed).toMatchObject({ bookedSeats: 5, freeSeats: 3 });
    expect(preview.body.tables).toEqual([{ tableNumber: 1, seats: 4 }, { tableNumber: 2, seats: 1 }]);
    expect(tablesOf(listed)).toEqual([[1, 4], [2, 1]]);
  });

  it('frees the seats of a booking that is cancelled, and keeps the other bookings', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [6, 4] });
    const leaving = await hiker();
    const staying = await hiker();
    const cancelled = await book(leaving.agent, slot, 5);
    await book(staying.agent, slot, 4);
    const both = await staffSlot(employee, slot);
    expect(both).toMatchObject({ bookedSeats: 9, freeSeats: 1 });
    expect(tablesOf(both)).toEqual([[1, 5], [2, 4]]);

    await leaving.agent.delete(`/api/bookings/${cancelled.id}`).expect(204);

    const listed = await staffSlot(employee, slot);
    expect(listed).toMatchObject({ bookedSeats: 4, freeSeats: 6 });
    expect(tablesOf(listed)).toEqual([[1, 0], [2, 4]]);
  });

  it('follows a hiker who changes the party of a booking', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [6, 4] });
    const guest = await hiker();
    const booking = await book(guest.agent, slot, 4);
    expect(await staffSlot(employee, slot)).toMatchObject({ bookedSeats: 4, freeSeats: 6 });

    // After each change the seats of the tables are the seats the booking has now.
    for (const partySize of [2, 7]) {
      const changed = (await guest.agent.patch(`/api/bookings/${booking.id}`).send({ partySize }).expect(200)).body;
      const listed = await staffSlot(employee, slot);
      expect(listed).toMatchObject({ bookedSeats: partySize, freeSeats: 10 - partySize });
      expect(tablesOf(listed)).toEqual(seatsOf(changed));
    }
  });

  it('lists the slots of the days asked with the seats booked on each, and no seat of the others', async () => {
    const employee = await staff();
    const before = await createSlot({ date: '2090-10-11', seats: [4] });
    const lunch = await createSlot({ date: DAY, startsAt: '12:00', endsAt: '13:00', seats: [4] });
    const dinner = await createSlot({ date: DAY, startsAt: '19:00', endsAt: '20:00', seats: [4, 2] });
    const next = await createSlot({ date: '2090-10-13', seats: [4] });
    for (const [slot, partySize] of [[before, 2], [lunch, 1], [dinner, 5], [next, 4]]) await book((await hiker()).agent, slot, partySize);

    const list = await staffSlots(employee, DAY, '2090-10-13');
    expect(list.map(({ slotId, bookedSeats, freeSeats }) => [slotId, bookedSeats, freeSeats])).toEqual([
      [lunch.slotId, 1, 3],
      [dinner.slotId, 5, 1],
      [next.slotId, 4, 0],
    ]);
  });

  it('keeps apart two slots that share a table set, which have the same tables', async () => {
    const employee = await staff();
    const set = (await employee.post('/api/staff/table-sets').send({
      name: setName(), tables: [{ tableNumber: 1, capacity: 4 }, { tableNumber: 2, capacity: 2 }],
    }).expect(201)).body;
    const slotOf = async (startsAt, endsAt) => (await employee.post('/api/staff/slots')
      .send({ date: DAY, startsAt, endsAt, tableSetId: set.tableSetId }).expect(201)).body;
    const lunch = await slotOf('12:00', '13:00');
    const dinner = await slotOf('19:00', '20:00');
    await book((await hiker()).agent, lunch, 5);

    const [listedLunch, listedDinner] = await staffSlots(employee);
    expect(listedLunch).toMatchObject({ slotId: lunch.slotId, bookedSeats: 5, freeSeats: 1 });
    expect(tablesOf(listedLunch)).toEqual([[1, 4], [2, 1]]);
    expect(listedDinner).toMatchObject({ slotId: dinner.slotId, bookedSeats: 0, freeSeats: 6 });
    expect(tablesOf(listedDinner)).toEqual([[1, 0], [2, 0]]);
  });

  it('agrees with the free seats a hiker sees when booking', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [4, 4] });
    expect((await hikerSlot(slot)).freeSeats).toBe(8);

    await book((await hiker()).agent, slot, 5);
    const listed = await staffSlot(employee, slot);
    expect(listed.freeSeats).toBe(3);
    expect((await hikerSlot(slot)).freeSeats).toBe(listed.freeSeats);

    for (const { totalSeats, bookedSeats, freeSeats } of await staffSlots(employee)) {
      expect(bookedSeats + freeSeats).toBe(totalSeats);
    }
  });

  it('shows 0 seats, none booked and none free, for a slot that has no table set', async () => {
    const employee = await staff();
    const slot = (await employee.post('/api/staff/slots').send({ date: DAY, startsAt: '12:00', endsAt: '13:00' }).expect(201)).body;
    expect(await staffSlot(employee, slot)).toMatchObject({ tableSet: null, totalSeats: 0, bookedSeats: 0, freeSeats: 0 });
  });
});

describe('PUT /api/staff/slots/:slotId/table-set, the occupancy in its answer', () => {
  it('gives the booked seats when the slot has the set already, the same as the list', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, seats: [6, 4] });
    await book((await hiker()).agent, slot, 4);
    await book((await hiker()).agent, slot, 2);

    const res = await employee.put(`/api/staff/slots/${slot.slotId}/table-set`).send({ tableSetId: slot.tableSetId }).expect(200);
    expect(res.body).toMatchObject({ slotId: slot.slotId, totalSeats: 10, bookedSeats: 6, freeSeats: 4 });
    expect(tablesOf(res.body)).toEqual([[1, 2], [2, 4]]);
    expect(res.body).toEqual(await staffSlot(employee, slot));
  });

  it('has every seat free for a slot that gets its set now, and then follows what is booked on it', async () => {
    const employee = await staff();
    const set = (await employee.post('/api/staff/table-sets').send({
      name: setName(), tables: [{ tableNumber: 1, capacity: 4 }, { tableNumber: 2, capacity: 4 }],
    }).expect(201)).body;
    const created = (await employee.post('/api/staff/slots').send({ date: DAY, startsAt: '12:00', endsAt: '13:00' }).expect(201)).body;

    const assigned = (await employee.put(`/api/staff/slots/${created.slotId}/table-set`).send({ tableSetId: set.tableSetId }).expect(200)).body;
    expect(assigned).toMatchObject({ totalSeats: 8, bookedSeats: 0, freeSeats: 8 });
    expect(tablesOf(assigned)).toEqual([[1, 0], [2, 0]]);

    await book((await hiker()).agent, created, 6);
    expect(await staffSlot(employee, created)).toMatchObject({ bookedSeats: 6, freeSeats: 2 });
  });

  // Another request gives the slot the same set and a booking lands, after the slot was read and before
  // it is updated: the update changes nothing, and the slot had no set when it was read.
  it('gives the booked seats when the same set is given and booked while it is being given', async () => {
    const employee = await staff();
    const set = (await employee.post('/api/staff/table-sets').send({
      name: setName(), tables: [{ tableNumber: 1, capacity: 4 }, { tableNumber: 2, capacity: 4 }],
    }).expect(201)).body;
    const slot = (await employee.post('/api/staff/slots').send({ date: DAY, startsAt: '12:00', endsAt: '13:00' }).expect(201)).body;
    const guest = await createHiker(email('race'));

    // The other request, in one transaction that is not committed yet: the set, then a booking of 2.
    const other = new pg.Client({ connectionString: config.databaseUrl });
    let pending;
    await other.connect();
    try {
      await other.query('BEGIN');
      await other.query('UPDATE slot SET table_set_id = $2 WHERE id = $1', [slot.slotId, set.tableSetId]);
      const booking = await other.query(
        'INSERT INTO booking (slot_id, table_set_id, hiker_id, party_size) VALUES ($1, $2, $3, 2) RETURNING id',
        [slot.slotId, set.tableSetId, guest.id],
      );
      await other.query(
        `INSERT INTO booking_table (booking_id, slot_id, table_set_id, hut_table_id, seat_count)
         SELECT $1, $2, $3, id, 2 FROM hut_table WHERE table_set_id = $3 AND table_number = 1`,
        [booking.rows[0].id, slot.slotId, set.tableSetId],
      );

      // The request still reads a slot without a set, then its UPDATE waits for the lock of the row.
      pending = employee.put(`/api/staff/slots/${slot.slotId}/table-set`).send({ tableSetId: set.tableSetId }).then((res) => res);
      let waiting = 0;
      for (let attempt = 0; attempt < 2000 && waiting !== 1; attempt += 1) {
        waiting = (await get(`
          SELECT COUNT(*)::INTEGER AS count FROM pg_stat_activity
          WHERE datname = current_database() AND cardinality(pg_blocking_pids(pid)) > 0
            AND pid IN (SELECT pid FROM pg_locks WHERE relation = 'slot'::REGCLASS AND mode = 'RowExclusiveLock' AND granted)
        `)).count;
      }
      expect(waiting, 'The UPDATE of the slot must be waiting on the real row lock').toBe(1);
      await other.query('COMMIT');
    } finally {
      // Ending the connection rolls back what was not committed, so the request can always finish.
      await other.end();
      await Promise.allSettled([pending]);
    }

    const res = await pending;
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ slotId: slot.slotId, totalSeats: 8, bookedSeats: 2, freeSeats: 6 });
    expect(tablesOf(res.body)).toEqual([[1, 2], [2, 0]]);
  });

  it('does not show the seats booked on another slot that has the same set', async () => {
    const employee = await staff();
    const slot = await createSlot({ date: DAY, startsAt: '12:00', endsAt: '13:00', seats: [4] });
    const other = (await employee.post('/api/staff/slots')
      .send({ date: DAY, startsAt: '19:00', endsAt: '20:00', tableSetId: slot.tableSetId }).expect(201)).body;
    await book((await hiker()).agent, slot, 4);

    const res = await employee.put(`/api/staff/slots/${other.slotId}/table-set`).send({ tableSetId: slot.tableSetId }).expect(200);
    expect(res.body).toMatchObject({ slotId: other.slotId, bookedSeats: 0, freeSeats: 4 });
  });
});
