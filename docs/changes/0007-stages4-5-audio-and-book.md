# 0007. Stages 4 and 5: voicemail audio and book cipher

**Date:** 2026-12-20
**Files touched:** `src/puzzles/audio.mjs` (new), `src/puzzles/font.mjs` (new), `src/puzzles/bookcipher.mjs` (new), `content/sample-book.txt` (new), `scripts/build.mjs`, `scripts/serve.mjs`, `content/stages.json`, `content/secrets.example.json`, `.gitignore`, `test/audio.test.mjs` (new), `test/bookcipher.test.mjs` (new), `test/build.test.mjs`, `docs/02-experience-design.md`, `docs/03-architecture.md`, `docs/05-test-plan.md`, `docs/07-decisions.md`, `CLAUDE.md`

## What changed

The hunt now has all six stages. There are two new stage types.

**Stage 4, `audio-spectrogram`.** The page has an audio player and a download link for `voicemail.wav`. It sounds like a beep and then hiss. It holds two layers:

1. **Spectrogram.** Text is drawn into the sound. In a spectrogram view (Audacity, Sonic Visualiser) it shows up as capital letters. The text gives part of the answer and says where layer 2 is, such as "BIT 1 OF THE LEFT".
2. **Sample bits.** The rest of the message is stored in that bit of every sample in that channel. It is silent because it changes each sample by at most 8 out of 32,768. The player reads it with a short Python script.

**Stage 5, `book-cipher`.** The page shows lines of number pairs such as `29:1  1:3  5:1`. Each pair is `paragraph:word` in a book the page never names. The first letter of each word spells the message, one line per word. The player has to work out which book from clues in earlier stages.

The sample secrets file has example settings for both, and `content/sample-book.txt` is a short story written for this project so the sample build and tests have a book to count in. The real book will be chosen by Sru and kept in `content/private/`, which git ignores.

## Why

The narrative (section 4) planned stage 4 as "a voicemail with something buried in the noise", with two layers, and stage 5 as a book cipher where the book is found from earlier clues. Stage 5 is meant to be the hardest.

For stage 4, the second layer is in the sample bits because that layer cannot be found without the first. Morse code would show in the same spectrogram, so the player would not need to read the text first. The two channels get different hiss, so subtracting one channel from the other does not give the hidden bits away. See decision D10.

For stage 5, `paragraph:word` was picked because page numbers depend on a printed edition, and chapter headings look different in every book. The hard part is counting the same way as the build. People and tools split "well-known", "don't" or "--" differently. So the build only uses a word if it, and every word before it in its paragraph, is plain letters. For those words any sensible counting gives the same number. See decision D11.

No new dependencies. The WAV file is written by hand (a 44-byte header and the samples), and the font is drawn in the code.

## How it works

- `src/puzzles/font.mjs`: a 5 by 7 pixel font. `textColumns(text)` turns text into columns of on and off pixels.
- `src/puzzles/audio.mjs`:
  - `synthesise(text)`: each font column becomes 0.09 seconds of sound. Each of the 7 font rows has its own frequency band between 2.2 and 7.8 kHz, top row highest. A lit pixel is a cluster of sine tones 25 Hz apart that fill its band, so it shows as a solid block. Short fades at the edges stop clicks. A 1 kHz beep comes first, and each channel gets its own hiss.
  - `toPcm`: scales to 16-bit samples. `embed` and `extract` write and read the message one bit per sample, most significant bit first, ending with a zero byte (the same layout as stage 1).
  - `writeWav` and `readWav`: a standard PCM WAV file, 16-bit stereo at 22,050 Hz.
  - `generate`: checks the settings and refuses if the whole answer can be read in the spectrogram text, since then layer 2 could be skipped.
- `src/puzzles/bookcipher.mjs`:
  - `bodyOf`: keeps only the text between the start and end markers (by default the Project Gutenberg ones).
  - `paragraphs`: splits on blank lines, then on spaces.
  - `candidates`: lists the safe words by first letter. It stops at the first awkward word in each paragraph.
  - `encode`: picks a safe word for each letter at random but repeatably, never using a position twice, so a repeated letter gets different numbers.
  - `generate`: reads the book from the path in the secrets file, encodes, checks the result decodes back, and returns only the numbers.
- `scripts/build.mjs`: registers both types and passes `rootDir` so a generator can read a file. `scripts/serve.mjs` serves `.wav` as audio.

## How to check it

```bash
npm test
```

New tests check that lit font pixels are far louder in their band than unlit ones, that the hidden bits round trip for every bit and channel and change nothing else, that the channels differ, that the WAV format is right, that the book cipher decodes back to the message, that awkward words are skipped, and that the book's text and file name never appear in the built site.

I also checked both stages outside the project code. A Python script using only the standard library read the WAV with the `wave` module, pulled the message from bit 1 of the left channel, and decoded the stage 5 numbers by splitting the sample book on blank lines and spaces. Both gave the expected messages. A spectrogram rendered from the built WAV shows the text clearly.

Still to do by hand: open the WAV in Audacity and Sonic Visualiser (see the test plan).

## How to explain it in an interview

Stage 4 is a voicemail where text is drawn into the sound's frequencies, so it only appears in a spectrogram, and that text tells you which bit of which channel holds the rest of the message. Stage 5 is a book cipher where the numbers point to paragraphs and words in a book you have to identify from earlier clues. The tricky part was making sure the player's word count matches mine, so the generator only uses words that every reasonable way of counting agrees on.
