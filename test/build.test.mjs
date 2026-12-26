import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { build, validate } from '../scripts/build.mjs';
import { deriveSlug, normalise } from '../src/shared/answer.mjs';
import { decrypt } from '../src/puzzles/vigenere.mjs';
import { extract } from '../src/puzzles/lsb.mjs';
import { decodeLayers } from '../src/puzzles/layers.mjs';
import { parseHeaders, headersFor } from '../scripts/headers.mjs';
import { createServer } from '../scripts/serve.mjs';
import { readMessage, decrypt as pgpDecrypt } from 'openpgp';
import { passphraseOf } from '../src/puzzles/pgp.mjs';
import { readWav, extract as audioExtract } from '../src/puzzles/audio.mjs';
import { bodyOf, paragraphs, decode } from '../src/puzzles/bookcipher.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.test-dist');
const SECRETS = path.join(ROOT, 'content/secrets.example.json');
const config = JSON.parse(await readFile(path.join(ROOT, 'content/stages.json'), 'utf8'));
const secrets = JSON.parse(await readFile(SECRETS, 'utf8'));

before(async () => {
  await build({ secretsPath: SECRETS, outDir: OUT });
});

async function allFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath ?? e.path, e.name));
}

test('the hunt can be walked from stage 0 to the finale using the answers', async () => {
  let dir = OUT;
  const puzzleStages = config.stages.slice(0, -1);
  for (const stage of puzzleStages) {
    assert.ok(existsSync(path.join(dir, 'index.html')), `page for ${stage.id} exists`);
    const slug = await deriveSlug(config.siteSalt, stage.id, secrets[stage.id].answer);
    dir = path.join(OUT, 's', slug);
  }
  const finale = await readFile(path.join(dir, 'index.html'), 'utf8');
  assert.match(finale, /Threshold/);
  assert.doesNotMatch(finale, /answer-form/, 'finale has no answer form');
});

test('a wrong answer leads to no page', async () => {
  const slug = await deriveSlug(config.siteSalt, 's0', 'definitely not right');
  assert.equal(existsSync(path.join(OUT, 's', slug)), false);
});

test('stage 0 ciphertext decrypts to the intended plaintext', async () => {
  const html = await readFile(path.join(OUT, 'index.html'), 'utf8');
  const cipher = html.match(/<pre class="cipher">([\s\S]*?)<\/pre>/)[1];
  assert.equal(decrypt(cipher, secrets.s0.key), secrets.s0.plaintext);
});

test('stage 1 image hides the intended message', async () => {
  const slug = await deriveSlug(config.siteSalt, 's0', secrets.s0.answer);
  const png = PNG.sync.read(await readFile(path.join(OUT, 's', slug, 'signal.png')));
  assert.equal(extract(png, { bit: secrets.s1.bit, channels: secrets.s1.channels }), secrets.s1.hidden);
});

async function stageDir(stageId) {
  const index = config.stages.findIndex((s) => s.id === stageId);
  if (index === 0) return OUT;
  const prev = config.stages[index - 1].id;
  return path.join(OUT, 's', await deriveSlug(config.siteSalt, prev, secrets[prev].answer));
}

test('stage 2 page source points to the hidden path, and the path exists', async () => {
  const dir = await stageDir('s2');
  const html = await readFile(path.join(dir, 'index.html'), 'utf8');
  assert.ok(html.includes(`<!-- ${secrets.s2.path}/ -->`));
  assert.ok(existsSync(path.join(dir, secrets.s2.path, 'index.html')));
});

test('stage 2 header in _headers decodes to the intended message', async () => {
  const slug = path.basename(await stageDir('s2'));
  const rules = parseHeaders(await readFile(path.join(OUT, '_headers'), 'utf8'));
  const headers = headersFor(rules, `/s/${slug}/${secrets.s2.path}/`);
  assert.equal(decodeLayers(headers[secrets.s2.header], secrets.s2.layers), secrets.s2.hidden);
  // Site-wide headers still apply to the hidden page
  assert.match(headers['Content-Security-Policy'], /default-src 'self'/);
  // The header is only on the hidden path, not the stage page
  assert.equal(headersFor(rules, `/s/${slug}/`)[secrets.s2.header], undefined);
});

