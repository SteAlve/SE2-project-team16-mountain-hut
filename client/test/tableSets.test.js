import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABLE_SET_NAME_MAX, validateTableSet } from '../src/lib/tableSets.js';

const table = { tableNumber: 1, capacity: 2 };
const nameError = (name) => validateTableSet({ name, tables: [table] }).name;

test('a name of exactly 35 characters has no error', () => {
  assert.equal(nameError('a'.repeat(TABLE_SET_NAME_MAX)), undefined);
});

test('a name of 36 characters asks for at most 35', () => {
  assert.equal(nameError('a'.repeat(TABLE_SET_NAME_MAX + 1)), `Use at most ${TABLE_SET_NAME_MAX} characters.`);
});

test('the length counts the trimmed name, so 35 characters padded with spaces has no error', () => {
  assert.equal(nameError(` ${'a'.repeat(TABLE_SET_NAME_MAX)} `), undefined);
});

test('an empty or whitespace-only name asks for a name', () => {
  assert.equal(nameError(''), 'Enter a name for the set.');
  assert.equal(nameError('   '), 'Enter a name for the set.');
});
