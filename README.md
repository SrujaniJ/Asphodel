# Asphodel

A six-stage cryptography and steganography puzzle hunt, inspired by Cicada 3301, built as a static website. In Greek myth the asphodel covers the underworld, and the player is trying to climb out.

**Live preview:** https://asphodel.pages.dev (sample puzzles; the full hunt is being written)

The player has been hacked. Each stage is a step towards getting back out, and each one teaches a real defensive skill.

| Stage | Technique | What the player learns |
| --- | --- | --- |
| 0 | Vigenere cipher, key hidden on the page | Weak encryption can be broken |
| 1 | Image steganography in a non-default bit plane and colour channel | Ordinary files can carry hidden data |
| 2 | Hidden web path, then an HTTP response header under layered encodings | Look past what a page shows you |
| 3 | Several look-alike PGP keys, forged and tampered signed messages, an encrypted payload | Verify who really sent something |
| 4 | Text drawn into an audio spectrogram, which points to bits hidden in the samples | Signals hide in plain sight |
| 5 | Book cipher in an unnamed book, identified from earlier clues | Keys come from shared secrets |

## How it works

- **No answers in the site.** The answer to a stage is hashed in the browser (SHA-256 with a salt and the stage ID) to give the URL of the next stage. If the page exists, the answer was right. There is no answer list or answer hash anywhere in the deployed files, so reading the page source does not help. A test scans the whole build for leaks.
- **Puzzles are generated, not hand-made.** A Node.js build script makes every ciphertext, image, header, signed message, audio file and number grid from a private secrets file that is never committed. Changing an answer rebuilds the whole chain.
- **Fully static.** No backend, no database, no third-party scripts. Hosted on Cloudflare Pages, which also serves the stage 2 response header from a generated `_headers` file.
- **Tested.** 85 automated tests cover each puzzle generator, the build, the clue chain between stages, and leak checks. Each stage has also been solved with independent tools (GnuPG, a standalone Python decoder).

Design documents are in [docs/](docs/): product requirements, architecture, threat model, test plan, decisions with their reasons, and a plain-language note for every code change in [docs/changes/](docs/changes/README.md).

## Status

All six stage types work end to end. Puzzle text is placeholder, and the live site runs on public sample answers. Next: real puzzle text, hints, outside playtesting, then launch.

## Quick start

Requires Node.js 20 or newer.

```bash
npm install
cp content/secrets.example.json content/secrets.json   # then edit your own answers
npm test
npm run build
npm run serve        # http://localhost:8080
```

## Repository layout

| Path | What it holds |
| --- | --- |
| `docs/` | Planning documents: PRD, design, architecture, threat model, test plan, roadmap, decisions |
| `docs/changes/` | One note per code change explaining what changed and why |
| `content/stages.json` | Public stage definitions: order, puzzle type, flavour text. No answers. |
| `content/secrets.example.json` | Public sample answers for local builds and tests |
| `content/secrets.json` | Real answers and hidden messages. Gitignored. Never commit. |
| `src/shared/` | Code used by both the build script and the browser (answer normalisation, path hashing) |
| `src/puzzles/` | Puzzle generators, one per stage type |
| `src/site/` | HTML template, CSS and browser script copied into the build |
| `scripts/` | Build script, PGP key generator and local dev server |
| `test/` | Unit and end-to-end tests |

## Documentation

Start with [docs/01-prd.md](docs/01-prd.md). Rules and context for Claude Code sessions are in [CLAUDE.md](CLAUDE.md).
