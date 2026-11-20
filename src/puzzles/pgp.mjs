// Signed-message stage generator ("pgp-verify").
//
// The story: several messages arrive claiming to be from the attacker, and most are forged.
// The player gets a file of public keys that all carry the attacker's name, a set of signed
// messages, and one encrypted payload.
//
// The payload's passphrase is split into fragments. Each fragment has one genuine message,
// signed by the real key, and one or more forgeries saying something else for the same
// fragment. Forgeries come in two kinds, alternating:
//
//   decoy key   signed by a different key with the same name. gpg says "Good signature",
//               so the player must compare the fingerprint with the one the previous stage gave.
//   tampered    signed by the real key, then the text was changed. gpg says "BAD signature".
//
// Only the fragments that verify against the real key form the passphrase. Splitting it up
// matters: with one message per candidate passphrase, a player could skip verifying and just
// try every passphrase. With fragments, the number of combinations multiplies (3 choices for
// each of 4 fragments is 81 passphrases), so verifying is the quicker route.
//
// Tools: GnuPG (`gpg --import keys.asc`, `gpg --verify m01.asc`, `gpg -d payload.asc`) or any
// OpenPGP program. Keys come from scripts/keygen.mjs and live in the secrets file.

import { readPrivateKey, createCleartextMessage, createMessage, sign, encrypt } from 'openpgp';
import { normalise } from '../shared/answer.mjs';

const DEFAULT_TEMPLATE = 'Fragment {n} of {total}: {word}';

async function readKeys(keys) {
  if (!keys || typeof keys.real !== 'string' || !Array.isArray(keys.decoys) || keys.decoys.length < 1) {
    throw new Error('needs "keys" with "real" and at least one "decoys" entry. Run: node scripts/keygen.mjs');
  }
  const read = async (armoredKey, label) => {
    try {
      return await readPrivateKey({ armoredKey });
    } catch (err) {
      throw new Error(`${label} is not a readable private key (${err.message})`);
    }
  };
  const real = await read(keys.real, 'keys.real');
  const decoys = [];
  for (const [i, k] of keys.decoys.entries()) decoys.push(await read(k, `keys.decoys[${i}]`));

  const name = real.getUserIDs()[0];
  const prints = new Set([real.getFingerprint()]);
  for (const [i, d] of decoys.entries()) {
    if (prints.has(d.getFingerprint())) throw new Error(`keys.decoys[${i}] is a copy of another key`);
    prints.add(d.getFingerprint());
    // Different names would let the player spot the real key without checking fingerprints
    if (d.getUserIDs()[0] !== name) throw new Error(`keys.decoys[${i}] has a different name from the real key`);
  }
  return { real, decoys };
}

function checkFragments(fragments) {
  if (!Array.isArray(fragments) || fragments.length < 2) {
    throw new Error('needs "fragments": at least 2 entries like { "real": "ash", "fake": ["oak"] }');
  }
  fragments.forEach((f, i) => {
    const ok = (w) => typeof w === 'string' && w.trim() && !/[\r\n]/.test(w);
    if (!f || !ok(f.real)) throw new Error(`fragments[${i}] needs a one-line "real" word`);
    if (!Array.isArray(f.fake) || f.fake.length < 1 || !f.fake.every(ok)) {
      throw new Error(`fragments[${i}] needs at least one one-line "fake" word`);
    }
    if (f.fake.includes(f.real) || new Set(f.fake).size !== f.fake.length) {
      throw new Error(`fragments[${i}] has a repeated word`);
    }
  });
}

/** Seeded shuffle so the build is repeatable but the genuine messages are not always first. */
function shuffle(items, seedText) {
  let s = 2166136261;
  for (const ch of seedText) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0; // FNV-1a
  const rand = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

async function clearsign(text, key) {
  return sign({ message: await createCleartextMessage({ text }), signingKeys: key });
}

/** Swap one line of a clear-signed message's text, leaving the signature as it was. */
function tamper(signed, from, to) {
  const start = signed.indexOf('\n\n') + 2; // text starts after the armour headers
  const end = signed.indexOf('-----BEGIN PGP SIGNATURE-----');
  const body = signed.slice(start, end);
  if (!body.includes(from)) throw new Error('could not find the text to tamper with');
  return signed.slice(0, start) + body.replace(from, to) + signed.slice(end);
}

/** The passphrase the player rebuilds: the real words, in order, with single spaces. */
export const passphraseOf = (fragments) => fragments.map((f) => f.real.trim()).join(' ');

/** Build-time generator: returns the puzzle HTML plus key, message and payload files. */
export async function generate(stage, secret, { escapeHtml }) {
  const fail = (msg) => { throw new Error(`Stage ${stage.id} (pgp-verify): ${msg}`); };
  const { hidden, fragments, template = DEFAULT_TEMPLATE } = secret;
  if (!hidden) fail('needs "hidden" (the message inside the encrypted payload)');
  try { checkFragments(fragments); } catch (err) { fail(err.message); }
  if (typeof template !== 'string' || !template.includes('{word}') || /[\r\n]/.test(template)) {
    fail('"template" must be one line and contain "{word}"');
  }
  let keys;
  try { keys = await readKeys(secret.keys); } catch (err) { fail(err.message); }

  const passphrase = passphraseOf(fragments);
  const answer = normalise(secret.answer ?? '');
  if (answer && normalise(passphrase).includes(answer)) fail('the passphrase gives away the answer. Pick other fragment words.');

  const total = fragments.length;
  const textFor = (n, word) =>
    template.replaceAll('{n}', String(n)).replaceAll('{total}', String(total)).replaceAll('{word}', word.trim());

  const messages = [];
  let forgery = 0;
  for (const [i, f] of fragments.entries()) {
    const n = i + 1;
    messages.push(await clearsign(textFor(n, f.real), keys.real));
    for (const fake of f.fake) {
      if (forgery % 2 === 0) {
        const decoy = keys.decoys[(forgery / 2) % keys.decoys.length];
        messages.push(await clearsign(textFor(n, fake), decoy));
      } else {
        const genuine = await clearsign(textFor(n, f.real), keys.real);
        messages.push(tamper(genuine, textFor(n, f.real), textFor(n, fake)));
      }
      forgery += 1;
    }
  }

  const seed = `${stage.id}|${passphrase}`;
  const ordered = shuffle(messages, seed);
  const publicKeys = shuffle([keys.real, ...keys.decoys], seed + '|keys').map((k) => k.toPublic().armor());
  const payload = await encrypt({ message: await createMessage({ text: hidden }), passwords: [passphrase], format: 'armored' });

  const files = [
    { name: 'keys.asc', data: publicKeys.join('\n') },
    ...ordered.map((m, i) => ({ name: `m${String(i + 1).padStart(2, '0')}.asc`, data: m })),
    { name: 'payload.asc', data: payload },
  ];
  const links = files.map((f) => `<li><a href="${escapeHtml(f.name)}">${escapeHtml(f.name)}</a></li>`).join('\n        ');
  return {
    html: `<ul class="files">\n        ${links}\n      </ul>`,
    files,
    // The previous stage must tell the player which key is real
    clues: [keys.real.getKeyID().toHex().toUpperCase()],
  };
}
