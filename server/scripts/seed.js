/**
 * SEED: creates the demo accounts (one warden, two employees, one hiker) and the demo table sets and meal
 * slots (the next three weeks, counted from the day it runs), most of them with a menu, so that the app can be tried and demoed without a sign up page for staff.
 * Run it with `npm run db:seed`, after `npm run db:migrate`.
 * It is safe to run again: an account whose email already exists is left untouched, a slot
 * that already has bookings is not changed, and a demo slot that another slot of the day overlaps
 * (one the staff added) is skipped. A menu is written only on a demo slot that has none, so a menu the
 * staff wrote is never replaced (one they deleted comes back).
 *
 * The password below is a DEMO password, published in docs/docker-demo.md. Do not seed a real hut with it.
 */
import { fileURLToPath } from 'node:url';
import { clock } from '../src/clock.js';
import { config } from '../src/config.js';
import { close, get, inTransaction, run } from '../src/dao/db.js';
import * as users from '../src/dao/users.js';
import { hash } from '../src/passwordHasher.js';

export const DEMO_PASSWORD = 'quota-demo-2026';

export const DEMO_STAFF = [
  { firstName: 'Emily', lastName: 'Parker', email: 'emily.parker@quota.example', role: 'WARDEN' },
  { firstName: 'James', lastName: 'Taylor', email: 'james.taylor@quota.example', role: 'EMPLOYEE' },
  { firstName: 'Oliver', lastName: 'Wilson', email: 'oliver.wilson@quota.example', role: 'EMPLOYEE' },
];

// A hiker can sign up from the app; this one is ready for demos, with the same password.
export const DEMO_HIKERS = [
  { firstName: 'Lucas', lastName: 'Bennett', email: 'lucas.bennett@quota.example', role: 'HIKER' },
];

// Demo layouts vary the number and capacity of tables from service to service.
export const DEMO_TABLE_LAYOUTS = [
  { name: 'Demo Compact', tableCapacities: [2, 2, 2, 4, 4, 6] },
  { name: 'Demo Balanced', tableCapacities: [2, 3, 4, 4, 6, 8] },
  { name: 'Demo Mixed', tableCapacities: [2, 3, 4, 5, 6, 7, 8] },
  { name: 'Demo Large Groups', tableCapacities: [4, 6, 6, 8] },
];

// The service days, as a number of days from the day the seed runs (tomorrow is 1).
const DEMO_DAY_OFFSETS = [1, 2, 4, 5, 7, 9, 10, 12, 13, 15, 16, 18, 20, 21];
const DEMO_MEAL_TIMES = [
  { startsAt: '12:00', endsAt: '13:00' },
  { startsAt: '13:00', endsAt: '14:00' },
  { startsAt: '19:00', endsAt: '21:00' },
];

// The menus of the demo, per meal time, as the staff would write them (the rules are in domain/menu.js).
// A null is a slot left with no menu, to see "No menu yet". Every third day has the same menus.
const menu = (...lines) => lines.join('\n');
export const DEMO_MENUS = {
  '12:00': [
    menu('**Quick lunch**', '- Canederli in broth', '- Cheese board with mountain honey', '- Blueberry tart'),
    menu('**Hiker\'s plate**', '- Speck, local cheese and rye bread', '- Potato salad', '- Yoghurt with berries'),
    null,
  ],
  '13:00': [
    menu('**Lunch**', '- Barley soup with speck', '- Polenta with venison stew', '- Apple strudel'),
    null,
    menu('**Lunch**', '- Minestrone with barley *(vegan)*', '- Tagliatelle with venison ragù', '- Panna cotta with berries'),
  ],
  '19:00': [
    menu(
      '**Dinner – three courses**',
      '- Starters',
      '  - Canederli in broth',
      '  - Barley soup with speck and leeks',
      '- Main courses',
      '  - Roast pork with potatoes and red cabbage',
      '  - Polenta with porcini mushrooms *(vegetarian)*',
      '  - Pizzoccheri with cabbage and cheese',
      '- Desserts',
      '  - Blueberry tart',
      '  - Apple strudel with vanilla cream',
      '*Coffee and herbal tea included. Ask the staff about allergens.*',
    ),
    menu(
      '**Dinner**',
      '- Pumpkin cream soup',
      '- Second course',
      '  - Roast pork with potatoes',
      '  - Cheese dumplings with melted butter *(vegetarian)*',
      '- Apple strudel with vanilla cream',
      '*Water and bread included.*',
    ),
    menu(
      '**Polenta evening**',
      '- Polenta with',
      '  - venison stew',
      '  - porcini mushrooms *(vegetarian)*',
      '  - melted cheese',
      '- Grilled vegetables',
      '- Chestnut cake',
      '',
      '*On Polenta evenings everybody eats at the same time: please be at the table at 19:00.*',
    ),
  ],
};

