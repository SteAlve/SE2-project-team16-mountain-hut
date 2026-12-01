import assert from 'node:assert/strict';
import test from 'node:test';
import { menuState, menuStatusText } from '../src/lib/menuStatus.js';

test('a time with no menu can still be booked', () => {
  assert.equal(menuStatusText('empty', true), 'No menu yet for this time. You can still book it.');
});

test('a time that cannot be booked does not say it can', () => {
  assert.equal(menuStatusText('empty', false), 'No menu yet for this time.');
});

test('a menu that could not be loaded is not said to be missing', () => {
  assert.equal(menuStatusText('failed', true), 'Something went wrong on our side. Try again in a minute.');
  assert.equal(menuStatusText('loading', true), 'Loading the menu…');
});

test('the menu of a booking is set or empty', () => {
  assert.deepEqual(menuState('- Soup'), { status: 'set', menu: '- Soup' });
  assert.deepEqual(menuState(null), { status: 'empty', menu: null });
});
