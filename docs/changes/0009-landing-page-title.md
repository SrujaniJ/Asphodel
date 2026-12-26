# 0009. Landing page is titled Asphodel

**Date:** 2026-12-25
**Files touched:** `content/stages.json`, `content/secrets.example.json`, `CLAUDE.md`

## What changed

The first page of the hunt is now titled **Asphodel** instead of **Trail**, the placeholder name from before the hunt had one. The sample Vigenere key for stage 0 changed from `trail` to `asphodel` to match.

## Why

The landing page is the first thing a visitor to the live preview sees, and it still showed the old name.

The title could not change on its own. The stage 0 clue says "the key is the name of where you stand", so the page title is the key. Changing one without the other would break the puzzle.

## How it works

- `stages.json`: the `s0` title is now `Asphodel`. It sets both the heading and the browser tab title.
- `secrets.example.json`: the `s0` key is now `asphodel`. The build encrypts the same plaintext with the new key, so the ciphertext on the page changes.
- The stage 0 answer did not change, and stage URLs depend only on the salt, the stage ID and the answer. So every stage URL stays the same. The salt `cipher-trail-v1` is left alone on purpose, because changing it would change every URL.

## How to check it

```bash
npm test
npm run build -- --secrets content/secrets.example.json
```

Open the landing page: the title reads Asphodel. Decrypting the ciphertext with the key `asphodel` gives the stage 0 message, and the stage paths in the build output are the same as before.

## How to explain it in an interview

The stage 0 key is hidden in the page title, so renaming the page meant changing the key too. Because stage URLs come from the answers, not the keys, the change only touched one ciphertext and left every link in the hunt as it was.
