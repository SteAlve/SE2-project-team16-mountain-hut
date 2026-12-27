/**
 * SEED TEASER: the data to record the teaser video (TeaserVideo.md of the course): the accounts of the
 * scenario, two table sets and one week of slots to repeat (18-24 January 2027). The week has no 12:00
 * slot on Saturday: in the video the warden adds it, with the outdoor table, on 30 January.
 * Run it on an empty database, after the migrations: node scripts/seedTeaser.js
 * It does not create the demo hikes of seed.js, so the staff see no overdue pop-up while recording.
 */
import { close, get, inTransaction, run } from '../src/dao/db.js';
import * as users from '../src/dao/users.js';
import { hash } from '../src/passwordHasher.js';
import { DEMO_PASSWORD } from './seed.js';

const ACCOUNTS = [
  { firstName: 'Giulia', lastName: 'Ferri', email: 'giulia@quota.example', role: 'WARDEN' },
  { firstName: 'Marta', lastName: 'Villa', email: 'marta@quota.example', role: 'EMPLOYEE' },
  { firstName: 'Enzo', lastName: 'Sala', email: 'enzo@quota.example', role: 'EMPLOYEE' },
  { firstName: 'Maya', lastName: 'Brown', email: 'maya@quota.example', role: 'HIKER' },
  { firstName: 'Omar', lastName: 'Haddad', email: 'omar@quota.example', role: 'HIKER' },
];

const TABLE_SETS = {
  'Dining room': [2, 2, 4, 4, 6],
  'Dinner': [2, 4, 4, 6, 8],
};

const DAYS = ['18', '19', '20', '21', '22', '23', '24'].map((day) => `2027-01-${day}`);
const SATURDAY = '2027-01-23';
const MEALS = [
  { startsAt: '12:00', endsAt: '13:00', tableSet: 'Dining room' },
  { startsAt: '13:00', endsAt: '14:00', tableSet: 'Dining room' },
  { startsAt: '19:00', endsAt: '21:00', tableSet: 'Dinner' },
];

async function seedTeaser() {
  const passwordHash = await hash(DEMO_PASSWORD);
  for (const account of ACCOUNTS) {
    await users.insert({ ...account, phone: null, passwordHash });
  }

  await inTransaction(async () => {
    const tableSetIds = new Map();
    for (const [name, capacities] of Object.entries(TABLE_SETS)) {
      await run('INSERT INTO table_set (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
      const { id } = await get('SELECT id FROM table_set WHERE name = $1', [name]);
      tableSetIds.set(name, id);
      for (const [index, seatCapacity] of capacities.entries()) {
        await run(
          `INSERT INTO hut_table (table_set_id, table_number, seat_capacity)
           VALUES ($1, $2, $3)
           ON CONFLICT (table_set_id, table_number) DO NOTHING`,
          [id, index + 1, seatCapacity],
        );
      }
    }

    for (const day of DAYS) {
      for (const meal of MEALS) {
        if (day === SATURDAY && meal.startsAt === '12:00') continue;
        await run(
          `INSERT INTO slot (service_date, starts_at, ends_at, table_set_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (service_date, starts_at) DO NOTHING`,
          [day, meal.startsAt, meal.endsAt, tableSetIds.get(meal.tableSet)],
        );
      }
    }
  });
}

try {
  await seedTeaser();
  console.log(`Teaser data ready: ${ACCOUNTS.map((account) => account.email).join(', ')}`);
  console.log('Password: the demo password of docs/docker-demo.md.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await close();
}
