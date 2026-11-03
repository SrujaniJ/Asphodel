# 04. Security and Threat Model

In this project the "attacker" is mostly a curious player trying to skip stages. Treating them as an attacker is the point: the design has to hold up when the player can read everything the browser receives.

## 1. Assets to protect

| Asset | Why it matters |
| --- | --- |
| Stage answers | Knowing them skips the hunt |
| Next-stage URLs | Same as knowing the answer |
| Secrets file | Contains every answer and plaintext |
| Players' privacy | Analytics must not collect personal data |

## 2. What an attacker can see

- Full HTML, CSS and JavaScript of every page they have reached
- All network requests
- The public siteSalt
- Possibly the full source repository, if it is made public

## 3. Threats and mitigations

| # | Threat | Mitigation | Status |
| --- | --- | --- | --- |
| T1 | Read answer from page source | No answers or answer hashes in the client. Next URL is derived from the answer. | Done |
| T2 | Read answer from the repo | Answers live in `content/secrets.json`, gitignored. Puzzle artefacts are generated from it at build time. | Done |
| T3 | Secrets file committed by mistake | `.gitignore` entry, plus a test that fails if a tracked file named `secrets.json` exists | Done |
| T4 | Guess the next URL directly | 96-bit slug. Not guessable. | Done |
| T5 | Brute force the answer (compute slug for many guesses, check each with the host) | Answers are multi-word phrases. Each guess costs a network request. Hosts rate-limit heavy traffic. Residual risk accepted. | Partly |
| T6 | Directory listing reveals all stage folders | Static hosts used do not list directories. Verified during deploy checks. | To verify |
| T7 | Sitemap, search engine or link preview exposes stage URLs | No sitemap. `robots.txt` disallows `/s/`. Stage pages set `noindex`. | Done |
| T8 | Stage pages link back to earlier stages and leak structure | Pages only know their own ID. No navigation between stages. | Done |
| T9 | Shared links spoil the hunt | Accepted. Cannot be prevented on a public site, and is not a security failure. | Accepted |
| T10 | Analytics tracks individuals | Only count page views per stage. No cookies, no IP storage. | Planned |
| T11 | Malicious third-party script | No third-party scripts. Content Security Policy restricts scripts to same origin. | Done |

## 4. Residual risk

T5 is the real weakness of any static design. If an answer is a single common word, a script could find it quickly by trying a dictionary. The rule that answers are phrases of 3 or more uncommon words is a security requirement, not a style preference. The build warns if an answer has fewer than 3 words.

## 5. If the repository goes public

Before making it public:

1. Confirm `git log --all -- content/secrets.json` returns nothing.
2. Search history for any answer string.
3. Confirm generated artefacts in `dist/` are not committed.
