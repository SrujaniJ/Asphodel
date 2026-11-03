import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encrypt, decrypt } from '../src/puzzles/vigenere.mjs';

test('matches the classic textbook example', () => {
  assert.equal(encrypt('ATTACKATDAWN', 'LEMON'), 'LXFOPVEFRNHR');
});

test('decrypt reverses encrypt', () => {
  const text = 'You found the first thread. Carry this forward!';
  assert.equal(decrypt(encrypt(text, 'trail'), 'trail'), text);
});

test('non-letters pass through and do not consume key letters', () => {
  assert.equal(encrypt('A A', 'BC'), 'B C');
});

test('preserves case', () => {
  assert.equal(encrypt('Ab', 'b'), 'Bc');
});

test('rejects a key with no letters', () => {
  assert.throws(() => encrypt('hello', '123'));
});
