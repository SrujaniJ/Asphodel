# 0002. Build pipeline, answer-derived paths and first two stages

**Date:** 2026-11-02
**Files touched:** `package.json`, `README.md`, `content/stages.json`, `content/secrets.example.json`, `src/shared/answer.mjs`, `src/puzzles/vigenere.mjs`, `src/puzzles/lsb.mjs`, `src/site/*`, `scripts/build.mjs`, `scripts/serve.mjs`, `test/*`, `docs/05-test-plan.md`

## What changed

The project now builds a working, playable hunt with three pages:

1. **Stage 0 "Trail":** a Vigenere cipher. Decrypting it gives the answer.
2. **Stage 1 "Signal":** an image with a message hidden in its pixels (LSB steganography).
3. **Finale "Threshold":** a completion page.

The puzzle text is placeholder. It exists to prove the engine works.

## Why

This is the smallest version that exercises every hard part of the design: generating puzzles from secrets, hiding the next URL behind the answer, checking answers in the browser, and proving nothing leaks. Adding more stages later is mostly writing new generators.

## How it works

### 1. Two content files

- `content/stages.json` is public. It lists the stages in order with their type, title and flavour text.
- `content/secrets.json` is private and gitignored. It holds each stage's answer and the hidden content (plaintext, cipher key, hidden message).
- `content/secrets.example.json` is a committed sample with fake answers so the project builds out of the box. These answers are public, so real ones must be different.

### 2. Shared answer logic (`src/shared/answer.mjs`)

- `normalise(answer)` lowercases, strips accents, and removes everything except letters and digits.
- `deriveSlug(siteSalt, stageId, answer)` returns the first 24 hex characters of SHA-256 over `salt|stageId|normalised answer`.

The same file runs in Node during the build and in the browser during play, using the Web Crypto API that both provide. The build uses it to name each stage's folder. The browser uses it to compute where a typed answer leads. Because it is one file, the two can never disagree.

### 3. Puzzle generators (`src/puzzles/`)

Each generator takes a stage and its secrets and returns HTML plus any files.

- **`vigenere.mjs`:** shifts each letter by the matching key letter. Non-letters pass through without using a key letter, which is how CyberChef behaves, so players can solve it with standard tools.
- **`lsb.mjs`:** generates a grainy gradient image in code, so no outside image is needed. It then writes the message into the lowest bit of each red, green and blue value, ending with a zero byte. Each colour changes by at most 1 out of 255, which is invisible to the eye.

### 4. Build script (`scripts/build.mjs`)

1. Loads both content files and stops with a clear error if anything is missing (no answer, unknown type, finale not last, missing generator field).
2. Warns if an answer has fewer than 3 words, because short answers can be brute forced (threat T5).
3. Writes stage 0 to `dist/index.html`.
4. For each following stage, computes the folder name from the previous stage's answer and writes the page to `dist/s/<slug>/index.html`.
5. Copies CSS, the browser script, `answer.mjs`, `404.html`, `robots.txt` and the security headers file.

### 5. Browser script (`src/site/checker.mjs`)

When the player submits, it computes the slug and sends a `HEAD` request to `/s/<slug>/`. A `HEAD` request asks whether the page exists without downloading it. On 200 it navigates there. On 404 it shows "Nothing answers to that."

### 6. Hardening

- Every page has `noindex`, and `robots.txt` blocks `/s/`, so search engines do not list stage URLs.
- A Content Security Policy allows scripts, styles and images only from the site itself.
- No third-party scripts, fonts or images.

### 7. Local server (`scripts/serve.mjs`)

This is a small static server that behaves like the real host: it returns a true 404 for missing pages, supports `HEAD`, and never lists directories. The answer check depends on all three.

## How to check it

```bash
npm install
cp content/secrets.example.json content/secrets.json
npm test          # 27 tests
npm run build
npm run serve     # open http://localhost:8080
```

The tests cover playing the hunt start to finish, confirming wrong answers lead nowhere, confirming the ciphertext and image decode to the right content, scanning every built file for leaked answers, and confirming the secrets file is not tracked by git.

The hunt was also played in a real browser at phone width. A wrong answer showed the message, the correct answers navigated to the next stages, and the page did not scroll sideways.

**Not yet verified:** that `zsteg` finds the hidden message in the image. The format is designed to match what zsteg scans, but zsteg could not be installed in the build environment. This is now on the manual pre-launch checklist.

## How to explain it in an interview

"The site is fully static, so the player's browser has everything. To check answers without shipping them, each answer is hashed to produce the URL of the next stage. A wrong answer hashes to a page that doesn't exist. Puzzles are generated at build time from a private secrets file, so the source code can be public without spoiling anything, and a test scans the built site to prove no answer leaks into it."
