# 0001. Repository setup and planning docs

**Date:** 2026-11-02
**Files touched:** `README.md`, `.gitignore`, `docs/01-prd.md` to `docs/07-decisions.md`, `docs/changes/`

## What changed

Created the repository with planning documents only. No code yet.

| Document | Purpose |
| --- | --- |
| PRD | What the project is, who it is for, requirements, success measures |
| Experience design | What players see, puzzle design rules, planned stage types |
| Architecture | How the system works, especially how answers stay hidden |
| Threat model | What a player could try in order to skip stages, and the defence for each |
| Test plan | Automated and manual checks |
| Roadmap | Milestones from prototype to launch |
| Decisions | Why major choices were made |

`.gitignore` excludes `node_modules/`, the build output `dist/`, and `content/secrets.json`.

## Why

Writing the requirements and threat model first forces the hard question early: how can a static website check answers without giving them away? The answer (derive the next URL from the answer) shapes the whole build, so it was settled on paper before writing code.

## How to check it

Read `docs/01-prd.md`, then `docs/03-architecture.md` section 2.

## How to explain it in an interview

"Before writing code I wrote a PRD and a threat model. The main constraint was that players can read everything the browser receives, so the site cannot contain the answers in any form. That led to deriving each next-stage URL from a hash of the answer."
