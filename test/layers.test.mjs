import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeLayers, decodeLayers, parseLayer } from '../src/puzzles/layers.mjs';

const message = 'The third thread is HOLLOW COPPER LATTICE.';

test('every layer round trips on its own', () => {
  for (const layer of ['base64', 'base32', 'hex', 'reverse', 'rot:7', 'xor:moth']) {
    assert.equal(decodeLayers(encodeLayers(message, [layer]), [layer]), message, layer);
  }
});

test('a chain of layers round trips', () => {
  const layers = ['xor:moth', 'base64', 'reverse', 'base32', 'rot:3', 'hex'];
  assert.equal(decodeLayers(encodeLayers(message, layers), layers), message);
});

test('known vectors match standard tools', () => {
  // Same results as CyberChef To Base64, To Base32, To Hex, ROT13 (amount 13) and XOR
  assert.equal(encodeLayers('hello', ['base64']), 'aGVsbG8=');
  assert.equal(encodeLayers('hello', ['base32']), 'NBSWY3DP');
  assert.equal(encodeLayers('foobar', ['base32']), 'MZXW6YTBOI======');
  assert.equal(encodeLayers('hello', ['hex']), '68656c6c6f');
  assert.equal(encodeLayers('Hello, World', ['rot:13']), 'Uryyb, Jbeyq');
  assert.equal(encodeLayers('abc', ['reverse']), 'cba');
  assert.equal(encodeLayers('AB', ['xor:a', 'hex']), '2023');
});

test('rot only shifts letters', () => {
  assert.equal(encodeLayers('a-z 0 Z!', ['rot:1']), 'b-a 0 A!');
});

test('xor with a multi-character key repeats the key', () => {
  // 0x00 XOR key gives the key bytes back
  assert.equal(decodeLayers(encodeLayers('\0\0\0\0\0', ['xor:ab', 'hex']), ['hex']), 'ababa');
});

test('rejects bad layer settings', () => {
  assert.throws(() => parseLayer('base58'), /Unknown layer/);
  assert.throws(() => parseLayer('rot:0'), /1 to 25/);
  assert.throws(() => parseLayer('rot:26'), /1 to 25/);
  assert.throws(() => parseLayer('rot:x'), /1 to 25/);
  assert.throws(() => parseLayer('xor:'), /needs a key/);
  assert.throws(() => parseLayer(7), /must be a string/);
});
