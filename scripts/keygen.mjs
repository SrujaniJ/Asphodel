// Creates the PGP keys for a signed-message stage and stores them in a secrets file.
//
// Usage:
//   node scripts/keygen.mjs [--secrets content/secrets.json] [--stage s3] [--name "unknown"] [--decoys 3] [--force]
//
// One "real" key (the attacker's) and several decoy keys are made. Every key gets the same name,
// so a player cannot tell them apart by name, only by fingerprint. Private keys are stored
// without a passphrase, because the build has to sign with them. They live only in the
// gitignored secrets file. The build only ever publishes the public halves.
//
// Keys are made once, not on every build, so the fingerprint stays the same. The previous
// stage's message has to give the player that fingerprint, so changing the keys means
// rewriting that clue. That is why the script refuses to replace existing keys without --force.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateKey, readKey } from 'openpgp';

export async function makeKeys({ name = 'unknown', decoys = 3 } = {}) {
  if (!Number.isInteger(decoys) || decoys < 1) throw new Error('Need at least one decoy key');
  const one = async () =>
    (await generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ name }], format: 'armored' })).privateKey;
  const real = await one();
  const decoyKeys = [];
  for (let i = 0; i < decoys; i++) decoyKeys.push(await one());
  return { real, decoys: decoyKeys };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (flag, fallback) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const file = path.resolve(opt('--secrets', 'content/secrets.json'));
  const stage = opt('--stage', 's3');
  try {
    const secrets = JSON.parse(await readFile(file, 'utf8'));
    secrets[stage] ??= {};
    if (secrets[stage].keys && !args.includes('--force')) {
      throw new Error(`${stage} already has keys in ${file}. New keys change the fingerprint the previous stage gives the player. Use --force if you mean it.`);
    }
    secrets[stage].keys = await makeKeys({ name: opt('--name', 'unknown'), decoys: Number(opt('--decoys', 3)) });
    await writeFile(file, JSON.stringify(secrets, null, 2) + '\n');
    const pub = await readKey({ armoredKey: secrets[stage].keys.real });
    console.log(`Wrote 1 real and ${secrets[stage].keys.decoys.length} decoy keys to ${stage} in ${file}`);
    console.log(`Real key fingerprint: ${pub.getFingerprint().toUpperCase()}`);
    console.log(`Put the fingerprint, or at least its last 16 characters, in the previous stage's message.`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
