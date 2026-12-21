# 05. Test Plan

## 1. Automated tests (`npm test`)

| Area | What is checked |
| --- | --- |
| Normalisation | Case, spacing, punctuation and accents all normalise to the same string |
| Slug derivation | Same input gives same slug. Different stage IDs give different slugs. Slug is 24 hex chars. |
| Vigenere | Encrypt then decrypt returns the original. Non-letters pass through unchanged. Known test vector matches. |
| LSB steganography | Embed then extract returns the original message, for the default layout and for a higher bit plane in one channel. Only the chosen bit of the chosen channel changes. Default LSB settings do not reveal a bit-plane message. Bad plane or channel settings and messages too long for the image throw errors. |
| Layered encodings | Every layer (base64, base32, hex, reverse, rot:N, xor:KEY) round trips alone and in a chain. Known vectors match CyberChef. Bad layer settings throw. |
| Web header stage | The stage page comment names the hidden path, the hidden page exists, and the header rule in `_headers` decodes back to the message. Bad settings, binary output, a header value too long for the host, and layers that leave the answer readable all stop the build. |
| `_headers` handling | Parsing, `*` matching, and joining of repeated headers. The local server sends the stage 2 header, keeps site-wide headers, redirects a folder without a trailing slash with 308, and does not serve `_headers` itself. |
| Signed messages | Exactly one message per fragment is validly signed by the real key. Decoy-key forgeries verify but with another key. Tampered forgeries fail. The payload opens with the real words and not with a fake one. Only public keys are published, all with the same name. Message order is repeatable. Bad fragments, templates and keys stop the build. |
| Audio stage | Lit font pixels carry far more energy in their frequency band than unlit ones. Rows run from high to low frequency inside 0 to 8 kHz. WAV files round trip. Embed then extract works for bits 0 to 3 in both channels, and only that bit of that channel changes. The channels differ by more than the hidden bits. The build is repeatable. Bad settings, unsupported characters and a spectrogram that holds the whole answer stop the build. |
| Book cipher | Marker handling, paragraph and word splitting (including Windows line endings), and the rule that only words every counting method agrees on are used. Encode then decode returns the message. No position is used twice. Only numbers are published. Bad settings, missing letters and an unreadable book stop the build. |
| Clue chain | The build warns when stage 2's secrets do not name the stage 3 key ID. The sample build has no warnings. |
| Build validation | Missing answer or missing generator field stops the build with a clear message |
| No answers leak | After a test build, no answer or plaintext string appears anywhere in `dist/`. Neither does the stage 5 book's text or file name. |
| Secrets not tracked | No file named `secrets.json` is tracked by git |
| End to end | Build with test secrets, then walk from stage 0 to the finale by deriving each slug from the known answer and checking the file exists. Wrong answers lead to no file. |

## 2. Manual checks before each deploy

- Play every stage in a fresh browser using only the puzzle and standard tools
- Recover the hidden text from every steganography image with a standard tool. For bit-plane stages, use CyberChef "Extract LSB" (colour and bit from the secrets file, row order) or StegSolve "Data Extract", and confirm `zsteg -a` does not find it
- After deploying, confirm the host really sends the stage 2 header on the hidden path (`curl -I https://<site>/s/<slug>/<path>/`) and not on the stage page. Check that `<path>` without the trailing slash redirects first. This depends on the host's `_headers` support and cannot be tested locally.
- Play stage 3 with GnuPG in a clean keyring: `gpg --import keys.asc`, `gpg --verify` each message, `gpg -d payload.asc`. Confirm the real key gives one good signature per fragment and the passphrase opens the payload. Also try Kleopatra (Windows) or another OpenPGP tool so players without the command line are not stuck.
- Peel the stage 2 header in CyberChef by hand, one layer at a time, and confirm each step looks like something a player would recognise. Try CyberChef "Magic" on the raw value and note how far it gets on its own.
- Open the stage 4 WAV in Audacity (spectrogram view, default settings) and in Sonic Visualiser and confirm the text reads without changing settings beyond zoom. Read the hidden bits with a few lines of Python (`wave` module) using only the bit and channel the spectrogram names.
- Decode stage 5 by hand for a few words and with a naive script (split on blank lines, then on spaces) against the edition the clues point to. Confirm the clues identify one specific edition, and that the edition is easy to download.
- Wrong answer shows the message and does not navigate
- Page works at 375 px width
- Host returns 404 status (not 200) for a made-up `/s/` path
- Directory listing is not available at `/s/`

## 3. Playtesting

See [02-experience-design.md](02-experience-design.md), section 7.