test('local server sends the stage 2 header and redirects folders to a trailing slash', async (t) => {
  const server = createServer(OUT);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const hidden = `/s/${path.basename(await stageDir('s2'))}/${secrets.s2.path}/`;

  const res = await fetch(base + hidden, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(decodeLayers(res.headers.get(secrets.s2.header), secrets.s2.layers), secrets.s2.hidden);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');

  const noSlash = await fetch(base + hidden.slice(0, -1), { method: 'HEAD', redirect: 'manual' });
  assert.equal(noSlash.status, 308);
  assert.equal(noSlash.headers.get('location'), hidden);

  assert.equal((await fetch(base + '/s/not-a-stage/', { method: 'HEAD' })).status, 404);
  assert.equal((await fetch(base + '/_headers')).status, 404);
});

test('stage 3 payload opens with the passphrase from the genuine fragments', async () => {
  const dir = await stageDir('s3');
  const message = await readMessage({ armoredMessage: await readFile(path.join(dir, 'payload.asc'), 'utf8') });
  const { data } = await pgpDecrypt({ message, passwords: [passphraseOf(secrets.s3.fragments)] });
  assert.equal(data, secrets.s3.hidden);
});

test('stage 4 voicemail hides the stage 4 message in the chosen bit and channel', async () => {
  const dir = await stageDir('s4');
  const { pcm } = readWav(await readFile(path.join(dir, 'voicemail.wav')));
  assert.equal(audioExtract(pcm, { bit: secrets.s4.bit, channel: secrets.s4.channel }), secrets.s4.hidden);
});

test('stage 5 numbers decode to the stage 5 message in the source book', async () => {
  const html = await readFile(path.join(await stageDir('s5'), 'index.html'), 'utf8');
  const grid = html.match(/<pre class="cipher">([\s\S]*?)<\/pre>/)[1];
  const groups = grid.split('\n').map((line) => line.trim().split(/\s+/).map((pair) => pair.split(':').map(Number)));
  const paras = paragraphs(bodyOf(await readFile(path.join(ROOT, secrets.s5.source), 'utf8')));
  const expected = secrets.s5.hidden.toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z]/g, ''));
  assert.deepEqual(decode(groups, paras), expected);
});

test('the stage 5 book and its file name are not published', async () => {
  const book = await readFile(path.join(ROOT, secrets.s5.source), 'utf8');
  const lines = bodyOf(book).filter((l) => l.trim().length > 30);
  for (const file of await allFiles(OUT)) {
    if (/\.(png|wav)$/.test(file)) continue;
    const text = await readFile(file, 'utf8');
    assert.ok(!text.includes(path.basename(secrets.s5.source)), `book file name in ${path.relative(OUT, file)}`);
    for (const line of lines) assert.ok(!text.includes(line.trim()), `book text in ${path.relative(OUT, file)}`);
  }
});

test('no private key is published', async () => {
  for (const file of await allFiles(OUT)) {
    if (/\.(png|wav)$/.test(file)) continue;
    assert.doesNotMatch(await readFile(file, 'utf8'), /PRIVATE KEY/, path.relative(OUT, file));
  }
});

test('the build warns when stage 2 does not name the stage 3 key', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ct-'));
  const broken = structuredClone(secrets);
  broken.s2.hidden = 'The third thread is HOLLOW COPPER LATTICE. No key is named here.';
  const file = path.join(tmp, 'secrets.json');
  await writeFile(file, JSON.stringify(broken));
  const { warnings } = await build({ secretsPath: file, outDir: path.join(tmp, 'out') });
  assert.ok(warnings.some((w) => w.includes('s3 needs a clue in s2')), warnings.join(' | '));
});

