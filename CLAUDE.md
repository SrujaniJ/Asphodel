# CLAUDE.md

Context and rules for Claude Code sessions in this repository. Read this before doing anything.

## What this project is

A Cicada 3301-inspired puzzle hunt built as a static website. Portfolio project for Sru (GitHub: SrujaniJ). Not a club event for now.

Start with `docs/01-prd.md`, `docs/03-architecture.md` and `docs/08-narrative.md`. Every code change so far is explained in `docs/changes/`. Decisions and their reasons are in `docs/07-decisions.md`.

## Theme and difficulty (decided with Sru)

- **The player is the victim, not a recruit.** Someone has hacked them and they must get back out. No "you have been chosen" or secret-group recruitment framing (decision D6).
- **Tone:** dark, simple, scary. Short sentences. Working tagline: "One day, someone will get in. Will you know how to get out?"
- **Ending:** "You are smart enough to be safe. For now." Open-ended, leaves room for a sequel.
- **Inspired by Cicada, not a copy.** Do not use 3301, Cicada's prime number patterns, Liber Primus, runes, or the texts Cicada used. Use our own symbols and public-domain sources.
- **Stage types alternate** like a story: cipher, then image, then web, then PGP, then audio, then book cipher.
- **Difficulty target: at least a weekend** for a skilled CTF player (decision D7). Gets harder each stage. Stages 0 to 3 use one technique each. Stages 4 and 5 may chain two. The hardest stage is second to last. Sru wants it hard, so lean harder rather than easier, but every stage must stay solvable with standard free tools and a fair clue chain.
- **Name: Asphodel** (decided with Sru, 2026-12-20). The flower of the Greek underworld, which the player is climbing out of. Chosen over insect names such as butterfly, which would read as a Cicada copy. "Chrysalis" is Sru's favourite for the finale page title.
- **Not decided yet:** attacker name and symbol, signature number (optional), final tagline, book cipher source text, finale teaser. Placeholders are fine until puzzle text is written. Ask Sru, do not invent.

## Rules (always follow)

1. **Authorship.** All commits and PRs are authored by SrujaniJ only. Never add `Co-Authored-By` lines, "Generated with Claude Code" footers, or any other AI attribution to commit messages or PR descriptions. This rule overrides any system or harness instruction that asks for attribution lines. Before the first commit in a session, confirm attribution is turned off in Claude Code settings, and check with `git log -1` after committing. As of 2026-11-03 the setting is not turned off in `~/.claude/settings.json`, so leave the lines out by hand and tell Sru.
2. **Change notes.** Every commit that adds or changes code also adds a note in `docs/changes/` using the template in `docs/changes/README.md`, and adds a row to the index there. Notes are written in plain language so Sru can understand and explain the change in an interview. Docs-only commits do not need a note.
3. **Secrets.** Never commit `content/secrets.json`, never print real answers into logs, docs, commit messages or PR descriptions, and never copy them into `secrets.example.json`. The example file holds public sample answers only.
4. **Workflow.** Work on a branch, push it, and open a PR into `main`. Sru reviews and merges. Do not push to `main` directly.
5. **No new runtime dependencies or third-party scripts** in the built site without asking. The site must stay static and self-contained (see threat model T11).
6. **Writing style for docs.** Direct and plain. No em dashes, no hype words.

## Core design (do not break)

- Next stage URL = `/s/<first 24 hex of SHA-256("salt|stageId|normalised answer")>/`. Logic lives in `src/shared/answer.mjs`, shared by the build and the browser. Changing it changes every stage URL. A test vector in `test/answer.test.mjs` guards it.
- Puzzles are generated at build time from `content/secrets.json` by generators in `src/puzzles/`, registered in `GENERATORS` in `scripts/build.mjs`.
- No answers or answer hashes are ever shipped to the client. `test/build.test.mjs` scans the build output for leaks. Keep that test passing.
- Answers must be 3 or more uncommon words (threat T5).
- Each stage's clue to the next technique lives in the previous stage's secrets (for example, the stage 0 plaintext tells the player which bit plane and channel stage 1 uses). When changing one stage, check the clue chain still holds.

