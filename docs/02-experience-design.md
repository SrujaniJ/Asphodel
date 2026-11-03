# 02. Experience and Puzzle Design

This document covers what the player sees and how puzzles are designed. Technical implementation is in [03-architecture.md](03-architecture.md).

## 1. Player flow

```
Landing page (stage 0)
   |  solve puzzle, type answer
   v
Browser hashes answer -> /s/<hash>/
   |  page exists?  yes -> next stage
   |                no  -> "incorrect" message, stay on page
   v
Stage 1 ... Stage N
   v
Finale
```

The URL is the only progress marker. A player can bookmark any stage and come back later.

## 2. Tone and visual direction

- Minimal, dark, typewriter or terminal feel. The puzzles carry the experience, not the decoration.
- No explanation of rules on the landing page beyond a single line. Discovering how the hunt works is part of the first stage.
- Consistent page layout across stages so players know where to look and what is new.

## 3. Puzzle design principles

1. **One idea per stage.** Each stage teaches or tests a single technique. Stacking three techniques in one stage makes it guesswork.
2. **Confirmable progress.** The player should be able to tell they are on the right track before the final answer (for example, decrypted text that is clearly English).
3. **Standard tools only.** Every stage must be solvable with free, well-known tools (CyberChef, zsteg, a spectrogram viewer, a browser's dev tools).
4. **Fair clue chain.** Any key or method a stage needs must be discoverable from that stage or an earlier one. No outside knowledge that only the designer has.
5. **Answers are phrases.** Answers are 3 or more words. This keeps them hard to brute force (see threat model) and makes the moment of solving clear.
6. **Escalating difficulty.** Early stages build confidence. The hardest stage sits second to last, not last.

## 4. Planned stage types

| # | Technique | Tool a player would use | Status |
| --- | --- | --- | --- |
| 0 | Vigenere cipher with key hidden in plain sight | CyberChef | Prototype |
| 1 | LSB image steganography | zsteg, StegSolve | Prototype |
| 2 | Hidden web path or HTTP header | Browser dev tools | Planned |
| 3 | PGP-signed message, verify authenticity | GnuPG | Planned |
| 4 | Audio with message in spectrogram | Audacity, Sonic Visualiser | Planned |
| 5 | Book or running-key cipher | Manual or script | Planned |
| End | Finale | | Prototype |

Current puzzle text is placeholder written to prove the engine works. It will be replaced.

## 5. Wrong-answer feedback

- Wrong answers show a neutral message ("Nothing answers to that.") without hinting how close the guess was.
- No lockouts or limits. They would be easy to bypass on a static site and only punish honest players.

## 6. Reviewer experience

Reviewers will not play. The case study page (planned, F8) shows:

- What the project is, in one paragraph
- The architecture diagram and why answers cannot leak
- Each stage: technique, intended solve path, design reasoning, hidden behind a spoiler toggle
- Playtest findings and what changed because of them

## 7. Playtesting plan

- Recruit 3 to 5 testers who have not seen the source.
- Record time on each stage and where they got stuck.
- Any stage where 2 or more testers stall for over 45 minutes without progress gets redesigned or gains a hint.