// The menu of a demo slot depends on its date, not on the day of the run: running the seed again on another
// day gives the same slot the same menu, and leaves with none the slots that have none.
const demoMenu = (serviceDate, startsAt) => {
  const menus = DEMO_MENUS[startsAt];
  return menus[(Date.parse(serviceDate) / 86_400_000) % menus.length];
};

// The demo slots of a run. `today` is 'YYYY-MM-DD', the day of the hut; the days are counted from it.
export const demoSlots = (today) => {
  const [year, month, day] = today.split('-').map(Number);
  return DEMO_DAY_OFFSETS.flatMap((offset) => {
    const serviceDate = new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10);
    return DEMO_MEAL_TIMES.map((meal, mealIndex) => ({
      serviceDate,
      ...meal,
      tableSetName: DEMO_TABLE_LAYOUTS[(offset + mealIndex) % DEMO_TABLE_LAYOUTS.length].name,
      menu: demoMenu(serviceDate, meal.startsAt),
    }));
  });
};

// Returns the emails of the accounts it created; an account whose email exists is left untouched.
async function seedAccounts(accounts) {
  const passwordHash = await hash(DEMO_PASSWORD);
  const created = [];
  for (const account of accounts) {
    const user = await users.insert({ ...account, phone: null, passwordHash });
    if (user) created.push(account.email);
  }
  return created;
}

export const seedStaff = () => seedAccounts(DEMO_STAFF);
export const seedHikers = () => seedAccounts(DEMO_HIKERS);

// `today` is a parameter so that a test can fix it; by default it is today in the time zone of the hut.
export async function seedSlots(today = clock.today(config.hutTimeZone)) {
  return inTransaction(async () => {
    const tableSetIds = new Map();
    let tablesCreated = 0;
    for (const layout of DEMO_TABLE_LAYOUTS) {
      await run('INSERT INTO table_set (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [layout.name]);
      const tableSet = await get('SELECT id FROM table_set WHERE name = $1', [layout.name]);
      tableSetIds.set(layout.name, tableSet.id);

      for (const [index, seatCapacity] of layout.tableCapacities.entries()) {
        const result = await run(
          `INSERT INTO hut_table (table_set_id, table_number, seat_capacity)
           VALUES ($1, $2, $3)
           ON CONFLICT (table_set_id, table_number) DO NOTHING`,
          [tableSet.id, index + 1, seatCapacity],
        );
        tablesCreated += result.rowCount;
      }
    }

    let slotsSeeded = 0;
    let menusSeeded = 0;
    for (const slot of demoSlots(today)) {
      const result = await run(
        `INSERT INTO slot AS existing (service_date, starts_at, ends_at, table_set_id)
         SELECT $1::DATE, $2::TIME, $3::TIME, $4::INTEGER
         WHERE NOT EXISTS (
           SELECT 1 FROM slot AS other
           WHERE other.service_date = $1 AND other.starts_at <> $2
             AND other.starts_at < $3 AND other.ends_at > $2
         )
         ON CONFLICT (service_date, starts_at) DO UPDATE
         SET ends_at = EXCLUDED.ends_at, table_set_id = EXCLUDED.table_set_id
         WHERE NOT EXISTS (
           SELECT 1 FROM booking WHERE booking.slot_id = existing.id
         )`,
        [slot.serviceDate, slot.startsAt, slot.endsAt, tableSetIds.get(slot.tableSetName)],
      );
      slotsSeeded += result.rowCount;

      if (slot.menu === null) continue;
      // Only the demo slots: a slot the staff added at the same time has its own table set, or none.
      const saved = await run(
        `UPDATE slot SET menu = $3, menu_saved_at = $4
         WHERE service_date = $1 AND starts_at = $2 AND menu IS NULL AND table_set_id = ANY($5)`,
        [slot.serviceDate, slot.startsAt, slot.menu, clock.now(), [...tableSetIds.values()]],
      );
      menusSeeded += saved.rowCount;
    }

    return { tablesCreated, slotsSeeded, menusSeeded };
  });
}

// Only when started as a script (npm run db:seed), not when imported by the tests.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const staffCreated = await seedStaff();
    const hikersCreated = await seedHikers();
    const { tablesCreated, slotsSeeded, menusSeeded } = await seedSlots();
    console.log(staffCreated.length > 0 ? `Created staff: ${staffCreated.join(', ')}` : 'Demo staff already present.');
    console.log(hikersCreated.length > 0 ? `Created hikers: ${hikersCreated.join(', ')}` : 'Demo hiker already present.');
    console.log(`Added ${tablesCreated} demo tables, seeded ${slotsSeeded} demo slots and wrote ${menusSeeded} demo menus.`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await close();
  }
}