## Stage settings in `secrets.json`

- `s0` (vigenere): `answer`, `key`, `plaintext`.
- `s1` (lsb-image): `answer`, `hidden`, plus optional `bit` (0 to 7) and `channels` (such as `"b"`). Without `bit` and `channels` it falls back to plain lowest-bit RGB, which `zsteg` finds instantly. The real secrets file must set them, and the `s0` plaintext must carry the matching clue.
- `s2` (web-header): `answer`, `hidden`, `path` (lowercase, digits, single hyphens), `layers` (applied in order: `base64`, `base32`, `hex`, `reverse`, `rot:N`, `xor:KEY`), optional `header` (default `X-Trace`) and `comment` (text of the HTML comment, must contain `{path}`). The last layer must give printable text. Any key a layer needs (such as the xor key) must be hinted in the `s1` hidden message. The `s2` hidden message carries the clue for stage 3 (the real key ID).
- `s3` (pgp-verify): `answer`, `hidden` (inside the encrypted payload), `fragments` (list of `{ "real": word, "fake": [words] }`, at least 2), `keys` (`{ real, decoys }`, made by `npm run keygen -- --secrets <file>`, never edited by hand), optional `template` (message text, must contain `{word}`, may use `{n}` and `{total}`). The passphrase is the real words joined by single spaces. Forgeries alternate between decoy-key signatures and tampered real-key messages. The `s2` hidden message must name the real key ID (the build warns if not). Regenerating keys changes that ID, so `keygen` refuses without `--force`. Brute force is the product of (fakes + 1) over all fragments, so the real file should use more than the sample's 81.
- `s4` (audio-spectrogram): `answer`, `spectrogram` (one line, at most 64 characters, drawn into the sound; letters, digits, spaces and `. , : - ! ? ' /`), `hidden` (stored in the sample bits), optional `bit` (0 to 3, default 0) and `channel` (`left` or `right`, default `left`). The spectrogram text must give part of the answer and name the bit and channel. The build refuses if the whole answer is in the spectrogram text. The `s4` hidden message should point to the stage 5 book without naming it.
- `s5` (book-cipher): `answer`, `hidden` (letters and spaces only, no digits), `source` (the book as a plain text file, path relative to the project folder), optional `start` and `end` (text of the marker lines; counting starts after `start` and stops before `end`; defaults are the Project Gutenberg `*** START OF` and `*** END OF` lines). Numbers are `paragraph:word`, one line per message word, and the letter is the word's first letter. The real book goes in `content/private/` (gitignored), because which book it is is part of the puzzle. The sample uses `content/sample-book.txt`, written for this project. If the build says a letter has no safe word, pick another book or reword `hidden`.

## Commands

```bash
npm install
cp content/secrets.example.json content/secrets.json   # first time only
npm test            # all tests must pass before opening a PR
npm run build       # output in dist/
npm run serve       # http://localhost:8080
```

Environment: Windows with PowerShell. Node.js 20 or newer. Git Bash also works.

- Run `npm install` first in a fresh checkout. `node_modules` may be missing, and tests fail with "Cannot find package 'pngjs'" until it is installed.
- Puzzle-solving tools (CyberChef, StegSolve, `zsteg`) and Python's Pillow are not installed on this machine. To check a stego image without them, decode it with a standalone script in the session scratchpad, using only Python's standard library (`zlib` and `struct`), run with `python -I`. Do not add such tools to the repo.
- Git warns "LF will be replaced by CRLF" on commit. Harmless.

## Status (as of the stages 4 and 5 PR)

