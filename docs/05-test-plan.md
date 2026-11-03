# 05. Test Plan

## 1. Automated tests (`npm test`)

| Area | What is checked |
| --- | --- |
| Normalisation | Case, spacing, punctuation and accents all normalise to the same string |
| Slug derivation | Same input gives same slug. Different stage IDs give different slugs. Slug is 24 hex chars. |
| Vigenere | Encrypt then decrypt returns the original. Non-letters pass through unchanged. Known test vector matches. |
| LSB steganography | Embed then extract returns the original message. Image dimensions unchanged. Message too long for the image throws an error. |
| Build validation | Missing answer or missing generator field stops the build with a clear message |
| No answers leak | After a test build, no answer or plaintext string appears anywhere in `dist/` |
| Secrets not tracked | No file named `secrets.json` is tracked by git |
| End to end | Build with test secrets, then walk from stage 0 to the finale by deriving each slug from the known answer and checking the file exists. Wrong answers lead to no file. |

## 2. Manual checks before each deploy

- Play every stage in a fresh browser using only the puzzle and standard tools
- Run `zsteg` on every steganography image and confirm it finds the hidden text
- Wrong answer shows the message and does not navigate
- Page works at 375 px width
- Host returns 404 status (not 200) for a made-up `/s/` path
- Directory listing is not available at `/s/`

## 3. Playtesting

See [02-experience-design.md](02-experience-design.md), section 7.
