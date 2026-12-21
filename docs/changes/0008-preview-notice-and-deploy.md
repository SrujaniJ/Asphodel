# 0008. Preview notice and first deploy

**Date:** 2026-12-20
**Files touched:** `scripts/build.mjs`, `src/site/stage.html`, `src/site/style.css`, `content/stages.json`, `test/build.test.mjs`, `README.md`, `docs/08-narrative.md`, `docs/03-architecture.md`, `CLAUDE.md`

## What changed

The hunt is live as a preview at https://asphodel.pages.dev, and it has a name: **Asphodel**.

`stages.json` can now hold an optional `notice`. If it is set, the landing page shows it in a small box above the title. Only the landing page shows it. The preview uses it to say the puzzles are samples while the full hunt is being written.

The README was rewritten for reviewers: the live link, what each stage teaches, and how the design keeps answers out of the site.

## Why

Sru is applying for internships and needs a working link now, before the real puzzle text exists. Deploying the sample hunt shows the engine and all six stage types working. The notice keeps that honest: anyone can see the sample answers in the repository, so the preview should not pretend to be the real hunt.

Cloudflare Pages was chosen because stage 2 needs a host that reads `_headers` (decision D8), it is free, and a Pages project gets a clean `asphodel.pages.dev` address.

## How it works

- `renderPage` in `scripts/build.mjs` gets `isFirst`. When it is true and `config.notice` is set, it fills the template's new `{{NOTICE}}` slot with an escaped `<p class="notice">`. Otherwise the slot is empty.
- The site was built with `npm run build -- --secrets content/secrets.example.json` and uploaded to the Cloudflare Pages project `asphodel`.

## How to check it

```bash
npm test
```

A new test checks that the notice appears on the landing page only, and that HTML in it is escaped.

On the live site I checked that every stage page and file loads, that the image, audio and signed messages match the local build byte for byte, that a made-up `/s/` path returns 404, that the stage 2 header is sent on the hidden page and not on the stage page, that the hidden folder without a trailing slash redirects first, and that `_headers` itself is not served.

## How to explain it in an interview

I deployed the hunt as a static site on Cloudflare Pages. Because there is no backend, the host's behaviour matters: real 404s are how wrong answers are detected, and the `_headers` file is how stage 2 gets its HTTP header. So after deploying I checked both on the live host, not just locally. The landing page carries a small notice, set in config, saying it is a preview with sample puzzles.