test('the sample build has no warnings', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ct-'));
  const { warnings } = await build({ secretsPath: SECRETS, outDir: path.join(tmp, 'out') });
  assert.deepEqual(warnings, []);
});

test('a bad bit plane setting stops the build with the stage named', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ct-'));
  const broken = structuredClone(secrets);
  broken.s1.bit = 9;
  const file = path.join(tmp, 'secrets.json');
  await writeFile(file, JSON.stringify(broken));
  await assert.rejects(build({ secretsPath: file, outDir: path.join(tmp, 'out') }), /s1 \(lsb-image\).*0 to 7/);
});

test('no answer or plaintext appears anywhere in the built site', async () => {
  const forbidden = [];
  for (const [id, s] of Object.entries(secrets)) {
    if (id.startsWith('_')) continue;
    forbidden.push(s.answer.toLowerCase(), normalise(s.answer));
    if (s.plaintext) forbidden.push(s.plaintext.toLowerCase());
    if (s.hidden) forbidden.push(s.hidden.toLowerCase());
  }
  for (const file of await allFiles(OUT)) {
    if (/\.(png|wav)$/.test(file)) continue; // checked by the stego tests; bits are not plain text
    const text = (await readFile(file, 'utf8')).toLowerCase();
    for (const secret of forbidden) {
      assert.ok(!text.includes(secret), `"${secret}" leaked into ${path.relative(OUT, file)}`);
    }
  }
});

test('the notice shows on the landing page only, escaped', async () => {
  const landing = await readFile(path.join(OUT, 'index.html'), 'utf8');
  assert.ok(landing.includes(`<p class="notice">${config.notice}</p>`));
  const next = await readFile(path.join(await stageDir('s1'), 'index.html'), 'utf8');
  assert.doesNotMatch(next, /class="notice"/);
  assert.doesNotMatch(next, /\{\{NOTICE\}\}/);

  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ct-'));
  const stagesPath = path.join(tmp, 'stages.json');
  await writeFile(stagesPath, JSON.stringify({ ...config, notice: '<b>hi</b>' }));
  await build({ stagesPath, secretsPath: SECRETS, outDir: path.join(tmp, 'out') });
  assert.match(await readFile(path.join(tmp, 'out', 'index.html'), 'utf8'), /&lt;b&gt;hi&lt;\/b&gt;/);
});

test('robots.txt blocks stage paths and pages are marked noindex', async () => {
  assert.match(await readFile(path.join(OUT, 'robots.txt'), 'utf8'), /Disallow: \/s\//);
  assert.match(await readFile(path.join(OUT, 'index.html'), 'utf8'), /noindex/);
});

test('validation catches a missing answer', () => {
  const broken = structuredClone(secrets);
  delete broken.s1.answer;
  assert.throws(() => validate(config, broken), /no "answer" for stage s1/);
});

test('validation catches an unknown stage type', () => {
  const broken = structuredClone(config);
  broken.stages[0].type = 'not-a-type';
  assert.throws(() => validate(broken, secrets), /unknown type/);
});

test('validation warns about short answers', () => {
  const weak = structuredClone(secrets);
  weak.s0.answer = 'lantern';
  const warnings = validate(config, weak);
  assert.ok(warnings.some((w) => w.includes('s0')));
});

test('build stops if the secrets file is missing', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ct-'));
  await assert.rejects(build({ secretsPath: path.join(tmp, 'nope.json'), outDir: path.join(tmp, 'out') }), /Secrets file not found/);
});

test('generator errors name the missing field', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ct-'));
  const broken = structuredClone(secrets);
  delete broken.s1.hidden;
  const file = path.join(tmp, 'secrets.json');
  await writeFile(file, JSON.stringify(broken));
  await assert.rejects(build({ secretsPath: file, outDir: path.join(tmp, 'out') }), /needs "hidden"/);
});

test('no secrets.json is tracked by git', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
  assert.equal(tracked.filter((f) => path.basename(f) === 'secrets.json').length, 0);
});
