# Cipher Trail (working name)

A multi-stage cryptography and steganography puzzle hunt, inspired by Cicada 3301, built as a static website.

Each solved puzzle produces an answer. The answer is hashed in the browser to compute the URL of the next stage. There is no answer list anywhere in the deployed site, so reading the page source does not reveal solutions.

Puzzles are generated from code at build time. Ciphertexts and hidden-message images are produced by a build script from a private secrets file that is never committed. That means the source code can be made public later without spoiling the hunt.

## Status

Early prototype. The engine works end to end with three sample stages. Puzzle content is placeholder and will be redesigned.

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
| `content/secrets.json` | Answers and hidden plaintexts. Gitignored. Never commit. |
| `src/shared/` | Code used by both the build script and the browser (answer normalisation, path hashing) |
| `src/puzzles/` | Puzzle generators (Vigenere cipher, LSB steganography) |
| `src/site/` | HTML template, CSS and browser script copied into the build |
| `scripts/` | Build script and local dev server |
| `test/` | Unit and end-to-end tests |

## Documentation

Start with [docs/01-prd.md](docs/01-prd.md). Rules and context for Claude Code sessions are in [CLAUDE.md](CLAUDE.md). Every change to code has a matching note in [docs/changes/](docs/changes/README.md).
