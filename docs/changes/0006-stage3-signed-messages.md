# 0006. Stage 3: signed messages, forgeries and an encrypted payload

**Date:** 2026-11-20
**Files touched:** `src/puzzles/pgp.mjs` (new), `scripts/keygen.mjs` (new), `scripts/build.mjs`, `scripts/serve.mjs`, `package.json`, `package-lock.json`, `content/stages.json`, `content/secrets.example.json`, `test/pgp.test.mjs` (new), `test/build.test.mjs`, `docs/02-experience-design.md`, `docs/03-architecture.md`, `docs/05-test-plan.md`, `docs/07-decisions.md`, `CLAUDE.md`

## What changed

There is a new stage type, `pgp-verify`, and the hunt now has a stage 3 that uses it.

The stage 3 page links to three kinds of file:

- `keys.asc`: several public keys. They all carry the attacker's name, so they look the same until you compare fingerprints.
- `m01.asc`, `m02.asc` and so on: short clear-signed messages such as "Fragment 2 of 4: tidewater". Each fragment number appears several times with different words.
- `payload.asc`: a message encrypted with a passphrase.

The stage 2 message (inside its header) tells the player the real key's ID. The player imports the keys, verifies each message, and keeps only those with a good signature from that key. Those words, in fragment order, are the passphrase. Decrypting the payload gives the stage 3 answer and the clue for stage 4.

Forgeries come in two kinds, alternating:

- **Decoy key.** Signed by a different key with the same name. GnuPG says "Good signature", so the player has to check which key made it.
- **Tampered.** Signed by the real key, then the text was changed. GnuPG says "BAD signature".

A new script, `npm run keygen`, makes the keys and stores them in the secrets file.

## Why

The narrative for stage 3 is "verify who really sent something". The two forgery kinds match the two checks a real person has to make: is the signature valid, and does it come from the key you expected?

The passphrase is split up for a practical reason. If there were five whole messages and only the genuine one held the passphrase, a player could ignore the signatures and try all five passphrases in a minute. With four fragments and three candidates each, there are 81 combinations, so verifying is quicker than guessing. The real secrets file should use more fragments or fakes than the sample to push that number higher.

Keys are made once and kept in the secrets file instead of being made on every build. The stage 2 message has to name the real key, so the key must not change between builds. `keygen` refuses to replace existing keys unless given `--force`.

The library is `openpgp`, the standard JavaScript OpenPGP library (maintained by Proton). It runs only during the build and is never sent to the browser, so the site stays static and script-free apart from our own checker. It is pinned to the exact version 6.3.2, because 6.3.3 came out the day this was written.

Alternatives considered:

- **Calling the `gpg` program from the build.** It would tie the build to a GnuPG install and its settings on each machine. A library gives the same result everywhere.
- **Encrypting the payload to a key whose private half the player gets.** That adds a second technique, and a private key is too long to fit in the stage 2 header.

## How it works

- `scripts/keygen.mjs`: `makeKeys({ name, decoys })` makes one real key and several decoys (Curve25519, the same type `gpg --quick-gen-key` makes by default), all with the same name. The command line version writes them into the secrets file and prints the real fingerprint, so it can go in the stage 2 message.
- `src/puzzles/pgp.mjs`, `generate`:
  1. Checks the settings: at least 2 fragments, each with a real word and at least one fake, no repeats, keys readable and all with the same name.
  2. Signs one genuine message per fragment with the real key.
  3. For each fake word, either signs it with a decoy key or signs the genuine text with the real key and then swaps the word (`tamper`).
  4. Shuffles the messages with a seeded shuffle, so the order is the same on every build but the genuine ones are not always first.
  5. Encrypts `hidden` with the passphrase (`passphraseOf`: the real words joined by spaces).
  6. Publishes only the public halves of the keys (`toPublic()`).
  7. Returns `clues`: the real key ID.
- `scripts/build.mjs`: generators can now return `clues`. The build checks that the previous stage's secrets mention each one (ignoring spaces and colons) and warns if not. This catches the case where keys were regenerated but the stage 2 message still names the old key.
- `scripts/serve.mjs`: serves `.asc` files as text.

## How to check it

```bash
npm test
```

New tests check that exactly one message per fragment is validly signed by the real key, that both forgery kinds behave as expected, that the payload opens with the real words and not with a fake one, that no private key appears anywhere in the build, that a missing key clue causes a warning, and that bad settings stop the build.

I also played the stage with real GnuPG 2.4 in a throwaway keyring: imported `keys.asc` (4 keys), ran `gpg --verify` on all 12 messages, kept the 4 good signatures from the key named in the stage 2 message, and decrypted `payload.asc` with those words. It gave back the stage 3 message. A wrong passphrase failed.

## How to explain it in an interview

Stage 3 teaches that a good signature is not enough: you also have to check who signed. Players get several keys with the same name and a pile of signed fragments, some signed by impostor keys and some tampered with after signing. Only the fragments from the key named in the previous stage form the passphrase for the final message. I split the passphrase into fragments so that guessing is slower than verifying, and the build warns if the previous stage stops naming the right key.