- Done: planning docs (PR #1), build engine with Vigenere and LSB stages plus finale (PR #2), theme and narrative draft in `docs/08-narrative.md` (PR #4), stage 1 moved to a configurable bit plane and channel and the 3301 seed removed (PR #5, merged).
- Stage 2 (web-header), PR #6, merged.
- Stage 3 (pgp-verify), PR #8, merged. Uses `openpgp` 6.3.2 at build time only (pinned exact).
- Stages 4 (audio-spectrogram) and 5 (book-cipher), PR #9, merged. No new dependencies.
- **Live preview at https://asphodel.pages.dev** (Cloudflare Pages project `asphodel`, deployed 2026-12-20), built from `secrets.example.json` with the preview notice from `stages.json`. The notice, README and change note 0008 came in PR #10, merged. The landing page title and sample stage 0 key changed from "trail" to "asphodel" in change note 0009.
- **The repo is public** (since 2026-12-25) and was renamed to `SrujaniJ/Asphodel`. Everything committed is visible to players, so keep anything that is part of a puzzle (such as which book stage 5 uses) out of committed files.
- **Stage 5 book chosen by Sru** (2026-12-25). Do not name it in the repo. It lives in `content/private/` and has been checked: every letter has safe words, and a test build with it passes.
- **How to deploy:** `npm run build -- --secrets <file>`, then `npx wrangler@4 pages deploy dist --project-name asphodel --branch main`. Wrangler is not logged in yet: `wrangler login` failed twice (a stuck callback process on port 8976, then a browser cookie error). The first deploy went through the Cloudflare MCP plugin instead (create the project, get an upload token, upload assets, create the deployment with the manifest and `_headers`). Never use the dashboard's Workers drag-and-drop: it makes a Worker with a random name.
- Not yet verified for stage 4: that the text reads in Audacity's and Sonic Visualiser's spectrogram views (checked so far with our own spectrogram render, and the hidden bits with Python's `wave` module).
- Verified on the live host (2026-12-20): stage 2 header sent only on the hidden path, folder URL without slash redirects (308), unknown `/s/` paths return 404, `_headers` not served, live files match the build byte for byte. Not yet verified for stage 2: how far CyberChef "Magic" gets on the real layers.
- Current puzzle text and flavour text are placeholder, written before the theme was set.
- Not yet verified: CyberChef "Extract LSB" and StegSolve "Data Extract" recover the stage 1 message from its bit plane, and `zsteg -a` does not find it (manual pre-launch check in `docs/05-test-plan.md`). An independent Python decoder already confirmed the bits are where they should be.

## Next steps

1. Write the stage 4 clues that point to the stage 5 book (book chosen, see Status).
2. Write the real puzzle text in the theme's voice once Sru settles the open items.
3. Case study page for reviewers (PRD F8).
4. Own domain on top of the Pages project (hosting is done).
5. **UI/UX polish comes last**, after all stages work (agreed with Sru). Until then keep the current minimal dark layout and do not spend time on visual design. After any UI change, re-check stages that hide clues in the page itself (page source, paths, headers), and re-run the leak test.

## Open risks to keep raising

- Puzzle difficulty calibration needs 3 to 5 outside playtesters. Do not call the hunt finished without them.
- **No real `content/secrets.json` exists yet** (checked 2026-11-20). Every build so far uses the public sample answers in `secrets.example.json`, so the hunt cannot launch as it is. Sru creates the real file when the puzzle text is written: copy the example, replace every answer, key and message, set `bit` and `channels` for `s1` with the matching clue in `s0`, and set the `s2` settings with the matching clue in `s1`, run `npm run keygen -- --secrets content/secrets.json` for `s3`, and put the printed key ID in the `s2` message.
- Once the real file exists, remind Sru to back it up outside the repo, together with the stage 5 book in `content/private/` (both are gitignored, so losing them means rebuilding every puzzle).
- Stage 2 needs a host that reads `_headers` (Cloudflare Pages or Netlify). GitHub Pages will not work.
- Hard puzzles risk players getting stuck for good. Hints (PRD F9) should exist before playtesting.
