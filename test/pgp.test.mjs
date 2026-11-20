import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readKey, readCleartextMessage, readMessage, verify, decrypt } from 'openpgp';
import { generate, passphraseOf } from '../src/puzzles/pgp.mjs';
import { makeKeys } from '../scripts/keygen.mjs';
import { escapeHtml } from '../scripts/build.mjs';

const stage = { id: 's3' };
let keys;
let base;

before(async () => {
  keys = await makeKeys({ name: 'test', decoys: 2 });
  base = {
    answer: 'brittle signal orchard',
    hidden: 'The fourth thread is BRITTLE SIGNAL ORCHARD.',
    fragments: [
      { real: 'ember', fake: ['cinder', 'ash'] },
      { real: 'tidewater', fake: ['saltmarsh'] },
    ],
    keys,
  };
});

const file = (out, name) => out.files.find((f) => f.name === name).data;

// keys.asc holds one armoured block per key, one after another, as gpg --import accepts.
// openpgp's readKeys only reads the first block, so split them here.
async function publishedKeys(out) {
  const blocks = file(out, 'keys.asc').split(/(?<=-----END PGP PUBLIC KEY BLOCK-----)\s*/).filter((b) => b.trim());
  return Promise.all(blocks.map((armoredKey) => readKey({ armoredKey })));
}

async function check(out, armored) {
  const message = await readCleartextMessage({ cleartextMessage: armored });
  const verificationKeys = await publishedKeys(out);
  const { signatures: [sig], data } = await verify({ message, verificationKeys, expectSigned: false });
  let valid = true;
  try { await sig.verified; } catch { valid = false; }
  return { data, valid, keyId: sig.keyID.toHex().toUpperCase() };
}

test('makes one message per fragment word, a key file and a payload', async () => {
  const out = await generate(stage, base, { escapeHtml });
  const names = out.files.map((f) => f.name);
  assert.deepEqual(names, ['keys.asc', 'm01.asc', 'm02.asc', 'm03.asc', 'm04.asc', 'm05.asc', 'payload.asc']);
  for (const name of names) assert.ok(out.html.includes(`href="${name}"`));
});

test('exactly one message per fragment is validly signed by the real key', async () => {
  const out = await generate(stage, base, { escapeHtml });
  const realId = out.clues[0];
  const results = [];
  for (const f of out.files.filter((x) => /^m\d+\.asc$/.test(x.name))) results.push(await check(out, f.data));

  const genuine = results.filter((r) => r.valid && r.keyId === realId).map((r) => r.data).sort();
  assert.deepEqual(genuine, ['Fragment 1 of 2: ember', 'Fragment 2 of 2: tidewater']);
  // Forgeries: two signed by decoy keys (valid, wrong key), one tampered (real key, invalid)
  assert.equal(results.filter((r) => r.valid && r.keyId !== realId).length, 2);
  const tampered = results.filter((r) => !r.valid);
  assert.equal(tampered.length, 1);
  assert.equal(tampered[0].keyId, realId);
});

test('the payload opens with the passphrase from the genuine fragments only', async () => {
  const out = await generate(stage, base, { escapeHtml });
  const message = await readMessage({ armoredMessage: file(out, 'payload.asc') });
  const { data } = await decrypt({ message, passwords: [passphraseOf(base.fragments)] });
  assert.equal(data, base.hidden);
  assert.equal(passphraseOf(base.fragments), 'ember tidewater');
  const again = await readMessage({ armoredMessage: file(out, 'payload.asc') });
  await assert.rejects(decrypt({ message: again, passwords: ['cinder tidewater'] }));
});

test('only public keys are published, all with the same name', async () => {
  const out = await generate(stage, base, { escapeHtml });
  const text = file(out, 'keys.asc');
  assert.doesNotMatch(text, /PRIVATE KEY/);
  const published = await publishedKeys(out);
  assert.equal(published.length, 3);
  assert.ok(published.every((k) => !k.isPrivate() && k.getUserIDs()[0] === 'test'));
  for (const f of out.files) assert.doesNotMatch(String(f.data), /PRIVATE KEY/, f.name);
});

test('the clue is the real key ID', async () => {
  const out = await generate(stage, base, { escapeHtml });
  const real = await readKey({ armoredKey: keys.real });
  assert.deepEqual(out.clues, [real.getKeyID().toHex().toUpperCase()]);
});

test('a custom template is used for the message text', async () => {
  const out = await generate(stage, { ...base, template: 'Part {n}/{total} is {word}' }, { escapeHtml });
  assert.match(file(out, 'm01.asc') + file(out, 'm02.asc') + file(out, 'm03.asc'), /Part \d\/2 is /);
});

test('message order is repeatable between builds', async () => {
  const data = async () => (await generate(stage, base, { escapeHtml })).files
    .filter((f) => /^m/.test(f.name)).map((f) => f.data.split('\n').find((l) => l.startsWith('Fragment')));
  assert.deepEqual(await data(), await data());
});

test('bad settings stop the build with the stage named', async () => {
  const bad = (change, pattern) => assert.rejects(generate(stage, { ...base, ...change }, { escapeHtml }), pattern);
  await bad({ hidden: '' }, /s3 \(pgp-verify\).*needs "hidden"/);
  await bad({ fragments: [{ real: 'one', fake: ['two'] }] }, /at least 2/);
  await bad({ fragments: [{ real: 'a', fake: [] }, { real: 'b', fake: ['c'] }] }, /fragments\[0\].*fake/);
  await bad({ fragments: [{ real: 'a', fake: ['a'] }, { real: 'b', fake: ['c'] }] }, /repeated/);
  await bad({ fragments: [{ real: 'a\nb', fake: ['x'] }, { real: 'b', fake: ['c'] }] }, /one-line "real"/);
  await bad({ template: 'no word here' }, /"\{word\}"/);
  await bad({ keys: undefined }, /keygen/);
  await bad({ keys: { real: 'not a key', decoys: [keys.real] } }, /keys.real is not a readable/);
  await bad({ keys: { real: keys.real, decoys: [keys.real] } }, /copy of another key/);
  await bad({ answer: 'ember tidewater' }, /gives away the answer/);
});

test('a decoy key with a different name is rejected', async () => {
  const other = await makeKeys({ name: 'someone else', decoys: 1 });
  await assert.rejects(
    generate(stage, { ...base, keys: { real: keys.real, decoys: other.decoys } }, { escapeHtml }),
    /different name/,
  );
});
