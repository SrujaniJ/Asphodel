# 07. Decision Log

Short records of decisions that shape the project. Each one says what was decided, what else was considered, and why.

## D1. Static site with no backend

- **Decided:** Deploy as static files only.
- **Considered:** A small API to check answers.
- **Why:** The site is meant to stay online for years. A backend needs hosting payments, dependency updates and monitoring. Static hosting is free and does not break on its own.
- **Cost:** Answer checking must happen in the browser, which drives D2.

## D2. Next URL derived from the answer

- **Decided:** Hash the normalised answer to get the next stage's folder name.
- **Considered:** Ship answer hashes in the page and compare in the browser.
- **Why:** Shipped hashes can be copied and attacked offline at billions of guesses per second. Derived paths leave nothing to copy, and every guess costs a network request.
- **Cost:** Residual brute-force risk for weak answers (threat T5), handled by requiring phrase answers.

## D3. Puzzles generated from a private secrets file

- **Decided:** Keep answers and plaintexts in a gitignored file. Generate ciphertexts and images from it at build time.
- **Considered:** Commit finished puzzle files and keep the repo private forever.
- **Why:** A portfolio project is stronger if reviewers can read the code. This design allows the repo to become public without spoiling the hunt.
- **Cost:** The secrets file must be backed up separately. Losing it means recreating every puzzle.

## D4. No frontend framework

- **Decided:** Plain HTML, CSS and JavaScript modules.
- **Why:** A few near-identical pages do not justify a framework, and frameworks add upgrade work over the years the site stays online.

## D5. One change note per code change

- **Decided:** Every commit that changes code adds a file in `docs/changes/`.
- **Why:** Makes the project easy to explain in interviews and keeps the reasoning next to the code.

## D6. The player is the victim, not a recruit

- **Decided:** The story is about the player being hacked and getting back out. Tagline along the lines of "One day, someone will get in. Will you know how to get out?"
- **Considered:** A Cicada-style secret group recruiting talented solvers.
- **Why:** Copying the recruitment frame would make the hunt read as a Cicada clone. A victim story is darker, more personal, and ties each stage to a real defensive skill, which suits a security portfolio.
- **Cost:** The finale cannot be a "you have been chosen" reveal. It ends with "safe for now", leaving room for a sequel.

## D7. Target length of a weekend

- **Decided:** A skilled player should need at least a weekend. Difficulty rises stage by stage, and stages 4 and 5 may chain two techniques.
- **Considered:** One technique per stage throughout, which would take a skilled player 1 to 2 hours.
- **Why:** A hunt that short feels like a tutorial and does not show puzzle design skill.
- **Cost:** Higher risk of players getting stuck. Needs hints (PRD F9) and careful playtesting.

## D8. Stage 2 hides its message in a response header set by `_headers`

- **Decided:** The stage 2 page source names a hidden folder in an HTML comment. The response for that folder carries a custom header holding the message under several encoding layers, one of them keyed with a word from the stage 1 message. The header comes from the host's `_headers` file, which the build generates.
- **Considered:** A small serverless function to set the header. A `robots.txt` entry to point to the hidden path. Putting the encoded text in a `<meta>` tag.
- **Why:** `_headers` keeps the site fully static (D1, threat T11) and still puts the puzzle in the HTTP layer, which is the point of a web stage. `robots.txt` lives at the site root, so players could find stage 2 from stage 0 and skip ahead. The comment only exists on the stage 2 page. The XOR key stops CyberChef "Magic" from solving the layers on its own.
- **Cost:** The hunt can only be hosted on Cloudflare Pages or Netlify, not GitHub Pages. The header can only be confirmed on the real host after deploying, so the local server copies the host's behaviour and the test plan has a manual check.

## D9. Stage 3 splits its passphrase across signed fragments

- **Decided:** Stage 3 publishes several public keys that all carry the attacker's name, a set of clear-signed messages, and one encrypted payload. The passphrase is split into fragments. Each fragment has one genuine message signed by the real key and one or more forgeries: either signed by a decoy key (good signature, wrong key) or signed by the real key and then altered (bad signature). The stage 2 message names the real key ID.
- **Considered:** A few whole messages where only the genuine one holds the passphrase. Encrypting the payload to a key whose private half the player is given.
- **Why:** With whole messages, a player can skip verification and try each passphrase in a minute. With fragments, the guesses multiply (81 for the sample), so verifying is the quicker route. Covering both forgery kinds teaches both checks a real person needs: is the signature valid, and is it from the right key. A symmetric payload keeps the stage to one technique (signature checking), and a private key would not fit in the stage 2 header anyway.
- **Cost:** Keys are made once with `npm run keygen` and stored in the secrets file, because the stage 2 clue depends on the fingerprint. Regenerating them means rewriting that clue. Adds `openpgp` as a build-time dependency, pinned to an exact version.

## D10. Stage 4 chains a spectrogram with bits in the samples

- **Decided:** Stage 4 is a WAV "voicemail". Text drawn into its spectrogram gives part of the answer and names a bit (0 to 3) and a channel. The rest of the message sits in that bit of every sample of that channel.
- **Considered:** Morse code as the second layer. Metadata in an extra WAV chunk. A spectrogram only.
- **Why:** The second layer cannot be found without the first, so the two techniques are really chained. Morse would show up in the same spectrogram, so it would not need the first layer, and a metadata chunk turns up in any hex view. Reading bits from samples mirrors stage 1 in a new medium and needs only Python's standard library. The two channels carry different hiss so subtracting them does not expose the bits.
- **Cost:** There is no well-known click-through tool for the second layer, so the player writes a short script. That fits the target player but should be watched in playtesting. The WAV is about 2 MB.

## D11. Stage 5 uses paragraph and word numbers, and only safe words

- **Decided:** Stage 5 shows `paragraph:word` pairs. The letter is the first letter of that word. Paragraphs are split on blank lines and words on spaces, counted after the Gutenberg start marker. The generator only picks words where every word before it in the paragraph is plain letters. The book file stays out of the repository.
- **Considered:** Page and line numbers. Whole words instead of first letters. Chapter, paragraph and word.
- **Why:** Page numbers depend on the printed edition. Whole words would need the message's words to appear in the book. Chapter headings are written differently in every book, so detecting them reliably is hard. Words like "well-known", "don't" or "--" are counted differently by different people and tools, so skipping them means the player's count matches ours however they split the text. The book is the secret, so it cannot sit in a public repository.
- **Cost:** The real book must be saved outside git and backed up with the secrets file. Some letters (such as "x" or "z") may have no safe word in a given book, and the build will say so.

