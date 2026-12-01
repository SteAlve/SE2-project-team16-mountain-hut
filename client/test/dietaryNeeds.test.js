import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bookingChips,
  bookingRequests,
  countGuests,
  emptyLine,
  groupRequirements,
  guests,
  lineChips,
  lineErrors,
  needChips,
  OTHER,
  requirementsToLines,
  sameRequirements,
  toggleAllergy,
  toggleDiet,
  tooManyGuests,
  toRequirements,
} from '../src/lib/dietaryNeeds.js';

const line = (changes) => ({ ...emptyLine(1), ...changes });

test('a new line is one guest with nothing chosen', () => {
  assert.deepEqual(emptyLine(7), {
    key: 7, guests: 1, diets: [], otherDiet: '', allergies: [], otherAllergy: '', otherRequests: '',
  });
  assert.equal(guests(1), '1 guest');
  assert.equal(guests(3), '3 guests');
});

test('the guests of all the lines are counted', () => {
  assert.equal(countGuests([]), 0);
  assert.equal(countGuests([line({ guests: 3 }), line({ guests: 1 })]), 4);
});

test('Vegetarian, Vegan and Pescatarian exclude each other; Lactose-free goes with any', () => {
  let l = toggleDiet(line(), 'VEGETARIAN');
  l = toggleDiet(l, 'LACTOSE_FREE');
  assert.deepEqual(l.diets, ['VEGETARIAN', 'LACTOSE_FREE']);
  l = toggleDiet(l, 'VEGAN');
  assert.deepEqual(l.diets, ['LACTOSE_FREE', 'VEGAN']);
  l = toggleDiet(l, 'VEGAN');
  assert.deepEqual(l.diets, ['LACTOSE_FREE']);
});

test('any number of allergies; tapping again unselects', () => {
  let l = toggleAllergy(line(), 'PEANUTS');
  l = toggleAllergy(l, 'GLUTEN');
  assert.deepEqual(l.allergies, ['PEANUTS', 'GLUTEN']);
  assert.deepEqual(toggleAllergy(l, 'PEANUTS').allergies, ['GLUTEN']);
});

test('a line with no card and no request cannot be sent', () => {
  assert.ok(lineErrors(line()).line);
  assert.ok(lineErrors(line({ otherRequests: '   ' })).line);
  assert.deepEqual(lineErrors(line({ otherRequests: 'No spicy food' })), {});
  assert.deepEqual(lineErrors(line({ diets: ['VEGAN'] })), {});
});

test('Other needs its text, at most 100 characters', () => {
  assert.equal(lineErrors(line({ allergies: [OTHER] })).otherAllergy, 'Write which allergy, or unselect Other.');
  assert.equal(lineErrors(line({ diets: [OTHER], otherDiet: '  ' })).otherDiet, 'Write which diet, or unselect Other.');
  assert.equal(lineErrors(line({ allergies: [OTHER], otherAllergy: 'x'.repeat(101) })).otherAllergy, 'Too long: at most 100 characters.');
  assert.deepEqual(lineErrors(line({ allergies: [OTHER], otherAllergy: 'x'.repeat(100) })), {});
  // A text left behind by an unselected Other is not checked and not sent.
  assert.deepEqual(lineErrors(line({ diets: ['VEGAN'], otherDiet: 'x'.repeat(200) })), {});
});

test('other requests are at most 300 characters', () => {
  const errors = lineErrors(line({ diets: ['VEGAN'], otherRequests: 'x'.repeat(301) }));
  assert.equal(errors.otherRequests, 'Too long: at most 300 characters.');
});

test('a line of N guests becomes N equal requirements, in the order of the lines', () => {
  const lines = [
    line({ guests: 1, diets: ['VEGAN'], allergies: ['PEANUTS'] }),
    line({ guests: 2, diets: ['VEGETARIAN', OTHER], otherDiet: ' halal ', otherRequests: ' ' }),
    line({ guests: 1, allergies: [OTHER], otherAllergy: 'sesame', otherRequests: ' No mushrooms ', otherDiet: 'unused' }),
  ];
  assert.deepEqual(toRequirements(lines), [
    { diets: ['VEGAN'], allergies: ['PEANUTS'] },
    { diets: ['VEGETARIAN'], allergies: [], otherDiet: 'halal' },
    { diets: ['VEGETARIAN'], allergies: [], otherDiet: 'halal' },
    { diets: [], allergies: [], otherAllergy: 'sesame', otherRequests: 'No mushrooms' },
  ]);
});

test('chips show the allergies first, then the diets; Other shows its text', () => {
  assert.deepEqual(lineChips(line({ diets: ['VEGAN'], allergies: ['PEANUTS', OTHER], otherAllergy: 'sesame' })), [
    { kind: 'allergy', name: 'Peanuts' },
    { kind: 'allergy', name: 'sesame' },
    { kind: 'diet', name: 'Vegan' },
  ]);
  assert.deepEqual(lineChips(line({ diets: [OTHER] })), [{ kind: 'diet', name: 'Other' }]);
  assert.deepEqual(
    needChips({ diets: ['LACTOSE_FREE'], otherDiet: null, allergies: ['TREE_NUTS'], otherAllergy: null }),
    [{ kind: 'allergy', name: 'Tree nuts' }, { kind: 'diet', name: 'Lactose-free' }],
  );
});

