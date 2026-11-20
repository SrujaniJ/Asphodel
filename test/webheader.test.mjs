import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../src/puzzles/webheader.mjs';
import { decodeLayers } from '../src/puzzles/layers.mjs';
import { parseHeaders, headersFor, formatRules } from '../scripts/headers.mjs';

const stage = { id: 's2' };
const secret = {
  answer: 'hollow copper lattice',
  path: 'relay-7',
  layers: ['xor:moth', 'base64', 'reverse', 'hex'],
  hidden: 'The third thread is HOLLOW COPPER LATTICE.',
};

test('generator puts the path in a comment, writes the hidden page and a header rule', () => {
  const out = generate(stage, secret);
  assert.equal(out.html, '<!-- relay-7/ -->');
  assert.deepEqual(out.files.map((f) => f.name), ['relay-7/index.html']);
  assert.equal(out.headers.length, 1);
  assert.equal(out.headers[0].path, 'relay-7/*');
  const value = out.headers[0].headers['X-Trace'];
  assert.equal(decodeLayers(value, secret.layers), secret.hidden);
});

test('header name and comment text can be changed', () => {
  const out = generate(stage, { ...secret, header: 'X-Origin', comment: 'old route: /{path}/' });
  assert.equal(out.html, '<!-- old route: /relay-7/ -->');
  assert.ok('X-Origin' in out.headers[0].headers);
});

test('bad settings stop the build with the stage named', () => {
  const bad = (change, pattern) => assert.throws(() => generate(stage, { ...secret, ...change }), pattern);
  bad({ hidden: '' }, /s2 \(web-header\).*needs "hidden"/);
  bad({ path: 'Has Spaces' }, /needs "path"/);
  bad({ path: 'a--b' }, /needs "path"/);
  bad({ path: undefined }, /needs "path"/);
  bad({ layers: [] }, /needs "layers"/);
  bad({ layers: ['base99'] }, /Unknown layer/);
  bad({ header: 'Content-Security-Policy' }, /custom header name/);
  bad({ header: 'X Trace' }, /custom header name/);
  bad({ comment: 'no placeholder' }, /must contain "\{path\}"/);
  bad({ comment: '{path} --> <script>' }, /must not contain/);
});

test('a last layer that gives binary is rejected', () => {
  assert.throws(() => generate(stage, { ...secret, layers: ['base64', 'xor:moth'] }), /printable/);
});

test('layers that leave the answer readable are rejected', () => {
  assert.throws(() => generate(stage, { ...secret, layers: ['reverse', 'reverse'] }), /still readable/);
});

test('a value too long for the host is rejected', () => {
  assert.throws(() => generate(stage, { ...secret, hidden: 'x'.repeat(1000), layers: ['hex'] }), /limit/);
});

test('_headers parsing, matching and joining', () => {
  const text = [
    '# comment',
    '/*',
    '  X-Robots-Tag: noindex',
    '',
    '/s/abc/relay/*',
    '  X-Trace: 6869',
  ].join('\n');
  const rules = parseHeaders(text);
  assert.equal(rules.length, 2);
  assert.deepEqual(headersFor(rules, '/'), { 'X-Robots-Tag': 'noindex' });
  assert.deepEqual(headersFor(rules, '/s/abc/relay/'), { 'X-Robots-Tag': 'noindex', 'X-Trace': '6869' });
  assert.deepEqual(headersFor(rules, '/s/abc/relay/index.html'), { 'X-Robots-Tag': 'noindex', 'X-Trace': '6869' });
  assert.equal(headersFor(rules, '/s/abc/relay')['X-Trace'], undefined, 'no slash, no match (host redirects first)');
  assert.equal(headersFor(rules, '/s/abc/')['X-Trace'], undefined);
  // Two rules setting the same header are joined, as Cloudflare Pages does
  assert.equal(headersFor(parseHeaders('/*\n  A: 1\n/x\n  a: 2'), '/x').A, '1, 2');
});

test('formatRules writes text that parseHeaders reads back', () => {
  const rules = [{ pattern: '/s/abc/relay/*', headers: { 'X-Trace': 'value' } }];
  const parsed = parseHeaders(formatRules(rules));
  assert.deepEqual(parsed, [{ pattern: '/s/abc/relay/*', headers: [['X-Trace', 'value']] }]);
});

test('a header line without a pattern above it is an error', () => {
  assert.throws(() => parseHeaders('  X-Trace: 1'), /Bad line/);
});
