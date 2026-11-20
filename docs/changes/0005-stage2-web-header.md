# 0005. Stage 2: hidden web path and a layered response header

**Date:** 2026-11-20
**Files touched:** `src/puzzles/layers.mjs` (new), `src/puzzles/webheader.mjs` (new), `scripts/headers.mjs` (new), `scripts/build.mjs`, `scripts/serve.mjs`, `content/stages.json`, `content/secrets.example.json`, `test/layers.test.mjs` (new), `test/webheader.test.mjs` (new), `test/build.test.mjs`, `docs/02-experience-design.md`, `docs/03-architecture.md`, `docs/05-test-plan.md`, `CLAUDE.md`

## What changed

There is a new stage type, `web-header`, and the hunt now has a stage 2 that uses it.

The stage 2 page shows only its title and flavour text. Its HTML source holds a comment naming a hidden folder under the stage, for example `<!-- relay-7/ -->`. Opening that folder shows a near-empty page ("Not here. Look closer."). The message is not in that page. It is in an HTTP response header on it, `X-Trace` by default. The header value is the stage message passed through several encoding layers, such as XOR with a key, then base64, then reversed, then hex. The player has to peel them off in the right order to read the answer and the clue for stage 3.

Settings in `secrets.json` for this stage: `answer`, `hidden` (the message), `path` (the hidden folder), `layers` (the encodings, in the order they are applied), and optional `header` (the header name) and `comment` (the text of the HTML comment).

The local server (`npm run serve`) now sends the headers from `_headers` too, so the stage can be played locally.

## Why

The narrative puts a web stage at position 2: "look past what a page shows you". A static site has no server code to set headers, but Cloudflare Pages and Netlify both read a `_headers` file and send whatever headers it lists for each path. That keeps the site static (no backend, threat model T11) while still hiding something in the HTTP layer.

Why each part:

- **Comment in the page source.** It is the classic first thing to check, so it is fair for stage 2. It also means the hidden folder can only be found from the stage 2 page. A `robots.txt` entry would have been the other common choice, but `robots.txt` sits at the site root, so a player at stage 0 could find the stage 2 header early and skip ahead.
- **A header, not page text.** Players have to open the browser's Network tab or use `curl -I`. That is a real skill, and the visible page tells them nothing.
- **Layers, with a key from an earlier stage.** Plain base64 or hex alone takes seconds. CyberChef's "Magic" can undo chains of common encodings on its own, but it cannot guess an XOR key. The key comes from the stage 1 message (in the sample, "the moth is the key"). That follows the design rule that keys come from elsewhere, and it still uses only standard CyberChef operations.

Alternatives considered:

- **A `<meta>` tag or a `data-` attribute.** Same difficulty as the comment, but it stays inside the page, which misses the point of a web stage.
- **Generating the hidden path from the answer.** It would save one setting, but a designer-chosen name can carry theme flavour, and the folder sits inside the stage 2 folder, whose name already has 96 bits of randomness.

## How it works

- `src/puzzles/layers.mjs`: `parseLayer(name)` turns `"base64"`, `"base32"`, `"hex"`, `"reverse"`, `"rot:N"` or `"xor:KEY"` into an encode and decode pair that works on bytes. `encodeLayers(message, layers)` applies them in order. `decodeLayers(value, layers)` undoes them in reverse, the way a player would. Base32 is written by hand because Node has no built-in for it.
- `src/puzzles/webheader.mjs`: `parseSettings` checks the settings. `generate` encodes the message and refuses to build if the result is not printable text (header values must be), is longer than the host allows (Cloudflare limits a `_headers` line to 2,000 characters), or still shows the answer in plain sight. It returns the comment as the puzzle HTML, the hidden page as a file at `<path>/index.html`, and a header rule for `<path>/*`.
- `scripts/build.mjs`: generators can now return files inside subfolders and an optional list of header rules. The build turns each rule's path into a full site URL (`/s/<slug>/<path>/*`) and writes `dist/_headers` as the site-wide rules followed by the stage rules.
- `scripts/headers.mjs`: `parseHeaders` reads the `_headers` format, `headersFor` finds the headers for one URL (`*` matches anything, and a header set by two rules is joined with ", ", as Cloudflare does), and `formatRules` writes rules back out.
- `scripts/serve.mjs`: reads `_headers` on each request and adds the matching headers. It also redirects `/a/b` to `/a/b/` for folders, as real hosts do, because the header rule only matches the trailing-slash form. `createServer` is now exported so tests can start the server.

The leak test still passes. The answer and message never appear in plain text in `dist/`. The header holds only the encoded value.

## How to check it

```bash
npm test
npm run build -- --secrets content/secrets.example.json
npm run serve
```

Then open the stage 2 page, view its source, open the folder in the comment, and look at the response headers in the Network tab. Or run `curl -I http://localhost:8080/s/<slug>/relay-7/`. In CyberChef, the sample recipe is From Hex, Reverse, From Base64, XOR (key `moth`, UTF8).

I also checked this outside our code: I ran the server, read the header with `curl`, and decoded it with a short Python script that uses only the standard library. It gave back the stage 2 message.

Still to do by hand (test plan): confirm the real host sends the header after deploying, and see how far CyberChef "Magic" gets on the real layers.

## How to explain it in an interview

The site is fully static, so I hid stage 2 in the HTTP layer using the host's `_headers` file. The page source points to a hidden folder, and the response for that folder carries a custom header holding the message under several encodings, one of them keyed with a word from the previous stage. The build generates the header rule from the secrets file and refuses to build if the result would leak the answer. The local server reads the same file, so I can test the stage without deploying.