test('the saved requirements are grouped by exactly the same needs, with how many guests', () => {
  const saved = (changes) => ({
    diets: [], otherDiet: null, allergies: [], otherAllergy: null, otherRequests: null, hasAllergies: false, ...changes,
  });
  const groups = groupRequirements([
    saved({ diets: ['VEGAN'], allergies: ['PEANUTS'], hasAllergies: true }),
    saved({ diets: ['VEGETARIAN'] }),
    saved({ allergies: ['SHELLFISH'], otherRequests: 'No mushrooms, please', hasAllergies: true }),
    saved({ diets: ['VEGETARIAN'] }),
    saved({ allergies: ['SHELLFISH'], hasAllergies: true }),
  ]);
  assert.deepEqual(groups, [
    { count: 1, chips: [{ kind: 'allergy', name: 'Peanuts' }, { kind: 'diet', name: 'Vegan' }], request: null },
    { count: 2, chips: [{ kind: 'diet', name: 'Vegetarian' }], request: null },
    { count: 1, chips: [{ kind: 'allergy', name: 'Shellfish' }], request: 'No mushrooms, please' },
    { count: 1, chips: [{ kind: 'allergy', name: 'Shellfish' }], request: null },
  ]);
});

test('the same needs chosen in another order are one group', () => {
  const a = { diets: ['VEGAN', 'LACTOSE_FREE'], otherDiet: null, allergies: ['MILK', 'EGGS'], otherAllergy: null, otherRequests: null };
  const b = { ...a, diets: ['LACTOSE_FREE', 'VEGAN'], allergies: ['EGGS', 'MILK'] };
  assert.equal(groupRequirements([a, b]).length, 1);
  assert.equal(groupRequirements([a, b])[0].count, 2);
});

const saved = (extra) => ({ diets: [], otherDiet: null, allergies: [], otherAllergy: null, otherRequests: null, hasAllergies: false, ...extra });

test('saved requirements become lines: equal guests share a line, in the order of the first guest', () => {
  const lines = requirementsToLines([
    saved({ diets: ['VEGAN'] }),
    saved({ allergies: ['PEANUTS'], hasAllergies: true }),
    saved({ diets: ['VEGAN'] }),
  ]);
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map((l) => [l.key, l.guests, l.diets, l.allergies]), [
    [1, 2, ['VEGAN'], []],
    [2, 1, [], ['PEANUTS']],
  ]);
});

test('a saved other diet, other allergy and request come back into the line, with Other chosen', () => {
  const [line] = requirementsToLines([saved({ otherDiet: 'halal', otherAllergy: 'sesame', otherRequests: 'No spicy food' })]);
  assert.deepEqual(line.diets, ['OTHER']);
  assert.equal(line.otherDiet, 'halal');
  assert.deepEqual(line.allergies, ['OTHER']);
  assert.equal(line.otherAllergy, 'sesame');
  assert.equal(line.otherRequests, 'No spicy food');
});

test('lines of saved requirements go back to the same requirements', () => {
  const requirements = [
    saved({ diets: ['VEGETARIAN', 'LACTOSE_FREE'], otherAllergy: 'sesame', allergies: ['EGGS'] }),
    saved({ otherRequests: 'High chair' }),
  ];
  assert.equal(sameRequirements(toRequirements(requirementsToLines(requirements)), requirements), true);
});

test('requirements are compared without the order of the guests and without the extra fields of the server', () => {
  assert.equal(sameRequirements([saved({ diets: ['VEGAN'] }), saved({ allergies: ['FISH'] })], [{ allergies: ['FISH'] }, { diets: ['VEGAN'] }]), true);
  assert.equal(sameRequirements([saved({ diets: ['VEGAN'] })], [{ diets: ['VEGETARIAN'] }]), false);
  assert.equal(sameRequirements([saved({ diets: ['VEGAN'] })], []), false);
});

test('the chips of a booking list each need once', () => {
  const chips = bookingChips([
    saved({ diets: ['VEGAN'], allergies: ['PEANUTS'] }),
    saved({ diets: ['VEGAN'] }),
    saved({ allergies: ['PEANUTS', 'GLUTEN'] }),
  ]);
  assert.deepEqual(chips.map((c) => c.name), ['Peanuts', 'Vegan', 'Gluten']);
  assert.deepEqual(bookingChips([]), []);
});

test('the text-only requests of a booking are listed once each', () => {
  assert.deepEqual(bookingRequests([]), []);
  assert.deepEqual(
    bookingRequests([
      { diets: [], allergies: [], otherRequests: 'High chair' },
      { diets: ['VEGAN'], allergies: [], otherRequests: null },
      { diets: [], allergies: [], otherRequests: ' High chair ' },
      { diets: [], allergies: [], otherRequests: 'Small portion' },
    ]),
    ['High chair', 'Small portion'],
  );
});

test('the alert of too many guests says how many the needs count and how many the party is (#152)', () => {
  assert.equal(
    tooManyGuests(4, 1),
    'The dietary needs are for 4 guests, more than the 1 person of the party. Remove a line or lower its guests.',
  );
  assert.equal(tooManyGuests(5, 3).includes('more than the 3 people of the party'), true);
});
