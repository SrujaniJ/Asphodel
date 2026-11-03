import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { makeCover, embed, extract } from '../src/puzzles/lsb.mjs';

const message = 'The second thread is SILVER MOTH PROTOCOL';

test('embed then extract returns the message', () => {
  assert.equal(extract(embed(makeCover(64, 64), message)), message);
});

test('survives a real PNG encode and decode', () => {
  const text = 'round trip through a file';
  const bytes = PNG.sync.write(embed(makeCover(64, 64), text));
  assert.equal(extract(PNG.sync.read(bytes)), text);
});

test('default settings change each colour value by at most 1', () => {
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

test('a higher bit plane in one channel round trips', () => {
  const options = { bit: 2, channels: 'b' };
  const bytes = PNG.sync.write(embed(makeCover(64, 64), message, options));
  assert.equal(extract(PNG.sync.read(bytes), options), message);
});

test('a higher bit plane only touches that bit of that channel', () => {
  const cover = makeCover(32, 32, 7);
  const original = Buffer.from(cover.data);
  embed(cover, 'hidden', { bit: 3, channels: 'g' });
  for (let i = 0; i < original.length; i++) {
    const diff = original[i] ^ cover.data[i];
    if (i % 4 === 1) assert.ok(diff === 0 || diff === 8, `green byte ${i} changed outside bit 3`);
    else assert.equal(diff, 0, `byte ${i} is not green but changed`);
  }
});

test('the message is not readable with default LSB settings', () => {
  const png = embed(makeCover(64, 64), message, { bit: 2, channels: 'b' });
  let found = '';
  try { found = extract(png); } catch { /* no end marker is also a pass */ }
  assert.ok(!found.includes('SILVER'));
});

test('channel order matters', () => {
  const png = embed(makeCover(64, 64), message, { channels: 'bgr' });
  assert.equal(extract(png, { channels: 'bgr' }), message);
  let found = '';
  try { found = extract(png, { channels: 'rgb' }); } catch { /* fine */ }
  assert.notEqual(found, message);
});

test('rejects bad plane and channel settings', () => {
  const png = makeCover(8, 8);
  assert.throws(() => embed(png, 'x', { bit: 8 }), /0 to 7/);
  assert.throws(() => embed(png, 'x', { bit: 1.5 }), /0 to 7/);
  assert.throws(() => embed(png, 'x', { channels: 'rr' }), /no repeats/);
  assert.throws(() => embed(png, 'x', { channels: 'a' }), /Channels/);
  assert.throws(() => embed(png, 'x', { channels: '' }), /Channels/);
});
