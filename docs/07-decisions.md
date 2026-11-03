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
