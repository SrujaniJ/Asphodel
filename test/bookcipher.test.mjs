import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bodyOf, paragraphs, candidates, encode, decode, letterAt, generate } from '../src/puzzles/bookcipher.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BOOK = 'content/sample-book.txt';
const book = await readFile(path.join(ROOT, BOOK), 'utf8');
const paras = paragraphs(bodyOf(book));

const stage = { id: 's5' };
const secret = { answer: 'gilded vesper margin', source: BOOK, hidden: 'The last thread is GILDED VESPER MARGIN.' };
const ctx = { escapeHtml: (s) => s, rootDir: ROOT };

test('counting starts after the start marker and stops before the end marker', () => {
  const lines = bodyOf('header\n*** START OF X ***\nkept\n*** END OF X ***\nfooter');
  assert.deepEqual(lines, ['kept']);
  assert.deepEqual(bodyOf('no markers\nat all'), ['no markers', 'at all']);
  assert.deepEqual(bodyOf('a\n[begin]\nb\n[stop]\nc', { start: '[begin]', end: '[stop]' }), ['b']);
});

test('paragraphs split on blank lines, words on spaces and line breaks', () => {
  const p = paragraphs(['CHAPTER I.', '', 'One two', 'three  four', '   ', '', 'Five']);
  assert.deepEqual(p, [['CHAPTER', 'I.'], ['One', 'two', 'three', 'four'], ['Five']]);
  // Windows line endings are handled
  assert.deepEqual(paragraphs(bodyOf('a b\r\n\r\nc')), [['a', 'b'], ['c']]);
});

test('only words that every counting method agrees on are candidates', () => {
  const c = candidates([['"Quiet,"', 'said', 'the', 'well-known', 'keeper', 'twice'], ['_Very_', 'good.']]);
  // Paragraph 1 stops at "well-known": some tools count it as two words
  assert.deepEqual(c.q, [[1, 1]]);
  assert.deepEqual(c.s, [[1, 2]]);
  assert.deepEqual(c.t, [[1, 3]]);
  assert.equal(c.w, undefined);
  assert.equal(c.k, undefined);
  // Gutenberg italics and trailing punctuation are fine
  assert.deepEqual(c.v, [[2, 1]]);
  assert.deepEqual(c.g, [[2, 2]]);
});

test('encode then decode returns the message letters, word by word', () => {
  const groups = encode('The last thread is gilded vesper margin', paras, 's5');
  assert.equal(groups.length, 7);
  assert.deepEqual(decode(groups, paras), ['the', 'last', 'thread', 'is', 'gilded', 'vesper', 'margin']);
});

test('no position is used twice, so repeated letters get different numbers', () => {
  const groups = encode('eee ttt aaa', paras, 's5');
  const all = groups.flat().map(([p, w]) => `${p}:${w}`);
  assert.equal(new Set(all).size, all.length);
});

test('every number points at a word starting with the right letter', () => {
  const groups = encode('every word counts', paras, 'x');
  const letters = groups.map((g) => g.map(([p, w]) => letterAt(paras, p, w)).join(''));
  assert.deepEqual(letters, ['every', 'word', 'counts']);
});

test('generator shows only numbers, one line per word, and is repeatable', async () => {
  const out = await generate(stage, secret, ctx);
  const grid = out.html.match(/<pre class="cipher">([\s\S]*)<\/pre>/)[1];
  assert.match(grid, /^(\d+:\d+( {2}\d+:\d+)*\n?)+$/);
  assert.equal(grid.split('\n').length, 7);
  assert.equal(out.files, undefined, 'the book itself is not published');
  assert.equal((await generate(stage, secret, ctx)).html, out.html);
});

test('bad settings stop the build with the stage named', async () => {
  const bad = (change, pattern) => assert.rejects(generate(stage, { ...secret, ...change }, ctx), pattern);
  await bad({ hidden: '' }, /s5 \(book-cipher\).*needs "hidden"/);
  await bad({ hidden: 'room 101' }, /cannot contain digits/);
  await bad({ source: undefined }, /needs "source"/);
  await bad({ source: 'content/no-such-book.txt' }, /cannot read the book/);
  await bad({ start: 'CHAPTER V.' }, /only \d+ paragraphs/);
  await bad({ hidden: 'jazz quiz' }, /no word starting with "j"/);
  await bad({ hidden: 'v'.repeat(50) }, /already used/);
});
