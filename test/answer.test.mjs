import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalise, deriveSlug, SLUG_LENGTH } from '../src/shared/answer.mjs';

test('normalise ignores case, spacing, punctuation and accents', () => {
  const expected = 'lightthedoor';
  for (const input of ['light the door', 'Light, the Door!', '  LIGHT-THE-DOOR  ', 'líght thé döor']) {
    assert.equal(normalise(input), expected, input);
  }
});

test('normalise keeps digits', () => {
  assert.equal(normalise('Room 3301'), 'room3301');
});

test('deriveSlug is deterministic and the right length', async () => {
  const a = await deriveSlug('salt', 's0', 'quiet lantern hour');
  const b = await deriveSlug('salt', 's0', 'Quiet, lantern HOUR.');
  assert.equal(a, b);
  assert.equal(a.length, SLUG_LENGTH);
  assert.match(a, /^[0-9a-f]+$/);
});

test('deriveSlug differs by stage and by salt', async () => {
  const base = await deriveSlug('salt', 's0', 'same answer');
  assert.notEqual(base, await deriveSlug('salt', 's1', 'same answer'));
  assert.notEqual(base, await deriveSlug('other', 's0', 'same answer'));
});

test('deriveSlug matches a fixed test vector (guards against accidental changes)', async () => {
  // If this fails, every deployed stage URL would change. Only update deliberately.
  const { createHash } = await import('node:crypto');
  const expected = createHash('sha256').update('salt|s0|quietlanternhour').digest('hex').slice(0, 24);
  assert.equal(await deriveSlug('salt', 's0', 'quiet lantern hour'), expected);
});
