# CLAUDE.md

Context and rules for Claude Code sessions in this repository. Read this before doing anything.

## What this project is

A Cicada 3301-inspired puzzle hunt built as a static website. Portfolio project for Sru (GitHub: SrujaniJ). Not a club event for now.

Start with `docs/01-prd.md` and `docs/03-architecture.md`. Every code change so far is explained in `docs/changes/`.

## Rules (always follow)

1. **Authorship.** All commits and PRs are authored by SrujaniJ only. Never add `Co-Authored-By` lines, "Generated with Claude Code" footers, or any other AI attribution to commit messages or PR descriptions. Before the first commit in a session, confirm attribution is turned off in Claude Code settings, and check with `git log -1` after committing.
2. **Change notes.** Every commit that adds or changes code also adds a note in `docs/changes/` using the template in `docs/changes/README.md`, and adds a row to the index there. Notes are written in plain language so Sru can understand and explain the change in an interview.
3. **Secrets.** Never commit `content/secrets.json`, never print real answers into logs, docs, commit messages or PR descriptions, and never copy them into `secrets.example.json`. The example file holds public sample answers only.
4. **Workflow.** Work on a branch, push it, and open a PR into `main`. Sru reviews and merges. Do not push to `main` directly.
5. **No new runtime dependencies or third-party scripts** in the built site without asking. The site must stay static and self-contained (see threat model T11).
6. **Writing style for docs.** Direct and plain. No em dashes, no hype words.

## Core design (do not break)

- Next stage URL = `/s/<first 24 hex of SHA-256("salt|stageId|normalised answer")>/`. Logic lives in `src/shared/answer.mjs`, shared by the build and the browser. Changing it changes every stage URL. A test vector in `test/answer.test.mjs` guards it.
- Puzzles are generated at build time from `content/secrets.json` by generators in `src/puzzles/`, registered in `GENERATORS` in `scripts/build.mjs`.
- No answers or answer hashes are ever shipped to the client. `test/build.test.mjs` scans the build output for leaks. Keep that test passing.
- Answers must be 3 or more uncommon words (threat T5).

## Commands

```bash
npm install
cp content/secrets.example.json content/secrets.json   # first time only
npm test            # all tests must pass before opening a PR
npm run build       # output in dist/
npm run serve       # http://localhost:8080
```

Environment: Windows with PowerShell. Node.js 20 or newer.

## Status (as of PR #5)

- Done: planning docs (PR #1), build engine with Vigenere and LSB stages plus finale (PR #2), theme and narrative draft in `docs/08-narrative.md` (PR #4), stage 1 moved to a configurable bit plane and channel, 33 tests (PR #5).
- Current puzzle text is placeholder.
- Not yet verified: CyberChef "Extract LSB" and StegSolve "Data Extract" recover the stage 1 message from its bit plane (manual pre-launch check in `docs/05-test-plan.md`). An independent Python decoder already confirmed the bits are where they should be.

## Next steps

1. Theme is set (player has been hacked, see `docs/08-narrative.md`). Still open there: attacker name and symbol, tagline, book cipher text. Ask Sru, do not invent.
2. Add stage types: hidden web path or HTTP header, PGP-signed message, audio spectrogram, book cipher (see `docs/02-experience-design.md` section 4).
3. Case study page for reviewers (PRD F8).
4. Hosting on Cloudflare Pages or Netlify, then own domain.

## Open risks to keep raising

- Puzzle difficulty calibration needs 3 to 5 outside playtesters. Do not call the hunt finished without them.
- The real `content/secrets.json` exists only on Sru's machine. Remind her to back it up outside the repo.
