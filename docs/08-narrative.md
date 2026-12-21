# 08. Theme and Narrative

This document sets the story, tone and difficulty curve for the hunt. The puzzle mechanics behind each stage are in [02-experience-design.md](02-experience-design.md).

Status: draft. The final puzzle text has not been written yet.

## 1. Premise

The player has been hacked. Someone is already inside their accounts and devices, watching. The hunt is the player fighting their way back out, one stage at a time.

The style takes inspiration from Cicada 3301: cold, short messages, no explanations, layered puzzles. It is not a recruitment hunt. Nobody is being chosen or invited to join anything. The player is the victim, and the question is whether they can save themselves.

Each stage maps to a real defensive skill, so the story doubles as a lesson in staying safe.

## 2. Tagline

Working tagline:

> One day, someone will get in. Will you know how to get out?

Other options under consideration:

- They are already inside. Find your way out.
- Someone has your keys. Take them back.

## 3. Tone

- Dark, simple and unsettling. Short sentences. No jokes, no hype.
- The attacker speaks rarely and never explains themselves.
- Nothing on the landing page explains the rules. Working out what is happening is part of stage 0.

## 4. Story arc

| Stage | Story beat | Technique | Lesson for the player |
| --- | --- | --- | --- |
| 0 | A message appears: "We are already inside." It is an encrypted note left by the attacker. | Vigenere cipher, key hidden on the landing page | Weak encryption can be broken |
| 1 | A photo of "you" turns up. Hidden inside it is proof they have been watching. | LSB steganography in a non-default bit plane | Ordinary files can carry hidden data |
| 2 | You trace where the attacker is hiding on the web. | Hidden web path, then an HTTP header holding layered encodings | Look past what a page shows you |
| 3 | Several messages arrive claiming to be from the attacker. Most are forged. | Find the attacker's public key, verify signatures, decrypt the genuine message | Verify who really sent something |
| 4 | A voicemail with something buried in the noise. | Audio spectrogram gives half the message, a second layer in the audio gives the rest | Signals hide in plain sight |
| 5 | The key to lock the attacker out is hidden in an old text that is never named. | Book cipher, with the book identified from clues across all earlier stages | Keys come from shared secrets |
| End | "You are smart enough to be safe. For now." A small sign that something else is coming. | | Security is never finished |

The ending is deliberately open so a second hunt can follow.

## 5. Difficulty curve

Target: a skilled player (someone who has done a few CTFs) needs at least a weekend to finish. A beginner may need longer and will likely lean on hints (PRD F9).

Difficulty rises through these levers, applied more heavily in later stages:

1. **Hide the method.** The player must work out what kind of puzzle they are looking at, not just which tool to run.
2. **Keys come from elsewhere.** A key may sit in an earlier stage, the page source or a file's metadata.
3. **Non-default parameters.** For example, data in an unusual bit plane or channel, found through a clue, still solvable with standard tools.
4. **Chained techniques.** From stage 4 on, one stage can combine two techniques.
5. **Fewer hints.** Clues get quieter as the hunt goes on.

Estimated time for a skilled player. These are guesses until playtesting.

| Stage | Estimate |
| --- | --- |
| 0 | 30 minutes |
| 1 | 1 hour |
| 2 | 1.5 hours |
| 3 | 2 hours |
| 4 | 3 hours |
| 5 | 4 to 6 hours |
| Total | 12 to 14 hours |

Stage 5 is the hardest and sits second to last, before the finale.

## 6. Name

The hunt is called **Asphodel**: in Greek myth, the flower that covers the underworld. The player is trying to climb out of a dark place. Insect names (butterfly, moth) were ruled out because they would read as a copy of Cicada. "Chrysalis" is a candidate title for the finale page, the moment the player breaks out.

## 7. Decided later

- **Attacker name and symbol.** Not needed before building. Placeholders until the puzzle text is written. The attacker may stay unnamed.
- **Signature number.** Optional. If used, it must not be 3301 or reuse Cicada's prime number patterns.
- **Final tagline.** Pick from section 2 or write a new one.
- **Source text for the book cipher.** Must be public domain and not one of the texts Cicada used.
- **Finale teaser.** What hints at the next hunt.
