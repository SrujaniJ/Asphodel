# 03. Technical Architecture

## 1. Overview

```
 content/stages.json  (public: stage list, types, flavour text)
 content/secrets.json (private, gitignored: answers, plaintexts, keys)
          |
          v
 scripts/build.mjs  ---- uses ---->  src/puzzles/*   (generators)
          |                          src/shared/answer.mjs
          v
 dist/                                (static site, deploy this)
   index.html                         stage 0
   s/<hash1>/index.html               stage 1
   s/<hash2>/index.html               stage 2
   s/<hashN>/index.html               finale
   404.html
   assets/ (css, js, answer.mjs)
```

There is no server in production. The build runs on a developer machine (or later in CI with the secrets file stored as a CI secret) and the output folder is uploaded to a static host.

## 2. Core mechanism: answer-derived paths

The next stage's URL is computed from the answer:

```
slug = first 24 hex chars of SHA-256( "<siteSalt>|<stageId>|" + normalise(answer) )
next URL = /s/<slug>/
```

- `normalise` lowercases, converts accented letters to plain letters, removes everything except letters and digits. "Light, the Door!" and "light the door" give the same result.
- `stageId` is included so the same answer on two stages produces two different URLs.
- `siteSalt` is public (it ships in the page). It stops anyone reusing a precomputed table from another site. It is not meant to be secret.
- 24 hex chars is 96 bits, far too many to guess the URL directly.

The browser computes the slug with the Web Crypto API, then sends a `HEAD` request to the computed URL. If it returns 200, the browser navigates there. If 404, it shows the wrong-answer message.

**Why this design:** an answer-checking backend would cost money and need maintenance forever. Storing answer hashes in the page would let someone copy the hashes and guess offline at full speed. With derived paths, there is no list to copy. The only way to test a guess is to compute the slug and ask the host whether that page exists.

## 3. Shared code between build and browser

`src/shared/answer.mjs` contains `normalise()` and `deriveSlug()`. It uses `globalThis.crypto.subtle`, which exists in both modern browsers and Node.js 20+. The build script imports it to name the folders. The same file is copied into `dist/assets/` for the browser. One implementation means the build and the browser cannot disagree, and a unit test locks this in.

## 4. Puzzle generators

Each stage has a `type` in `stages.json`. The build looks up a generator for that type and passes it the stage's secret data. A generator returns HTML for the puzzle area plus any files to write (for example, an image).

| Type | Module | Input from secrets | Output |
| --- | --- | --- | --- |
| `vigenere` | `src/puzzles/vigenere.mjs` | plaintext, key | ciphertext text block |
| `lsb-image` | `src/puzzles/lsb.mjs` | hidden message, optional `bit` (0 to 7) and `channels` (such as `"b"`) | PNG with the message in the chosen bit plane of the chosen channels |
| `web-header` | `src/puzzles/webheader.mjs` | hidden message, `path`, `layers`, optional `header` and `comment` | HTML comment naming a hidden folder, a near-empty page in that folder, and a `_headers` rule that sends the layered message as a response header on it |
| `pgp-verify` | `src/puzzles/pgp.mjs` | hidden message, `fragments` (one real and some fake words each), `keys` from `npm run keygen`, optional `template` | `keys.asc` (real and decoy public keys, same name), one clear-signed message per word (genuine, signed by a decoy key, or tampered), and `payload.asc` encrypted with the real words as passphrase |
| `audio-spectrogram` | `src/puzzles/audio.mjs` (font in `font.mjs`) | `spectrogram` text, hidden message, optional `bit` (0 to 3) and `channel` | `voicemail.wav`: 16-bit stereo at 22,050 Hz with the text drawn between 2.2 and 7.8 kHz and the message in the chosen bit of one channel |
| `book-cipher` | `src/puzzles/bookcipher.mjs` | hidden message, `source` (book file path), optional `start` and `end` markers | `paragraph:word` pairs, one line per word. The book is read at build time and never published |
| `finale` | built in | none | completion page |

Adding a stage type means adding one generator module and one entry in the generator registry.

A generator returns `{ html, files, headers, clues }`. `files` names may include folders (such as `relay-7/index.html`), relative to the stage folder. `headers` is an optional list of `{ path, headers }` rules, also relative to the stage folder. The build turns them into site URLs and appends them to `dist/_headers` after the site-wide rules from `src/site/_headers`. Generators also receive `rootDir`, the project folder, so a stage can read a file named in the secrets (stage 5 reads its book). `clues` is an optional list of text the previous stage's secrets must contain (stage 3 lists its real key ID). The build warns if one is missing, since the stage could not be solved without it.

## 5. Data files

`content/stages.json` (committed):

```json
{
  "siteSalt": "...",
  "stages": [
    { "id": "s0", "type": "vigenere", "title": "...", "flavour": "..." }
  ]
}
```

`content/secrets.json` (never committed):

```json
{
  "s0": { "answer": "...", "plaintext": "...", "key": "..." }
}
```

The build validates that every stage except the finale has an answer and the fields its generator needs, and stops with a clear error otherwise.

## 6. Hosting

- Target: Cloudflare Pages or Netlify, both free and both able to deploy from a private repository. GitHub Pages only serves private repositories on paid plans (GitHub Pro, which the Student Developer Pack includes).
- The host must return a real 404 status for missing paths, since the wrong-answer check depends on it.
- The host must read the `_headers` file, since stage 2 hides its message in a response header. Cloudflare Pages and Netlify both do. GitHub Pages does not, so it cannot host this hunt.
- `scripts/serve.mjs` applies the same `_headers` rules locally (`scripts/headers.mjs` parses and matches them), and redirects folder URLs without a trailing slash to the version with one, as the hosts do.
- Live on Cloudflare Pages as project `asphodel` at https://asphodel.pages.dev. Deploy with `npx wrangler@4 pages deploy dist --project-name asphodel --branch main`.
- Own domain later, added to the same project.

## 7. Technology choices

| Choice | Reason |
| --- | --- |
| Plain HTML, CSS, JavaScript modules | No framework needed for a handful of pages. Nothing to upgrade later. |
| Node.js build script | Same language as the browser code, so the answer logic is shared |
| `pngjs` (build only) | Small, pure JavaScript PNG encoder and decoder for steganography |
| `openpgp` (build only, pinned to an exact version) | The standard JavaScript OpenPGP library, maintained by Proton. Signs and encrypts the stage 3 files so players can check them with GnuPG. Never shipped to the browser. |
| `node:test` | Built into Node, no test framework to install |
