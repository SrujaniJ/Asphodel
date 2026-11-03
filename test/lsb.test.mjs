import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { makeCover, embed, extract } from '../src/puzzles/lsb.mjs';

test('embed then extract returns the message', () => {
  const message = 'The second thread is SILVER MOTH PROTOCOL';
  assert.equal(extract(embed(makeCover(64, 64), message)), message);
});

test('survives a real PNG encode and decode', () => {
  const message = 'round trip through a file';
  const bytes = PNG.sync.write(embed(makeCover(64, 64), message));
  assert.equal(extract(PNG.sync.read(bytes)), message);
});

test('changes each colour value by at most 1', () => {
  const cover = makeCover(32, 32, 7);
  const original = Buffer.from(cover.data);
  embed(cover, 'hidden');
  for (let i = 0; i < original.length; i++) {
    assert.ok(Math.abs(original[i] - cover.data[i]) <= 1);
  }
});

test('cover generation is reproducible', () => {
  assert.deepEqual(makeCover(16, 16, 5).data, makeCover(16, 16, 5).data);
});

test('throws if the message does not fit', () => {
  assert.throws(() => embed(makeCover(2, 2), 'far too long for four pixels'), /only holds/);
});
