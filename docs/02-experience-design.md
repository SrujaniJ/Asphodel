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

- Theme: the player has been hacked and must get back out. Full story and tone in [08-narrative.md](08-narrative.md).
- Minimal, dark, typewriter or terminal feel. The puzzles carry the experience, not the decoration.
- No explanation of rules on the landing page beyond a single line. Discovering how the hunt works is part of the first stage.
- Consistent page layout across stages so players know where to look and what is new.

## 3. Puzzle design principles

1. **One idea per early stage.** Stages 0 to 3 each test a single technique. From stage 4 on, a stage may chain two techniques, but each step must give confirmable progress (principle 2). Stacking techniques with no feedback between them makes it guesswork.
2. **Confirmable progress.** The player should be able to tell they are on the right track before the final answer (for example, decrypted text that is clearly English).
3. **Standard tools only.** Every stage must be solvable with free, well-known tools (CyberChef, zsteg, a spectrogram viewer, a browser's dev tools).
4. **Fair clue chain.** Any key or method a stage needs must be discoverable from that stage or an earlier one. No outside knowledge that only the designer has.
5. **Answers are phrases.** Answers are 3 or more words. This keeps them hard to brute force (see threat model) and makes the moment of solving clear.
6. **Escalating difficulty.** Early stages build confidence. The hardest stage sits second to last, not last. Target length is at least a weekend for a skilled player (see [08-narrative.md](08-narrative.md) section 5).

## 4. Planned stage types

| # | Technique | Tool a player would use | Status |
| --- | --- | --- | --- |
| 0 | Vigenere cipher with key hidden in plain sight | CyberChef | Prototype |
| 1 | Image steganography in a non-default bit plane of one channel | CyberChef "Extract LSB", StegSolve | Prototype |
| 2 | Hidden web path, then HTTP header with layered encodings | Browser dev tools, `curl -I`, CyberChef | Prototype |
| 3 | Find the public key, verify signatures, decrypt the genuine message | GnuPG | Prototype |
| 4 | Audio: spectrogram text, then a message in one bit of one channel's samples | Audacity or Sonic Visualiser, then a short Python script | Prototype |
| 5 | Book cipher (`paragraph:word`, first letters), book identified from earlier clues | Text editor or a short script | Prototype |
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
- Any stage where 2 or more testers stall for over 45 minutes without progress gets redesigned or gains a hint. Stalling means no new findings, not total time on the stage. Later stages are meant to take hours of steady work.
